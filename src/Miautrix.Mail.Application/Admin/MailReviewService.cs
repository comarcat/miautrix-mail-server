using System.Text;
using System.Text.Json;
using Miautrix.Mail.Application.Mail.Mime;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Queue;
using Miautrix.Mail.Security;
using Miautrix.Mail.MailFlow;
using Microsoft.EntityFrameworkCore;

namespace Miautrix.Mail.Application.Admin;

public sealed record MailReviewHeldItem(Guid Id, string Sender, string Recipient,
    string? Subject, string Reason, double Score, DateTimeOffset QuarantinedAt, string Status);
public sealed record MailReviewAttachment(string? Name, long Size, string Type);
public sealed record MailReviewHeldDetail(IReadOnlyDictionary<string, string> Headers,
    string Preview, IReadOnlyList<MailReviewAttachment> Attachments);
public sealed record MailReviewBounce(Guid Id, string Sender, string Recipient, string? Subject,
    int Attempts, string? LastError, int? LastResponseCode, DateTimeOffset? LastAttemptAt);
public sealed record MailReviewResult(Guid Id, bool Success, string? Error = null);
public sealed record MailReviewRejection(Guid Id, DateTimeOffset OccurredAt, string Stage,
    string Reason, int ReplyCode, string? RemoteIp, string? MailFrom, string? RcptTo,
    string? RuleName);
public sealed record BlockRejectedDomainResult(MailFlowRuleContract Rule, bool Created);
public sealed class HostedSenderDomainException(string domain) : Exception($"Cannot block hosted sender domain '{domain}'. This domain receives mail for this server.");

public sealed class MailReviewConflictException(string message) : Exception(message);
public sealed class MailReviewConfirmationException() : Exception("Confirmation must equal DELETE.");

public sealed class MailReviewService
{
    private readonly AppDbContext _db;
    private readonly ITenantAuthorizationHelper _auth;
    private readonly ISmtpQueueManager _queue;
    private readonly IMimeMessageParser _mime;

    public MailReviewService(AppDbContext db, ITenantAuthorizationHelper auth,
        ISmtpQueueManager queue, IMimeMessageParser mime)
    {
        _db = db;
        _auth = auth;
        _queue = queue;
        _mime = mime;
    }

    public async Task<IReadOnlyList<MailReviewHeldItem>> ListHeldAsync(Guid tenantId,
        Guid userId, string? status, DateTimeOffset? from, DateTimeOffset? to,
        string? query, int page, int pageSize, CancellationToken ct)
    {
        await AssertAsync(tenantId, userId, "quarantine.view", "mail_review.opened", ct);
        var items = _db.Quarantine.AsNoTracking().Where(item => item.TenantId == tenantId);
        if (!string.IsNullOrWhiteSpace(status)) items = items.Where(item => item.Status == status);
        if (from.HasValue) items = items.Where(item => item.QuarantinedAt >= from.Value);
        if (to.HasValue) items = items.Where(item => item.QuarantinedAt <= to.Value);
        if (!string.IsNullOrWhiteSpace(query))
            items = items.Where(item => item.Sender.Contains(query) || item.Recipient.Contains(query) ||
                (item.Subject != null && item.Subject.Contains(query)));
        var rows = await items.OrderByDescending(item => item.QuarantinedAt)
            .Skip(Math.Max(0, page - 1) * Math.Clamp(pageSize, 1, 100))
            .Take(Math.Clamp(pageSize, 1, 100))
            .Select(item => new
            {
                item.Id,
                item.Sender,
                item.Recipient,
                item.Subject,
                item.SpamScore,
                item.QuarantinedAt,
                item.Status,
                item.ReasonsJson
            })
            .ToListAsync(ct);
        return rows.Select(item => new MailReviewHeldItem(item.Id, item.Sender,
            item.Recipient, item.Subject, ReasonFor(item.ReasonsJson), item.SpamScore,
            item.QuarantinedAt, item.Status)).ToList();
    }

    public async Task<MailReviewHeldDetail?> GetHeldAsync(Guid tenantId, Guid userId,
        Guid id, CancellationToken ct)
    {
        await AssertAsync(tenantId, userId, "quarantine.view", "mail_review.opened", ct);
        var item = await _db.Quarantine.FirstOrDefaultAsync(row => row.Id == id &&
            row.TenantId == tenantId, ct);
        if (item is null)
        {
            await AuditAsync(tenantId, userId, "mail_review.opened", id,
                new { success = false, reason = "not_found" }, ct);
            return null;
        }
        try { _auth.AuthorizeAccess(tenantId, userId, item, "quarantine.view"); }
        catch (ResourceNotFoundException)
        {
            await AuditAsync(tenantId, userId, "mail_review.opened", id,
                new { success = false, reason = "unauthorized" }, ct);
            throw;
        }
        var parsed = _mime.Parse(item.RawMessage);
        var headers = ParseHeaders(parsed.RawHeaders);
        var body = SafeText(parsed.BodyText ?? string.Empty);
        if (body.Length > 8 * 1024) body = body[..(8 * 1024)];
        var attachments = parsed.Attachments.Select(file => new MailReviewAttachment(
            file.FileName, file.Content.LongLength, file.ContentType)).ToList();
        return new(headers, body, attachments);
    }

    public async Task ReleaseAsync(Guid tenantId, Guid userId, Guid id, CancellationToken ct)
    {
        await AssertAsync(tenantId, userId, "quarantine.manage", "mail_review.released", ct);
        await using var transaction = await _db.Database.BeginTransactionAsync(ct);
        var item = await _db.Quarantine.FirstOrDefaultAsync(row => row.Id == id &&
            row.TenantId == tenantId, ct);
        if (item is null)
        {
            await AuditAsync(tenantId, userId, "mail_review.released", id,
                new { success = false, reason = "not_found" }, ct);
            await transaction.CommitAsync(ct);
            throw new ResourceNotFoundException();
        }
        try { _auth.AuthorizeAccess(tenantId, userId, item, "quarantine.manage"); }
        catch (ResourceNotFoundException)
        {
            await AuditAsync(tenantId, userId, "mail_review.released", id,
                new { success = false, reason = "unauthorized" }, ct);
            await transaction.CommitAsync(ct);
            throw;
        }
        if (item.Status != "Quarantined")
        {
            await AuditAsync(tenantId, userId, "mail_review.released", id,
                new { success = false, reason = "already_released" }, ct);
            await transaction.CommitAsync(ct);
            throw new MailReviewConflictException("This message has already been released.");
        }
        var reserved = await _db.Quarantine.Where(row => row.Id == id &&
            row.TenantId == tenantId && row.Status == "Quarantined")
            .ExecuteUpdateAsync(setters => setters.SetProperty(row => row.Status, "Releasing"), ct);
        if (reserved == 0)
        {
            await AuditAsync(tenantId, userId, "mail_review.released", id,
                new { success = false, reason = "already_released" }, ct);
            await transaction.CommitAsync(ct);
            throw new MailReviewConflictException("This message has already been released.");
        }
        var subject = item.Subject ?? string.Empty;
        if (!subject.Contains("[SPAM Supected-Released]", StringComparison.OrdinalIgnoreCase))
            subject = string.IsNullOrWhiteSpace(subject) ? "[SPAM Supected-Released]" :
                $"[SPAM Supected-Released] {subject}";
        await _queue.EnqueueAsync(tenantId, item.Sender, item.Recipient, item.RawMessage,
            QueueDirection.Inbound, subject, ct);
        item.Subject = subject;
        item.Status = "Releasing";
        item.Status = "Released";
        item.ReleasedAt = DateTimeOffset.UtcNow;
        item.IsDelivered = true;
        item.UpdatedAt = DateTimeOffset.UtcNow;
        await _db.SaveChangesAsync(ct);
        await AuditAsync(tenantId, userId, "mail_review.released", id,
            new { success = true }, ct);
        await transaction.CommitAsync(ct);
    }

    public async Task<IReadOnlyList<MailReviewResult>> ReleaseManyAsync(Guid tenantId,
        Guid userId, IReadOnlyList<Guid> ids, CancellationToken ct)
    {
        await AssertAsync(tenantId, userId, "quarantine.manage", "mail_review.released", ct);
        var results = new List<MailReviewResult>();
        foreach (var id in ids.Distinct())
        {
            try { await ReleaseAsync(tenantId, userId, id, ct); results.Add(new(id, true)); }
            catch (Exception ex) when (ex is ResourceNotFoundException or MailReviewConflictException)
            { results.Add(new(id, false, ex.Message)); }
        }
        return results;
    }

    public async Task DeleteHeldAsync(Guid tenantId, Guid userId, Guid id, CancellationToken ct)
    {
        await AssertAsync(tenantId, userId, "quarantine.manage", "mail_review.deleted", ct);
        var item = await _db.Quarantine.FirstOrDefaultAsync(row => row.Id == id &&
            row.TenantId == tenantId, ct);
        if (item is null)
        {
            await AuditAsync(tenantId, userId, "mail_review.deleted", id,
                new { success = false, reason = "not_found" }, ct);
            throw new ResourceNotFoundException();
        }
        try { _auth.AuthorizeAccess(tenantId, userId, item, "quarantine.manage"); }
        catch (ResourceNotFoundException)
        {
            await AuditAsync(tenantId, userId, "mail_review.deleted", id,
                new { success = false, reason = "unauthorized" }, ct);
            throw;
        }
        _db.Quarantine.Remove(item);
        await _db.SaveChangesAsync(ct);
        await AuditAsync(tenantId, userId, "mail_review.deleted", id,
            new { success = true }, ct);
    }

    public async Task<IReadOnlyList<MailReviewResult>> DeleteManyAsync(Guid tenantId,
        Guid userId, IReadOnlyList<Guid> ids, string confirm, CancellationToken ct)
    {
        await AssertAsync(tenantId, userId, "quarantine.manage", "mail_review.deleted", ct);
        if (confirm != "DELETE") throw new MailReviewConfirmationException();
        var results = new List<MailReviewResult>();
        foreach (var id in ids.Distinct())
        {
            try { await DeleteHeldAsync(tenantId, userId, id, ct); results.Add(new(id, true)); }
            catch (ResourceNotFoundException ex) { results.Add(new(id, false, ex.Message)); }
        }
        return results;
    }

    public async Task<IReadOnlyList<MailReviewBounce>> ListBouncesAsync(Guid tenantId,
        Guid userId, DateTimeOffset? from, DateTimeOffset? to, string? query,
        int page, int pageSize, CancellationToken ct)
    {
        await AssertAsync(tenantId, userId, "quarantine.view", "mail_review.opened", ct);
        var items = _db.SmtpQueue.AsNoTracking().Where(item => item.TenantId == tenantId &&
            item.Direction == QueueDirection.Outbound &&
            (item.Status == "Failed" || item.Status == "DeadLetter"));
        if (from.HasValue) items = items.Where(item => item.CreatedAt >= from.Value);
        if (to.HasValue) items = items.Where(item => item.CreatedAt <= to.Value);
        if (!string.IsNullOrWhiteSpace(query)) items = items.Where(item =>
            item.Sender.Contains(query) || item.Recipient.Contains(query) ||
            (item.Subject != null && item.Subject.Contains(query)));
        return await items.OrderByDescending(item => item.LastAttemptAt)
            .Skip(Math.Max(0, page - 1) * Math.Clamp(pageSize, 1, 100))
            .Take(Math.Clamp(pageSize, 1, 100))
            .Select(item => new MailReviewBounce(item.Id, item.Sender, item.Recipient,
                item.Subject, item.Attempts, item.LastError,
                _db.SmtpDeliveryAttempts.Where(attempt => attempt.TenantId == tenantId &&
                    attempt.QueueItemId == item.Id).OrderByDescending(attempt => attempt.AttemptedAt)
                    .Select(attempt => attempt.ResponseCode).FirstOrDefault(), item.LastAttemptAt))
            .ToListAsync(ct);
    }

    public async Task RetryBounceAsync(Guid tenantId, Guid userId, Guid id, CancellationToken ct)
    {
        await AssertAsync(tenantId, userId, "quarantine.manage", "mail_review.bounce_retried", ct);
        var changed = await _db.SmtpQueue.Where(item => item.Id == id && item.TenantId == tenantId &&
            item.Direction == QueueDirection.Outbound &&
            (item.Status == "Failed" || item.Status == "DeadLetter"))
            .ExecuteUpdateAsync(setters => setters
                .SetProperty(item => item.Status, "Pending")
                .SetProperty(item => item.Attempts, 0)
                .SetProperty(item => item.NextAttemptAt, DateTimeOffset.UtcNow)
                .SetProperty(item => item.UpdatedAt, DateTimeOffset.UtcNow), ct);
        if (changed == 0)
        {
            await AuditAsync(tenantId, userId, "mail_review.bounce_retried", id,
                new { success = false, reason = "not_retryable" }, ct);
            throw new MailReviewConflictException("This bounce is not retryable.");
        }
        await AuditAsync(tenantId, userId, "mail_review.bounce_retried", id,
            new { success = true }, ct);
    }

    public async Task DeleteBounceAsync(Guid tenantId, Guid userId, Guid id, CancellationToken ct)
    {
        await AssertAsync(tenantId, userId, "quarantine.manage", "mail_review.bounce_deleted", ct);
        var item = await _db.SmtpQueue.FirstOrDefaultAsync(row => row.Id == id &&
            row.TenantId == tenantId && row.Direction == QueueDirection.Outbound &&
            (row.Status == "Failed" || row.Status == "DeadLetter"), ct);
        if (item is null)
        {
            await AuditAsync(tenantId, userId, "mail_review.bounce_deleted", id,
                new { success = false, reason = "not_found" }, ct);
            throw new ResourceNotFoundException();
        }
        try { _auth.AuthorizeAccess(tenantId, userId, item, "quarantine.manage"); }
        catch (ResourceNotFoundException)
        {
            await AuditAsync(tenantId, userId, "mail_review.bounce_deleted", id,
                new { success = false, reason = "unauthorized" }, ct);
            throw;
        }
        var attempts = await _db.SmtpDeliveryAttempts.Where(attempt =>
            attempt.TenantId == tenantId && attempt.QueueItemId == id).ToListAsync(ct);
        _db.SmtpDeliveryAttempts.RemoveRange(attempts);
        _db.SmtpQueue.Remove(item);
        await _db.SaveChangesAsync(ct);
        await AuditAsync(tenantId, userId, "mail_review.bounce_deleted", id,
            new { success = true }, ct);
    }

    public async Task<IReadOnlyList<MailReviewRejection>> ListRejectionsAsync(Guid tenantId,
        Guid userId, DateTimeOffset? from, DateTimeOffset? to, string? reason,
        string? senderDomain, int page, int pageSize, CancellationToken ct)
    {
        await AssertAsync(tenantId, userId, "quarantine.view", "mail_review.opened", ct);
        var items = RejectionQuery(tenantId, from, to, reason, senderDomain);
        return await items.OrderByDescending(item => item.OccurredAt)
            .Skip(Math.Max(0, page - 1) * Math.Clamp(pageSize, 1, 100))
            .Take(Math.Clamp(pageSize, 1, 100))
            .Select(item => new MailReviewRejection(item.Id, item.OccurredAt, item.Stage,
                item.Reason, item.ReplyCode, item.RemoteIp, item.MailFrom, item.RcptTo,
                item.RuleName)).ToListAsync(ct);
    }

    public async Task<BlockRejectedDomainResult?> BlockRejectedSenderDomainAsync(Guid tenantId,
        Guid userId, Guid rejectionId, CancellationToken ct)
    {
        await AssertAsync(tenantId, userId, "rule.manage", "mail_review.sender_domain_blocked", ct);
        var rejection = await _db.MailRejectionEvents.FirstOrDefaultAsync(item =>
            item.Id == rejectionId && item.TenantId == tenantId, ct);
        if (rejection is null)
        {
            await AuditAsync(tenantId, userId, "mail_review.sender_domain_blocked", rejectionId,
                new { success = false, reason = "not_found" }, ct);
            return null;
        }

        var sender = System.Net.Mail.MailAddress.TryCreate(rejection.MailFrom, out var address)
            ? address.Address : null;
        var domain = sender?.Split('@').LastOrDefault()?.Trim().TrimEnd('.').ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(domain) || !System.Text.RegularExpressions.Regex.IsMatch(domain,
            @"^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$"))
            throw new InvalidOperationException("Rejected sender does not contain a valid domain to block.");

        var hostedDomains = await _db.Domains.Where(item => item.TenantId == tenantId)
            .Select(item => item.Name).ToListAsync(ct);
        var hosted = hostedDomains.Any(hostedDomain => domain.Equals(hostedDomain, StringComparison.OrdinalIgnoreCase) ||
            domain.EndsWith("." + hostedDomain, StringComparison.OrdinalIgnoreCase));
        if (hosted) throw new HostedSenderDomainException(domain);

        var ruleName = $"Block {domain} (from Rejected log)";
        var existing = await _db.MailFlowRules.Where(rule => rule.TenantId == tenantId)
            .OrderBy(rule => rule.Priority).ToListAsync(ct);
        var duplicate = existing.FirstOrDefault(rule =>
        {
            try
            {
                using var conditions = JsonDocument.Parse(rule.ConditionsJson);
                return conditions.RootElement.EnumerateArray().Any(condition =>
                {
                    var notNegated = !condition.TryGetProperty("negate", out var negate) ||
                        negate.ValueKind == JsonValueKind.False;
                    return notNegated && condition.TryGetProperty("field", out var field) && field.GetString() == "sender_domain" &&
                        condition.TryGetProperty("operator", out var op) && op.GetString() == "equals" &&
                        condition.TryGetProperty("value", out var value) &&
                        string.Equals(value.GetString(), domain, StringComparison.OrdinalIgnoreCase);
                });
            }
            catch (JsonException) { return false; }
        });
        if (duplicate is not null)
        {
            await AuditAsync(tenantId, userId, "mail_review.sender_domain_blocked", rejectionId,
                new { success = true, domain, existing_rule = duplicate.Id }, ct);
            return new(MailFlowEngine.ToContract(duplicate), false);
        }

        var rule = new MailFlowRule
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            Name = ruleName,
            Description = "Review before enabling.",
            Priority = existing.Count == 0 ? 10 : existing.Max(item => item.Priority) + 10,
            IsEnabled = false,
            PendingReview = true,
            Direction = "inbound",
            MatchMode = "all",
            SchemaVersion = 1,
            UpdatedBy = userId,
            ConditionsJson = JsonSerializer.Serialize(new[] { new { field = "sender_domain", @operator = "equals", value = domain, negate = false } }),
            ActionsJson = JsonSerializer.Serialize(new[] { new { type = "reject", smtp_code = 550, enhanced_code = "5.7.1", message = $"Sender domain {domain} blocked by policy." } }),
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };
        _db.MailFlowRules.Add(rule);
        await _db.SaveChangesAsync(ct);
        await AuditAsync(tenantId, userId, "mail_review.sender_domain_blocked", rejectionId,
            new { success = true, domain, created_rule = rule.Id }, ct);
        _db.AuditLogs.Add(new AuditLog
        {
            TenantId = tenantId,
            ActorId = userId,
            Action = "mail_flow_rule.create",
            TargetType = "mail_flow_rule",
            TargetId = rule.Id,
            DetailsJson = JsonSerializer.Serialize(new { rule.Name, source = "rejected_log_block_sender_domain" }),
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        });
        await _db.SaveChangesAsync(ct);
        return new(MailFlowEngine.ToContract(rule), true);
    }

    public async Task<string> ExportRejectionsCsvAsync(Guid tenantId, Guid userId,
        DateTimeOffset? from, DateTimeOffset? to, string? reason, string? senderDomain,
        CancellationToken ct)
    {
        await AssertAsync(tenantId, userId, "quarantine.view", "mail_review.rejections_exported", ct);
        var rows = await RejectionQuery(tenantId, from, to, reason, senderDomain)
            .OrderByDescending(item => item.OccurredAt).ToListAsync(ct);
        var builder = new StringBuilder(
            "occurred_at,stage,reason,reply_code,remote_ip,mail_from,rcpt_to,rule_name\r\n");
        foreach (var row in rows)
            builder.AppendJoin(',', Csv(row.OccurredAt.ToString("O")), Csv(row.Stage),
                Csv(row.Reason), Csv(row.ReplyCode.ToString()), Csv(row.RemoteIp),
                Csv(row.MailFrom), Csv(row.RcptTo), Csv(row.RuleName)).Append("\r\n");
        await AuditAsync(tenantId, userId, "mail_review.rejections_exported", null,
            new { count = rows.Count }, ct);
        return builder.ToString();
    }

    public async Task AcknowledgeAsync(Guid tenantId, Guid userId, CancellationToken ct)
    {
        await AssertAsync(tenantId, userId, "quarantine.manage", "mail_review.opened", ct);
        await AuditAsync(tenantId, userId, "mail_review.opened", null,
            new { acknowledged = true }, ct);
    }

    private IQueryable<MailRejectionEvent> RejectionQuery(Guid tenantId,
        DateTimeOffset? from, DateTimeOffset? to, string? reason, string? senderDomain)
    {
        var query = _db.MailRejectionEvents.AsNoTracking()
            .Where(item => item.TenantId == tenantId);
        if (from.HasValue) query = query.Where(item => item.OccurredAt >= from.Value);
        if (to.HasValue) query = query.Where(item => item.OccurredAt <= to.Value);
        if (!string.IsNullOrWhiteSpace(reason)) query = query.Where(item => item.Reason == reason);
        if (!string.IsNullOrWhiteSpace(senderDomain))
            query = query.Where(item => item.MailFrom != null && item.MailFrom.EndsWith("@" + senderDomain));
        return query;
    }

    private async Task AssertAsync(Guid tenantId, Guid userId, string permission,
        string auditCode, CancellationToken ct)
    {
        try { _auth.AssertPermission(tenantId, userId, permission); }
        catch (ResourceNotFoundException)
        {
            await AuditAsync(tenantId, userId, auditCode, null,
                new { success = false, reason = "unauthorized" }, ct);
            throw;
        }
    }

    private async Task AuditAsync(Guid tenantId, Guid userId, string action,
        Guid? targetId, object details, CancellationToken ct)
    {
        _db.AuditLogs.Add(new AuditLog
        {
            TenantId = tenantId,
            ActorId = userId,
            Action = action,
            TargetType = "mail_review",
            TargetId = targetId,
            DetailsJson = JsonSerializer.Serialize(details),
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        });
        await _db.SaveChangesAsync(ct);
    }

    private static Dictionary<string, string> ParseHeaders(string rawHeaders) => rawHeaders
        .Split(new[] { "\r\n", "\n" }, StringSplitOptions.RemoveEmptyEntries)
        .Select(line => (line, colon: line.IndexOf(':')))
        .Where(pair => pair.colon > 0)
        .GroupBy(pair => SafeText(pair.line[..pair.colon]), StringComparer.OrdinalIgnoreCase)
        .ToDictionary(group => group.Key,
            group => string.Join(", ", group.Select(pair =>
                SafeText(pair.line[(pair.colon + 1)..].Trim()))),
            StringComparer.OrdinalIgnoreCase);

    private static string SafeText(string value) => new(value
        .Where(character => !char.IsControl(character) || character is '\r' or '\n' or '\t')
        .ToArray());

    private static string Csv(string? value) => "\"" + (value ?? string.Empty)
        .Replace("\"", "\"\"", StringComparison.Ordinal) + "\"";

    private static string ReasonFor(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return "other";
        if (json.Contains("malware", StringComparison.OrdinalIgnoreCase)) return "malware";
        if (json.Contains("rule", StringComparison.OrdinalIgnoreCase)) return "rule";
        if (json.Contains("spam", StringComparison.OrdinalIgnoreCase)) return "spam";
        return "other";
    }
}
