using System.Text.Json;
using System.Text.RegularExpressions;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Miautrix.Mail.MailFlow;

public interface IMailFlowEngine
{
    Task<RuleSimulationResultV1> EvaluateAsync(Guid tenantId, RuleSampleV1 sample, CancellationToken cancellationToken = default);
    Task<RuleSimulationResultV1> EvaluateOutboundAsync(Guid tenantId, RuleSampleV1 sample, CancellationToken cancellationToken = default) => EvaluateAsync(tenantId, sample, cancellationToken);
    Task RecordFiresAsync(Guid tenantId, Guid queueItemId, RuleSimulationResultV1 result, CancellationToken cancellationToken = default) => Task.CompletedTask;
    Task<bool> IsLocalMailboxAsync(Guid tenantId, string address, CancellationToken cancellationToken = default) => Task.FromResult(false);
}

public sealed class MailFlowEngine : IMailFlowEngine
{
    private readonly AppDbContext _dbContext;
    private readonly ILogger<MailFlowEngine>? _logger;
    private static long _failureCount;
    public static long FailureCount => Interlocked.Read(ref _failureCount);
    public static void RecordFailure() => Interlocked.Increment(ref _failureCount);

    public MailFlowEngine(AppDbContext dbContext, ILogger<MailFlowEngine>? logger = null)
    {
        _dbContext = dbContext;
        _logger = logger;
    }

    public async Task<RuleSimulationResultV1> SimulateRulesAsync(Guid tenantId, RuleSampleV1 sample,
        CancellationToken cancellationToken = default, string direction = "inbound")
    {
        var scopedAddress = direction == "outbound" ? sample.Sender : sample.Recipient;
        var recipientDomain = scopedAddress.Split('@').LastOrDefault()?.Trim();
        var domainId = recipientDomain is null ? null : await _dbContext.Domains.AsNoTracking()
            .Where(domain => domain.TenantId == tenantId && domain.Name.ToLower() == recipientDomain.ToLower())
            .Select(domain => (Guid?)domain.Id).FirstOrDefaultAsync(cancellationToken);
        sample = sample with { RecipientIsInternal = direction == "outbound" ? false : domainId is not null, RecipientDomainId = domainId };
        var entities = await _dbContext.MailFlowRules.AsNoTracking()
            .Where(rule => rule.TenantId == tenantId && rule.IsEnabled && !rule.PendingReview && rule.Direction == direction && (rule.DomainId == null || rule.DomainId == domainId))
            .OrderBy(rule => rule.Priority).ThenBy(rule => rule.CreatedAt).ThenBy(rule => rule.Id).ToListAsync(cancellationToken);
        return EvaluateRules(entities.Select(ToContract).ToList(), sample, _logger);
    }

    public Task<RuleSimulationResultV1> EvaluateAsync(Guid tenantId, RuleSampleV1 sample, CancellationToken cancellationToken = default) =>
        SimulateRulesAsync(tenantId, sample, cancellationToken);

    public Task<RuleSimulationResultV1> EvaluateOutboundAsync(Guid tenantId, RuleSampleV1 sample, CancellationToken cancellationToken = default) =>
        SimulateRulesAsync(tenantId, sample, cancellationToken, "outbound");

    public async Task RecordFiresAsync(Guid tenantId, Guid queueItemId, RuleSimulationResultV1 result, CancellationToken cancellationToken = default)
    {
        var fired = result.Rules.Where(trace => trace.Matched && trace.RuleId.HasValue).ToList();
        var ids = fired.Select(trace => trace.RuleId!.Value).ToArray();
        var entities = await _dbContext.MailFlowRules.Where(rule => rule.TenantId == tenantId && ids.Contains(rule.Id)).ToDictionaryAsync(rule => rule.Id, cancellationToken);
        foreach (var trace in fired)
        {
            if (!entities.TryGetValue(trace.RuleId!.Value, out var rule)) continue;
            var now = DateTimeOffset.UtcNow;
            rule.FireCount++; rule.LastFiredAt = now; rule.UpdatedAt = now;
            _dbContext.MailFlowRuleTraces.Add(new MailFlowRuleTrace
            {
                Id = Guid.NewGuid(),
                TenantId = tenantId,
                QueueItemId = queueItemId,
                RuleId = rule.Id,
                ActionsJson = JsonSerializer.Serialize(trace.Actions.Select(action => action.Type)),
                FiredAt = now,
                CreatedAt = now,
                UpdatedAt = now
            });
        }
        if (fired.Count > 0) await _dbContext.SaveChangesAsync(cancellationToken);
    }

    public Task<bool> IsLocalMailboxAsync(Guid tenantId, string address, CancellationToken cancellationToken = default) =>
        _dbContext.Mailboxes.AsNoTracking().AnyAsync(mailbox => mailbox.TenantId == tenantId && mailbox.Address.ToLower() == address.Trim().ToLower(), cancellationToken);

    public static RuleSimulationResultV1 EvaluateRules(IReadOnlyList<MailFlowRuleContract> rules, RuleSampleV1 sample, ILogger? logger = null)
    {
        var traces = new List<RuleEvaluationTrace>();
        var finalActions = new List<RuleActionTrace>();
        RuleRejectResult? reject = null;
        var disposition = "deliver";
        foreach (var rule in rules.OrderBy(rule => rule.Priority).ThenBy(rule => rule.CreatedAt).ThenBy(rule => rule.Id))
        {
            if (rule.SchemaVersion != 1)
            {
                const string reason = "Unsupported mail-flow rule schema version.";
                logger?.LogWarning("Skipping mail-flow rule {RuleId}: {Reason}", rule.Id, reason);
                traces.Add(new RuleEvaluationTrace(rule.Id, rule.Name, false, reason, [], []));
                continue;
            }
            if (rule.Scope.DomainId is Guid scopeDomainId && sample.RecipientDomainId != scopeDomainId)
            {
                traces.Add(new RuleEvaluationTrace(rule.Id, rule.Name, false, "Rule scope does not match the recipient domain.", [], []));
                continue;
            }
            var invalid = RuleSchemaV1Validator.Validate(new MailFlowRuleWrite(rule.Name, rule.Description, rule.Scope,
                rule.Direction, rule.MatchMode, rule.Priority, rule.IsEnabled, rule.StopAfterMatch, rule.Conditions, rule.Actions));
            if (invalid.Count > 0)
            {
                var reason = invalid[0].Message;
                logger?.LogWarning("Skipping invalid mail-flow rule {RuleId}: {Reason}", rule.Id, reason);
                traces.Add(new RuleEvaluationTrace(rule.Id, rule.Name, false, reason, [], []));
                continue;
            }
            var conditions = new List<RuleConditionTrace>();
            foreach (var (condition, index) in rule.Conditions.Select((value, index) => (value, index)))
            {
                var (actual, matched) = EvaluateCondition(condition, sample, logger);
                conditions.Add(new RuleConditionTrace(index, condition.Field, condition.Operator, condition.Value, actual, condition.Negate ? !matched : matched));
            }
            var didMatch = conditions.Count > 0 && (rule.MatchMode == "any" ? conditions.Any(c => c.Result) : conditions.All(c => c.Result));
            var actions = didMatch ? rule.Actions.Select(action => new RuleActionTrace(action.Type)).ToList() : [];
            traces.Add(new RuleEvaluationTrace(rule.Id, rule.Name, didMatch, conditions.Count == 0 ? "Rule has no valid conditions." : null, conditions, actions, didMatch ? rule.Actions : []));
            if (!didMatch) continue;
            finalActions.AddRange(actions);
            var rejectAction = rule.Actions.FirstOrDefault(action => action.Type == "reject");
            if (rejectAction is not null)
            {
                reject = new RuleRejectResult(rejectAction.SmtpCode ?? 550, rejectAction.EnhancedCode ?? "5.7.1", rejectAction.Message ?? "Rejected by policy");
                disposition = "reject";
            }
            else if (rule.Actions.Any(action => action.Type == "quarantine") && disposition == "deliver") disposition = "quarantine";
            if (reject is not null || disposition == "quarantine" || rule.StopAfterMatch || rule.Actions.Any(action => action.Type == "stop_processing")) break;
        }
        return new RuleSimulationResultV1(disposition, reject, traces, finalActions);
    }

    public static MailFlowRuleContract ToContract(MailFlowRule rule)
    {
        try
        {
            var conditions = JsonSerializer.Deserialize<List<RuleConditionV1>>(rule.ConditionsJson, RuleSchemaJson.Options) ?? [];
            var actions = JsonSerializer.Deserialize<List<RuleActionV1>>(rule.ActionsJson, RuleSchemaJson.Options) ?? [];
            return new(rule.Id, rule.Name, rule.Description, rule.SchemaVersion, rule.Direction,
                new RuleScope(rule.DomainId.HasValue ? "domain" : "tenant", rule.DomainId), rule.MatchMode,
                rule.Priority, rule.IsEnabled, rule.StopAfterMatch, rule.PendingReview, conditions, actions,
                rule.CreatedAt, rule.UpdatedAt, rule.UpdatedBy, rule.LastFiredAt, rule.FireCount);
        }
        catch (JsonException)
        {
            return new(rule.Id, rule.Name, rule.Description, rule.SchemaVersion, rule.Direction,
                new RuleScope(rule.DomainId.HasValue ? "domain" : "tenant", rule.DomainId), rule.MatchMode,
                rule.Priority, rule.IsEnabled, rule.StopAfterMatch, rule.PendingReview, [], [],
                rule.CreatedAt, rule.UpdatedAt, rule.UpdatedBy, rule.LastFiredAt, rule.FireCount);
        }
    }

    private static (string? Actual, bool Match) EvaluateCondition(RuleConditionV1 condition, RuleSampleV1 sample, ILogger? logger)
    {
        var value = condition.Value;
        string? actual = condition.Field switch
        {
            "sender_address" => sample.Sender,
            "recipient_address" => sample.Recipient,
            "sender_domain" => sample.Sender.Split('@').LastOrDefault(),
            "recipient_domain" => sample.Recipient.Split('@').LastOrDefault(),
            "subject" => sample.Subject,
            "body_text" => sample.BodyText,
            "header" => sample.Headers.GetValueOrDefault(condition.HeaderName ?? string.Empty),
            "size_bytes" => sample.SizeBytes.ToString(System.Globalization.CultureInfo.InvariantCulture),
            "recipient_count" => sample.RecipientCount.ToString(System.Globalization.CultureInfo.InvariantCulture),
            "has_attachment" => sample.Attachments.Count > 0 ? "true" : "false",
            "attachment_name" => string.Join(",", sample.Attachments.Select(attachment => attachment.Name)),
            "attachment_extension" => string.Join(",", sample.Attachments.Select(attachment => Path.GetExtension(attachment.Name))),
            "attachment_content_type" => string.Join(",", sample.Attachments.Select(attachment => attachment.ContentType)),
            "spam_score" => sample.SpamScore.ToString(System.Globalization.CultureInfo.InvariantCulture),
            "spf_result" => sample.SpfResult,
            "dkim_result" => sample.DkimResult,
            "dmarc_result" => sample.DmarcResult,
            "source_ip" => sample.SourceIp,
            "recipient_is_internal" => sample.RecipientIsInternal ? "true" : "false",
            _ => null
        };
        var actualCandidates = condition.Field switch
        {
            "attachment_name" => sample.Attachments.Select(attachment => attachment.Name).ToList(),
            "attachment_extension" => sample.Attachments.Select(attachment => Path.GetExtension(attachment.Name)).ToList(),
            "attachment_content_type" => sample.Attachments.Select(attachment => attachment.ContentType).ToList(),
            _ => actual is null ? [] : new List<string> { actual }
        };
        var expects = value.ValueKind == JsonValueKind.String ? value.GetString() ?? "" : value.ToString();
        bool match;
        if (condition.Operator == "exists")
            match = actual is not null;
        else if (condition.Operator == "in_list")
            match = value.ValueKind == JsonValueKind.Array && actualCandidates.Any(candidate => value.EnumerateArray().Any(entry => Compare(candidate, entry.ToString(), "equals", logger)));
        else if (condition.Operator is "greater_than" or "less_than")
        {
            _ = double.TryParse(actual, System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out var actualNumber);
            _ = value.TryGetDouble(out var expectedNumber);
            match = condition.Operator == "greater_than" ? actualNumber > expectedNumber : actualNumber < expectedNumber;
        }
        else if (condition.Operator == "in_cidr") match = IsIpInCidr(sample.SourceIp, expects);
        else match = actualCandidates.Any(candidate => Compare(candidate, expects, condition.Operator, logger));
        return (actual, match);
    }

    private static bool Compare(string? actual, string expected, string op, ILogger? logger = null)
    {
        if (actual is null) return false;
        return op switch
        {
            "equals" => actual.Equals(expected, StringComparison.OrdinalIgnoreCase),
            "contains" => actual.Contains(expected, StringComparison.OrdinalIgnoreCase),
            "starts_with" => actual.StartsWith(expected, StringComparison.OrdinalIgnoreCase),
            "ends_with" => actual.EndsWith(expected, StringComparison.OrdinalIgnoreCase),
            "matches_regex" => IsRegexMatch(actual, expected, logger),
            _ => false
        };
    }

    private static bool IsRegexMatch(string actual, string pattern, ILogger? logger)
    {
        try { return Regex.IsMatch(actual, pattern, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant, TimeSpan.FromMilliseconds(100)); }
        catch (RegexMatchTimeoutException) { logger?.LogWarning("Mail-flow regex exceeded the 100 ms evaluation timeout"); return false; }
        catch (ArgumentException) { logger?.LogWarning("Invalid mail-flow regex skipped during evaluation"); return false; }
    }

    private static bool IsIpInCidr(string ip, string cidr)
    {
        try
        {
            var parts = cidr.Split('/');
            if (!System.Net.IPAddress.TryParse(ip, out var address) || !System.Net.IPAddress.TryParse(parts[0], out var network)) return false;
            var prefix = parts.Length == 1 ? address.GetAddressBytes().Length * 8 : int.Parse(parts[1], System.Globalization.CultureInfo.InvariantCulture);
            var a = address.GetAddressBytes(); var n = network.GetAddressBytes();
            if (a.Length != n.Length || prefix < 0 || prefix > a.Length * 8) return false;
            for (var i = 0; i < a.Length; i++) { var bits = Math.Clamp(prefix - i * 8, 0, 8); var mask = bits == 0 ? 0 : 0xff << (8 - bits); if ((a[i] & mask) != (n[i] & mask)) return false; }
            return true;
        }
        catch { return false; }
    }

    private static class RuleSchemaJson
    {
        public static readonly JsonSerializerOptions Options = new() { PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower, PropertyNameCaseInsensitive = true };
    }

}
