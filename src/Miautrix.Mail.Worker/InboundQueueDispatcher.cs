using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Miautrix.Mail.AntiMalware;
using Miautrix.Mail.AntiSpam;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Storage;
using Miautrix.Mail.Application.Mail.Mime;
using Miautrix.Mail.Application.Mail;
using Miautrix.Mail.Application.Licensing;
using MimeKit;
using Miautrix.Mail.Licensing;
using Miautrix.Mail.Application.Transport;
using Miautrix.Mail.MailFlow;
using Miautrix.Mail.Queue;
using System.Text.Json;

namespace Miautrix.Mail.Worker;

public sealed class InboundQueueDispatcher : BackgroundService
{
    private static readonly TimeSpan PollInterval = TimeSpan.FromSeconds(5);
    private const int BatchSize = 50;

    private const string SpamSupectedReleasedTag = "[SPAM Supected-Released]";

    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<InboundQueueDispatcher> _logger;
    private readonly InboundAuthenticationOptions? _inboundAuthenticationOptions;
    private readonly ILicenseSuspensionProbe? _licenseProbe;

    public InboundQueueDispatcher(IServiceScopeFactory scopeFactory, ILogger<InboundQueueDispatcher> logger, InboundAuthenticationOptions? inboundAuthenticationOptions = null, ILicenseSuspensionProbe? licenseSuspensionProbe = null)
    {
        _scopeFactory = scopeFactory;
        _logger = logger;
        _inboundAuthenticationOptions = inboundAuthenticationOptions;
        _licenseProbe = licenseSuspensionProbe;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _logger.LogInformation("Inbound Queue Dispatcher started.");

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                if (_licenseProbe is not null && await _licenseProbe.IsSuspendedAsync(stoppingToken))
                {
                    await Task.Delay(PollInterval, stoppingToken);
                    continue;
                }
                await ProcessPendingMessagesAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error occurred while processing inbound queue.");
            }

            await Task.Delay(PollInterval, stoppingToken);
        }
    }

    internal async Task ProcessPendingMessagesAsync(CancellationToken ct)
    {
        if (_licenseProbe is not null && await _licenseProbe.IsSuspendedAsync(ct))
            return;

        List<Guid> pendingItemIds;
        using (var listScope = _scopeFactory.CreateScope())
        {
            var listDb = listScope.ServiceProvider.GetRequiredService<AppDbContext>();
            pendingItemIds = await listDb.SmtpQueue
                .Where(q => q.Direction == QueueDirection.Inbound && q.Status == "Pending" && q.NextAttemptAt <= DateTimeOffset.UtcNow)
                .OrderBy(q => q.CreatedAt)
                .Take(BatchSize)
                .Select(q => q.Id)
                .ToListAsync(ct);
        }

        if (pendingItemIds.Count == 0) return;

        // Each item gets its own scope (and therefore its own AppDbContext/ChangeTracker and
        // database transaction). One item's processing or persistence failure can then only ever
        // affect that item's own SaveChangesAsync call; it cannot roll back, detach, or otherwise
        // hide the result of any other item in the same batch -- including items processed earlier
        // or later in this same pass.
        foreach (var itemId in pendingItemIds)
        {
            if (_licenseProbe is not null && await _licenseProbe.IsSuspendedAsync(ct)) return;
            using var itemScope = _scopeFactory.CreateScope();
            var db = itemScope.ServiceProvider.GetRequiredService<AppDbContext>();
            var quarantineService = itemScope.ServiceProvider.GetRequiredService<IQuarantineService>();
            var antiMalwareScanner = itemScope.ServiceProvider.GetRequiredService<IAntiMalwareScanner>();
            var storage = itemScope.ServiceProvider.GetRequiredService<IMailStorage>();
            var mimeParser = itemScope.ServiceProvider.GetRequiredService<IMimeMessageParser>();
            var uidAllocator = itemScope.ServiceProvider.GetRequiredService<IMessageUidAllocator>();
            var sieveDeliveryService = itemScope.ServiceProvider.GetRequiredService<ISieveDeliveryService>();
            var mailFlowEngine = itemScope.ServiceProvider.GetRequiredService<IMailFlowEngine>();
            var smtpQueueManager = itemScope.ServiceProvider.GetRequiredService<ISmtpQueueManager>();
            var recipientResolver = itemScope.ServiceProvider.GetRequiredService<IRecipientResolver>();
            var calendarService = itemScope.ServiceProvider.GetService<ICalendarService>();
            var imipMapper = itemScope.ServiceProvider.GetService<IInboundImipMapper>();

            var item = await db.SmtpQueue.FirstOrDefaultAsync(q => q.Id == itemId, ct);
            if (item == null) continue;
            Mailbox? deliveredMailbox = null;

            try
            {
                await ProcessItemAsync(db, quarantineService, antiMalwareScanner, storage, mimeParser, uidAllocator, sieveDeliveryService, mailFlowEngine, smtpQueueManager, recipientResolver, mailbox => deliveredMailbox = mailbox, item, ct);
                await db.SaveChangesAsync(ct);
                if (item.Status == "Delivered" && deliveredMailbox is not null && calendarService is not null && imipMapper is not null)
                {
                    await RunImipFailOpenAsync(() => ApplyInboundImipAsync(db, calendarService, imipMapper, deliveredMailbox, item, ct), _logger, item.Id);
                }
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to process inbound message {ItemId} for {Recipient}", item.Id, item.Recipient);

                // Discard every change this item's failed attempt made (new Message/Quarantine/
                // MalwareVerdict rows, folder creation, etc.) and record the failure on a clean
                // tracked copy of just this item, in its own dedicated scope/context.
                foreach (var entry in db.ChangeTracker.Entries().ToList())
                {
                    entry.State = EntityState.Detached;
                }

                db.Attach(item);
                item.Status = "Failed";
                item.LastError = ex.Message;
                item.UpdatedAt = DateTimeOffset.UtcNow;

                try
                {
                    await db.SaveChangesAsync(ct);
                }
                catch (Exception saveEx)
                {
                    _logger.LogError(saveEx, "Failed to record failure status for inbound message {ItemId} for {Recipient}", item.Id, item.Recipient);
                }
            }
        }
    }

    private async Task ProcessItemAsync(
        AppDbContext db,
        IQuarantineService quarantineService,
        IAntiMalwareScanner antiMalwareScanner,
        IMailStorage storage,
        IMimeMessageParser mimeParser,
        IMessageUidAllocator uidAllocator,
        ISieveDeliveryService sieveDeliveryService,
        IMailFlowEngine mailFlowEngine,
        ISmtpQueueManager smtpQueueManager,
        IRecipientResolver recipientResolver,
        Action<Mailbox> onLocalDelivery,
        SmtpQueueItem item,
        CancellationToken ct)
    {
        var originalRecipient = item.Recipient;
        var resolvedRecipient = await recipientResolver.ResolveAsync(item.TenantId, originalRecipient, ct);
        var mailbox = resolvedRecipient.MailboxId is { } mailboxId
            ? await db.Mailboxes.FirstOrDefaultAsync(m => m.TenantId == item.TenantId && m.IsActive && m.Id == mailboxId, ct)
            : null;
        if (mailbox is not null && !HasHeader(item.RawMessage, "X-Original-To"))
            item.RawMessage = AddDeliveryHeaders(item.RawMessage, originalRecipient, !HasHeader(item.RawMessage, "Delivered-To"));

        var parsed = mimeParser.Parse(item.RawMessage);
        var subject = item.Subject ?? parsed.Subject ?? "No Subject";

        var recipientDomain = item.Recipient.Split('@').LastOrDefault()?.Trim().ToLowerInvariant();
        var domain = recipientDomain is null
            ? null
            : await db.Domains.FirstOrDefaultAsync(d => d.TenantId == item.TenantId && d.Name.ToLower() == recipientDomain, ct);

        if (domain?.MalwareScanningEnabled == true && parsed.Attachments.Count > 0)
        {
            foreach (var attachment in parsed.Attachments)
            {
                var policyReason = AttachmentPolicy.GetPolicyBlockReason(
                    attachment.FileName ?? "attachment",
                    attachment.Content.LongLength,
                    domain.MalwareBlockExecutables,
                    domain.MalwareBlockMacros,
                    domain.MalwareBlockEncryptedArchives,
                    domain.MalwareMaxFileSizeBytes);

                var scan = policyReason is null
                    ? await antiMalwareScanner.ScanAsync(attachment.Content, ct)
                    : new AntiMalwareScanResult(true, true, policyReason, "policy", "blocked", policyReason, 0);

                db.MalwareVerdicts.Add(new MalwareVerdict
                {
                    Id = Guid.NewGuid(),
                    TenantId = item.TenantId,
                    Sender = item.Sender,
                    Recipient = item.Recipient,
                    IsMalware = scan.IsMalware,
                    ThreatName = scan.ThreatName,
                    Engine = scan.Engine,
                    CreatedAt = DateTimeOffset.UtcNow,
                    UpdatedAt = DateTimeOffset.UtcNow
                });

                if (scan.IsMalware)
                {
                    var detectedAction = domain.MalwareDetectedAction ?? "quarantine";

                    if (string.Equals(detectedAction, "discard", StringComparison.OrdinalIgnoreCase))
                    {
                        _logger.LogInformation(
                            "Discarding malware-detected message {QueueItemId} for {Recipient} (action={DetectedAction}).",
                            item.Id,
                            item.Recipient,
                            detectedAction);

                        // Discard means remove from the SMTP queue so it does not remain locked in
                        // Pending/Retry buckets.
                        db.SmtpQueue.Remove(item);
                        return;
                    }

                    var quarantine = new QuarantineItem
                    {
                        Id = Guid.NewGuid(),
                        TenantId = item.TenantId,
                        Sender = item.Sender,
                        Recipient = item.Recipient,
                        Subject = subject,
                        RawMessage = item.RawMessage,
                        SpamScore = 0,
                        Threshold = 0,
                        ReasonsJson = $"[{{\"RuleName\":\"{scan.ThreatName ?? scan.ErrorCode ?? "MALWARE_DETECTED"}\",\"Score\":0,\"Reason\":\"Attachment blocked by anti-malware policy\"}}]",
                        Status = "Quarantined",
                        QuarantinedAt = DateTimeOffset.UtcNow,
                        IsDelivered = false,
                        CreatedAt = DateTimeOffset.UtcNow,
                        UpdatedAt = DateTimeOffset.UtcNow
                    };
                    db.Quarantine.Add(quarantine);
                    item.Status = "Quarantined";
                    item.LastError = scan.ThreatName ?? scan.ErrorCode ?? "Malware detected.";
                    item.UpdatedAt = DateTimeOffset.UtcNow;
                    return;
                }
            }
        }

        var mailContext = new InboundMailContext(
            Sender: item.Sender,
            Recipient: item.Recipient,
            ClientIp: null,
            Subject: subject,
            RawMessage: item.RawMessage);

        // Spam routing:
        // - If high-confidence: quarantine (existing flow)
        // - If suspicious: deliver into the mailbox Junk folder
        // - Else: deliver into Inbox
        //
        // Thresholds are domain-configurable.
        var junkThreshold = domain?.SpamHeaderScore ?? 6.0;
        var quarantineThreshold = domain?.SpamQuarantineScore ?? 10.0;

        // If the admin explicitly released a quarantined spam message, prevent it from being re-quarantined.
        // AdminService tags the subject with the exact prefix below before enqueuing.
        var quarantineEvalThreshold = item.Subject != null && item.Subject.Contains(SpamSupectedReleasedTag, StringComparison.OrdinalIgnoreCase)
            ? 1000.0
            : quarantineThreshold;

        var result = await quarantineService.ProcessInboundMessageAsync(
            item.TenantId,
            mailContext,
            threshold: quarantineEvalThreshold,
            cancellationToken: ct);

        if (!result.Delivered)
        {
            item.Status = result.Quarantined ? "Quarantined" : "Failed";
            item.UpdatedAt = DateTimeOffset.UtcNow;
            return;
        }

        var dmarcQuarantine = _inboundAuthenticationOptions?.Mode == AuthenticationMode.Enforce &&
            InboundAuthenticationHeaderParser.IsOwnDmarcQuarantine(item.RawMessage, _inboundAuthenticationOptions.AuthservId);
        var policyFolderName = (string?)null;
        var policyRedirect = (string?)null;
        var bccAddresses = new List<string>();
        var effectiveScore = result.Score;
        var markAsSpam = false;
        RuleSimulationResultV1 policyResult;
        try
        {
            var headerValues = ParseHeaders(parsed.RawHeaders);
            var authResults = headerValues.GetValueOrDefault("Authentication-Results") ?? string.Empty;
            var sample = new RuleSampleV1(item.Sender, item.Recipient, subject, headerValues,
                parsed.BodyText is { Length: > 262144 } longBody ? longBody[..262144] : parsed.BodyText,
                Encoding.UTF8.GetByteCount(item.RawMessage),
                parsed.Attachments.Select(attachment => new RuleAttachmentSample(attachment.FileName ?? string.Empty, attachment.ContentType)).ToList(),
                result.Score, ReadAuthResult(authResults, "spf"), ReadAuthResult(authResults, "dkim"), ReadAuthResult(authResults, "dmarc"), item.SourceIp ?? string.Empty);
            policyResult = await mailFlowEngine.EvaluateAsync(item.TenantId, sample, ct);

            var fired = policyResult.Rules.Where(trace => trace.Matched && trace.RuleId.HasValue).ToList();
            var firedIds = fired.Select(trace => trace.RuleId!.Value).ToArray();
            var firedEntities = await db.MailFlowRules.Where(rule => rule.TenantId == item.TenantId && firedIds.Contains(rule.Id)).ToDictionaryAsync(rule => rule.Id, ct);
            foreach (var trace in fired)
            {
                if (trace is null) continue;
                if (!firedEntities.TryGetValue(trace.RuleId!.Value, out var rule)) continue;
                rule.FireCount++;
                rule.LastFiredAt = DateTimeOffset.UtcNow;
                rule.UpdatedAt = DateTimeOffset.UtcNow;
                var actionTypes = trace.Actions?.Select(action => action.Type).ToList() ?? [];
                db.MailFlowRuleTraces.Add(new MailFlowRuleTrace
                {
                    Id = Guid.NewGuid(),
                    TenantId = item.TenantId,
                    QueueItemId = item.Id,
                    RuleId = rule.Id,
                    ActionsJson = JsonSerializer.Serialize(actionTypes),
                    FiredAt = DateTimeOffset.UtcNow,
                    CreatedAt = DateTimeOffset.UtcNow,
                    UpdatedAt = DateTimeOffset.UtcNow
                });
            }

            var actionOptions = new JsonSerializerOptions { PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower, PropertyNameCaseInsensitive = true };
            foreach (var trace in fired)
            {
                if (!firedEntities.TryGetValue(trace.RuleId!.Value, out var rule)) continue;
                var actions = JsonSerializer.Deserialize<List<RuleActionV1>>(rule.ActionsJson, actionOptions) ?? [];
                foreach (var action in actions)
                {
                    switch (action.Type)
                    {
                        case "quarantine":
                            AddRuleQuarantine(db, item, subject, effectiveScore, quarantineThreshold);
                            item.Status = "Quarantined"; item.UpdatedAt = DateTimeOffset.UtcNow;
                            return;
                        case "deliver_to_folder": policyFolderName = action.FolderName; break;
                        case "mark_as_spam": markAsSpam = true; break;
                        case "set_spam_score": effectiveScore = action.Score ?? effectiveScore; break;
                        case "add_header":
                            item.RawMessage = RewriteHeader(item.RawMessage, action.Name!, action.Value);
                            parsed = mimeParser.Parse(item.RawMessage);
                            subject = action.Name!.Equals("Subject", StringComparison.OrdinalIgnoreCase)
                                ? action.Value ?? subject
                                : subject;
                            break;
                        case "remove_header": item.RawMessage = RewriteHeader(item.RawMessage, action.Name!, null); parsed = mimeParser.Parse(item.RawMessage); break;
                        case "prepend_subject": subject = action.Text + subject; item.RawMessage = RewriteHeader(item.RawMessage, "Subject", subject); parsed = mimeParser.Parse(item.RawMessage); break;
                        case "redirect": policyRedirect = action.Address; break;
                        case "bcc": if (!string.IsNullOrWhiteSpace(action.Address)) bccAddresses.Add(action.Address); break;
                    }
                }
            }

            if (policyRedirect is not null)
            {
                item.Recipient = policyRedirect;
                var redirectedRecipient = await recipientResolver.ResolveAsync(item.TenantId, policyRedirect, ct);
                mailbox = redirectedRecipient.MailboxId is { } redirectedMailboxId
                    ? await db.Mailboxes.FirstOrDefaultAsync(
                        candidate => candidate.TenantId == item.TenantId && candidate.IsActive && candidate.Id == redirectedMailboxId,
                        ct)
                    : null;
            }
            foreach (var bcc in bccAddresses)
                await smtpQueueManager.EnqueueAsync(item.TenantId, item.Sender, bcc, item.RawMessage, QueueDirection.Outbound, subject, ct);
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
        catch (Exception ex)
        {
            MailFlowEngine.RecordFailure();
            _logger.LogError(ex, "Mail-flow delivery evaluation failed for queue item {QueueItemId}; delivering fail-open", item.Id);
            policyResult = new RuleSimulationResultV1("deliver", null, [], []);
            policyFolderName = null; policyRedirect = null; bccAddresses.Clear(); effectiveScore = result.Score; markAsSpam = false;
        }

        foreach (var trace in policyResult.Rules.Where(trace => trace.Matched))
        {
            if (trace.Actions.Any(action => action.Type == "reject"))
                _logger.LogWarning("Reject action reached delivery for queue item {QueueItemId}; SMTP stage was bypassed", item.Id);
        }

        var deliveredRole = markAsSpam || dmarcQuarantine || effectiveScore >= junkThreshold ? "junk" : "inbox";



        var recipient = item.Recipient.Trim().ToLowerInvariant();
        if (policyRedirect is not null)
        {
            var redirectDomain = policyRedirect.Split('@').LastOrDefault()?.Trim().ToLowerInvariant();
            var isHostedRedirect = redirectDomain is not null && await db.Domains.AnyAsync(domainRow => domainRow.TenantId == item.TenantId && domainRow.Name.ToLower() == redirectDomain, ct);
            if (!isHostedRedirect)
            {
                await smtpQueueManager.EnqueueAsync(item.TenantId, item.Sender, policyRedirect, item.RawMessage, QueueDirection.Outbound, subject, ct);
                item.Status = "Delivered"; item.UpdatedAt = DateTimeOffset.UtcNow;
                return;
            }
        }
        if (mailbox == null)
        {
            _logger.LogWarning(
                "No mailbox found for recipient {Recipient} in tenant {TenantId}",
                item.Recipient,
                item.TenantId);
            item.Status = "DeadLetter";
            item.LastError = "Recipient mailbox not found.";
            item.UpdatedAt = DateTimeOffset.UtcNow;
            return;
        }

        // Sieve executes once per accepted inbound recipient, after parsing and mailbox resolution,
        // before quota/folder selection; authenticated submissions use the outbound queue path.
        var hasAdminRuleAction = policyResult.Rules.Any(trace => trace.Matched && trace.Actions.Count > 0);
        var sieveDecision = policyFolderName is not null
            ? new SieveDeliveryDecision(StoreLocally: true, FolderName: policyFolderName)
            : markAsSpam
                ? new SieveDeliveryDecision()
                : await sieveDeliveryService.EvaluateAsync(mailbox, item, parsed, deliveredRole, ct);
        if (hasAdminRuleAction && (policyFolderName is not null || markAsSpam))
            sieveDecision = policyFolderName is not null ? new SieveDeliveryDecision(StoreLocally: true, FolderName: policyFolderName) : new SieveDeliveryDecision();
        if (!sieveDecision.StoreLocally)
        {
            db.SmtpQueue.Remove(item);
            return;
        }

        onLocalDelivery(mailbox);

        // Reception issues (like missing mailbox or quota exceeded) must not look like outbound
        // transport failures. DeadLetter is the final state for these inbox problems.
        var rawMessageBytes = Encoding.UTF8.GetBytes(item.RawMessage ?? string.Empty);
        var estimatedMessageSizeBytes = rawMessageBytes.Length;
        if (mailbox.UsedBytes + estimatedMessageSizeBytes > mailbox.QuotaBytes)
        {
            _logger.LogWarning(
                "Mailbox quota exceeded for recipient {Recipient} in tenant {TenantId}. UsedBytes={UsedBytes}, QuotaBytes={QuotaBytes}, IncomingBytes={IncomingBytes}",
                item.Recipient,
                item.TenantId,
                mailbox.UsedBytes,
                mailbox.QuotaBytes,
                estimatedMessageSizeBytes);

            item.Status = "DeadLetter";
            item.LastError = "Mailbox quota exceeded.";
            item.UpdatedAt = DateTimeOffset.UtcNow;
            return;
        }

        var desiredRole = deliveredRole;
        var dmarcFlagFallback = false;
        if (dmarcQuarantine)
        {
            var junkFolderExists = await db.Folders.AnyAsync(f => f.TenantId == item.TenantId && f.MailboxId == mailbox.Id && f.Role == "junk", ct);
            if (!junkFolderExists)
            {
                desiredRole = "inbox";
                dmarcFlagFallback = true;
            }
        }

        var folder = sieveDecision.FolderId is Guid sieveFolderId
            ? db.Folders.Local.FirstOrDefault(f => f.Id == sieveFolderId)
                ?? await db.Folders.FirstOrDefaultAsync(f => f.TenantId == item.TenantId && f.MailboxId == mailbox.Id && f.Id == sieveFolderId, ct)
            : sieveDecision.FolderName is not null
                ? await db.Folders.FirstOrDefaultAsync(f => f.TenantId == item.TenantId && f.MailboxId == mailbox.Id && f.Name.ToLower() == sieveDecision.FolderName.ToLower(), ct)
                : await db.Folders.FirstOrDefaultAsync(f => f.TenantId == item.TenantId && f.MailboxId == mailbox.Id && f.Role == desiredRole, ct);

        if (folder == null)
        {
            var folderName = policyFolderName ?? sieveDecision.FolderName ?? (desiredRole.ToLowerInvariant() switch
            {
                "inbox" => "Inbox",
                "junk" => "Junk",
                _ => desiredRole
            });

            folder = new Folder
            {
                Id = Guid.NewGuid(),
                TenantId = item.TenantId,
                MailboxId = mailbox.Id,
                Name = folderName,
                Role = sieveDecision.FolderName is not null ? "custom" : desiredRole,
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = DateTimeOffset.UtcNow
            };
            db.Folders.Add(folder);
        }

        var destinationFolders = new List<Folder> { folder };
        if (sieveDecision.CopyToDefault)
        {
            var defaultFolder = db.Folders.Local.FirstOrDefault(f => f.TenantId == item.TenantId && f.MailboxId == mailbox.Id && f.Role == deliveredRole)
                ?? await db.Folders.FirstOrDefaultAsync(f => f.TenantId == item.TenantId && f.MailboxId == mailbox.Id && f.Role == deliveredRole, ct);
            if (defaultFolder is null)
            {
                var defaultName = deliveredRole.Equals("junk", StringComparison.OrdinalIgnoreCase) ? "Junk" : "Inbox";
                defaultFolder = new Folder { Id = Guid.NewGuid(), TenantId = item.TenantId, MailboxId = mailbox.Id, Name = defaultName, Role = deliveredRole, CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow };
                db.Folders.Add(defaultFolder);
            }
            if (defaultFolder.Id != folder.Id) destinationFolders.Add(defaultFolder);
        }

        // UID allocation is persisted per folder, so newly-created Sieve destinations must exist
        // before the allocator is called.
        if (destinationFolders.Any(destination => db.Entry(destination).State == EntityState.Added))
        {
            await db.SaveChangesAsync(ct);
        }

        using var contentStream = new MemoryStream(rawMessageBytes);
        var storageResult = await storage.StoreAsync(contentStream, ct);
        var now = DateTimeOffset.UtcNow;
        var messages = new List<Message>();
        // DMARC quarantine with no Junk folder falls back to INBOX flagged (inbound auth, v2.2).
        var deliveryFlags = (sieveDecision.Flags ?? []).Concat(dmarcFlagFallback ? ["\\Flagged"] : Array.Empty<string>()).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
        foreach (var destination in destinationFolders)
        {
            var message = new Message
            {
                Id = Guid.NewGuid(),
                TenantId = item.TenantId,
                MailboxId = mailbox.Id,
                FolderId = destination.Id,
                Uid = await uidAllocator.AllocateAsync(item.TenantId, destination.Id, cancellationToken: ct),
                Sender = item.Sender,
                Recipient = item.Recipient,
                Subject = subject,
                Date = parsed.Date ?? now,
                ContentHash = storageResult.ContentHash,
                StoragePath = storageResult.StoragePath,
                SizeBytes = storageResult.SizeBytes,
                IsRead = false,
                RawHeaders = parsed.RawHeaders,
                Flags = string.Join(' ', deliveryFlags),
                BodyText = parsed.BodyText,
                BodyHtml = parsed.BodyHtml,
                CreatedAt = now,
                UpdatedAt = now
            };
            messages.Add(message);
            db.Messages.Add(message);
            foreach (var flag in deliveryFlags)
                db.MessageFlags.Add(new MessageFlag { Id = Guid.NewGuid(), TenantId = item.TenantId, MessageId = message.Id, Flag = flag, CreatedAt = now, UpdatedAt = now });
        }

        foreach (var parsedAttachment in parsed.Attachments)
        {
            await using var attachmentStream = new MemoryStream(parsedAttachment.Content);
            var attachmentStorage = await storage.StoreAsync(attachmentStream, ct);
            foreach (var message in messages)
            {
                db.Attachments.Add(new Attachment
                {
                    Id = Guid.NewGuid(),
                    TenantId = item.TenantId,
                    MessageId = message.Id,
                    FileName = parsedAttachment.FileName ?? "attachment",
                    ContentType = parsedAttachment.ContentType,
                    SizeBytes = attachmentStorage.SizeBytes,
                    ContentHash = attachmentStorage.ContentHash,
                    StoragePath = attachmentStorage.StoragePath,
                    CreatedAt = now,
                    UpdatedAt = now
                });
            }
        }

        mailbox.UsedBytes += storageResult.SizeBytes;

        item.Status = "Delivered";
        item.UpdatedAt = DateTimeOffset.UtcNow;
    }

    private async Task ApplyInboundImipAsync(AppDbContext db, ICalendarService calendarService, IInboundImipMapper mapper, Mailbox mailbox, SmtpQueueItem item, CancellationToken ct)
    {
        if (!InboundImipAuthenticationGate.IsAuthenticated(item.RawMessage, _inboundAuthenticationOptions?.AuthservId, item.Recipient)) return;
        await using var stream = new MemoryStream(Encoding.UTF8.GetBytes(item.RawMessage ?? string.Empty));
        using var message = await MimeMessage.LoadAsync(stream, ct);
        var sender = item.Sender?.Trim().Trim('<', '>');
        if (string.IsNullOrWhiteSpace(sender) || !message.From.Mailboxes.Any(from => from.Address.Equals(sender, StringComparison.OrdinalIgnoreCase))) return;
        var organizer = await db.Users.AsNoTracking().FirstOrDefaultAsync(user => user.TenantId == item.TenantId && user.Email.ToLower() == mailbox.Address.ToLower(), ct);
        if (organizer is null) return;
        foreach (var part in message.BodyParts.OfType<MimePart>().Where(part => part.ContentType.IsMimeType("text", "calendar")))
        {
            if (part.Content is null) continue;
            await using var content = new MemoryStream();
            await part.Content.DecodeToAsync(content, ct);
            var parsed = mapper.Parse(Encoding.UTF8.GetString(content.ToArray()), part.ContentType.Parameters["method"]);
            if (parsed is null || parsed.Method is not ("REPLY" or "COUNTER") ||
                !string.Equals(parsed.Attendee, sender, StringComparison.OrdinalIgnoreCase)) continue;
            await calendarService.ApplyInboundImipAsync(item.TenantId, organizer.Id, organizer.Email, sender,
                parsed.Uid, parsed.Method, parsed.PartStat, parsed.Start, parsed.End, ct);
        }
    }

    internal static async Task RunImipFailOpenAsync(Func<Task> apply, ILogger logger, Guid queueItemId)
    {
        try { await apply(); }
        catch (Exception) { logger.LogWarning("Inbound iMIP update failed for queue item {QueueItemId}; continuing delivery", queueItemId); }
    }

    private static Dictionary<string, string> ParseHeaders(string rawHeaders)
    {
        var headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var line in rawHeaders.Split(new[] { "\r\n", "\n" }, StringSplitOptions.RemoveEmptyEntries))
        {
            var colon = line.IndexOf(':');
            if (colon > 0) headers[line[..colon].Trim()] = line[(colon + 1)..].Trim();
        }
        return headers;
    }

    private static string ReadAuthResult(string results, string protocol)
    {
        var match = Regex.Match(results, $@"(?:^|;\s*){protocol}=([a-z]+)", RegexOptions.IgnoreCase);
        return match.Success ? match.Groups[1].Value.ToLowerInvariant() : "none";
    }

    private static bool HasHeader(string rawMessage, string name) =>
        System.Text.RegularExpressions.Regex.IsMatch(rawMessage, $@"^(?:{System.Text.RegularExpressions.Regex.Escape(name)}):", System.Text.RegularExpressions.RegexOptions.IgnoreCase | System.Text.RegularExpressions.RegexOptions.Multiline);

    private static string AddDeliveryHeaders(string rawMessage, string originalRecipient, bool addDeliveredTo)
    {
        var boundary = rawMessage.IndexOf("\r\n\r\n", StringComparison.Ordinal);
        var separator = "\r\n\r\n";
        if (boundary < 0) { boundary = rawMessage.IndexOf("\n\n", StringComparison.Ordinal); separator = "\n\n"; }
        if (boundary < 0) { boundary = rawMessage.Length; separator = "\r\n\r\n"; }
        var headers = $"X-Original-To: {originalRecipient}\r\n" + (addDeliveredTo ? $"Delivered-To: {originalRecipient}\r\n" : "");
        return rawMessage[..boundary] + "\r\n" + headers + separator + (boundary == rawMessage.Length ? string.Empty : rawMessage[(boundary + separator.Length)..]);
    }

    private static string RewriteHeader(string rawMessage, string name, string? value)
    {
        var boundary = rawMessage.IndexOf("\r\n\r\n", StringComparison.Ordinal);
        var separator = "\r\n\r\n";
        if (boundary < 0) { boundary = rawMessage.IndexOf("\n\n", StringComparison.Ordinal); separator = "\n\n"; }
        if (boundary < 0) { boundary = rawMessage.Length; separator = "\r\n\r\n"; }
        var headerText = rawMessage[..boundary];
        var body = boundary == rawMessage.Length ? string.Empty : rawMessage[(boundary + separator.Length)..];
        var lines = headerText.Split(new[] { "\r\n", "\n" }, StringSplitOptions.RemoveEmptyEntries)
            .Where(line => !line.StartsWith(' ') && !line.StartsWith('\t')).ToList();
        lines.RemoveAll(line => line.StartsWith(name + ":", StringComparison.OrdinalIgnoreCase));
        if (value is not null) lines.Add($"{name}: {value}");
        return string.Join("\r\n", lines) + "\r\n\r\n" + body;
    }

    private static void AddRuleQuarantine(AppDbContext db, SmtpQueueItem item, string subject, double score, double threshold)
    {
        var now = DateTimeOffset.UtcNow;
        db.Quarantine.Add(new QuarantineItem
        {
            Id = Guid.NewGuid(),
            TenantId = item.TenantId,
            Sender = item.Sender,
            Recipient = item.Recipient,
            Subject = subject,
            RawMessage = item.RawMessage,
            SpamScore = score,
            Threshold = threshold,
            ReasonsJson = "[{\"RuleName\":\"mail_flow_rule\",\"Reason\":\"Quarantined by mail-flow policy\"}]",
            Status = "Quarantined",
            QuarantinedAt = now,
            IsDelivered = false,
            CreatedAt = now,
            UpdatedAt = now
        });
    }

}
