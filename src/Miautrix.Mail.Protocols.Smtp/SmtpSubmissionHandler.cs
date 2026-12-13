using Miautrix.Mail.Domain;
using Miautrix.Mail.Queue;
using Miautrix.Mail.Application.Mail;
using Miautrix.Mail.Application.Mail.Mime;
using Miautrix.Mail.MailFlow;
using Microsoft.Extensions.Logging;
using System.Globalization;
using System.Text;

namespace Miautrix.Mail.Protocols.Smtp;

public interface ISmtpSubmissionHandler
{
    SmtpResponse HandleAuth(string username, string password, bool isTlsEncrypted, out Guid? tenantId, out Guid? userId);
    SmtpResponse HandleAuth(string username, string password, bool isTlsEncrypted, string remoteIp, out Guid? tenantId, out Guid? userId) => HandleAuth(username, password, isTlsEncrypted, out tenantId, out userId);
    Task<bool> IsEnvelopeSenderAllowedAsync(Guid tenantId, Guid userId, string sender, CancellationToken ct = default);

    Task<(SmtpResponse Response, SmtpQueueItem? QueueItem)> HandleSubmissionAsync(
        bool isAuthenticated,
        bool isTlsEncrypted,
        Guid? tenantId,
        Guid? userId,
        string sender,
        string recipient,
        string rawMessage,
        string? subject = null,
        CancellationToken cancellationToken = default);
}

public sealed class SmtpSubmissionHandler : ISmtpSubmissionHandler
{
    private readonly ISmtpAuthenticator _authenticator;
    private readonly ISmtpQueueManager _queueManager;
    private readonly ISenderAuthorizationService _senderAuthorization;
    private readonly IMailFlowEngine? _mailFlowEngine;
    private readonly ILogger<SmtpSubmissionHandler>? _logger;
    private readonly IMimeMessageParser? _mimeParser;

    public SmtpSubmissionHandler(
        ISmtpAuthenticator authenticator,
        ISmtpQueueManager queueManager,
        ISenderAuthorizationService senderAuthorization,
        IMailFlowEngine? mailFlowEngine = null,
        ILogger<SmtpSubmissionHandler>? logger = null,
        IMimeMessageParser? mimeParser = null)
    {
        _authenticator = authenticator;
        _queueManager = queueManager;
        _senderAuthorization = senderAuthorization;
        _mailFlowEngine = mailFlowEngine;
        _logger = logger;
        _mimeParser = mimeParser;
    }

    public SmtpResponse HandleAuth(string username, string password, bool isTlsEncrypted, out Guid? tenantId, out Guid? userId)
        => HandleAuth(username, password, isTlsEncrypted, "unknown", out tenantId, out userId);

    public SmtpResponse HandleAuth(string username, string password, bool isTlsEncrypted, string remoteIp, out Guid? tenantId, out Guid? userId)
    {
        tenantId = null;
        userId = null;

        // Security rule: No SMTP authentication without encryption.
        if (!isTlsEncrypted)
        {
            return SmtpResponse.EncryptionRequired;
        }

        if (_authenticator.Authenticate(username, password, isTlsEncrypted, remoteIp, out var resolvedTenantId, out var resolvedUserId))
        {
            tenantId = resolvedTenantId;
            userId = resolvedUserId;
            return SmtpResponse.Ok;
        }

        return SmtpResponse.AuthenticationRequired;
    }

    public Task<bool> IsEnvelopeSenderAllowedAsync(Guid tenantId, Guid userId, string sender, CancellationToken ct = default) =>
        _senderAuthorization.IsEnvelopeSenderAllowedAsync(tenantId, userId, sender, ct);

    public static string EnsureSubmissionHeaders(string rawMessage)
    {
        var separator = rawMessage.IndexOf("\r\n\r\n", StringComparison.Ordinal);
        var newline = "\r\n";
        if (separator < 0)
        {
            separator = rawMessage.IndexOf("\n\n", StringComparison.Ordinal);
            newline = "\n";
        }
        if (separator < 0) return rawMessage;

        var headers = rawMessage[..separator];
        var hasDate = headers.Split('\n').Any(line => line.TrimEnd('\r').StartsWith("Date:", StringComparison.OrdinalIgnoreCase));
        var hasMessageId = headers.Split('\n').Any(line => line.TrimEnd('\r').StartsWith("Message-ID:", StringComparison.OrdinalIgnoreCase));
        if (hasDate && hasMessageId) return rawMessage;

        var additions = new StringBuilder(newline);
        if (!hasDate)
            additions.Append("Date: ").Append(DateTimeOffset.UtcNow.ToString("ddd, dd MMM yyyy HH:mm:ss +0000", CultureInfo.InvariantCulture)).Append(newline);
        if (!hasMessageId)
            additions.Append("Message-ID: <").Append(Guid.NewGuid().ToString("N")).Append("@miautrix.local>").Append(newline);
        return rawMessage.Insert(separator, additions.ToString());
    }

    public async Task<(SmtpResponse Response, SmtpQueueItem? QueueItem)> HandleSubmissionAsync(
        bool isAuthenticated,
        bool isTlsEncrypted,
        Guid? tenantId,
        Guid? userId,
        string sender,
        string recipient,
        string rawMessage,
        string? subject = null,
        CancellationToken cancellationToken = default)
    {
        // WHEN an unauthenticated client attempts submission on 587 THE SYSTEM SHALL reject with 530 5.7.0.
        if (!isAuthenticated || tenantId == null)
        {
            return (SmtpResponse.AuthenticationRequired, null);
        }

        // Security rule: No submission without encryption
        if (!isTlsEncrypted)
        {
            return (SmtpResponse.EncryptionRequired, null);
        }

        if (userId is null)
            return (SmtpResponse.SenderRejected, null);

        rawMessage = EnsureSubmissionHeaders(rawMessage);
        var authorized = await _senderAuthorization.AuthorizeMessageAsync(tenantId.Value, userId.Value, sender, rawMessage, cancellationToken);
        if (!authorized.IsAuthorized)
            return (SmtpResponse.SenderRejected, null);

        string? ruleSubject = subject;
        var queuedRaw = authorized.RawMessage;
        var bccRecipients = new List<string>();
        RuleSimulationResultV1? ruleDecision = null;
        if (_mailFlowEngine is not null)
        {
            try
            {
                var parsedHeaders = ParseHeaders(authorized.RawMessage);
                var parsedMessage = _mimeParser?.Parse(authorized.RawMessage);
                var headerSubject = parsedMessage?.Subject ?? parsedHeaders.GetValueOrDefault("Subject") ?? subject ?? string.Empty;
                var decision = await _mailFlowEngine.EvaluateOutboundAsync(tenantId.Value,
                    new RuleSampleV1(authorized.EnvelopeSender, recipient, headerSubject, parsedHeaders, null,
                        Encoding.UTF8.GetByteCount(authorized.RawMessage), parsedMessage?.Attachments.Select(a => new RuleAttachmentSample(a.FileName ?? string.Empty, a.ContentType)).ToList() ?? [], 0, "none", "none", "none", string.Empty), cancellationToken);
                ruleDecision = decision;
                if (decision.Reject is { } reject)
                    return (new SmtpResponse(550, "5.7.1", reject.Message), null);
                foreach (var action in decision.Rules.Where(trace => trace.Matched).SelectMany(trace => trace.ActionDetails ?? []))
                {
                    if (action.Type == "add_header") queuedRaw = AddHeader(queuedRaw, action.Name!, action.Value!);
                    else if (action.Type == "prepend_subject") { queuedRaw = ChangeSubject(queuedRaw, action.Text!); ruleSubject = action.Text + (headerSubject); }
                    else if (action.Type == "bcc" && action.Address is not null && await _mailFlowEngine.IsLocalMailboxAsync(tenantId.Value, action.Address, cancellationToken)) bccRecipients.Add(action.Address);
                }
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested) { throw; }
            catch (Exception ex)
            {
                MailFlowEngine.RecordFailure();
                _logger?.LogError(ex, "Mail-flow evaluation failed for outbound submission; sending fail-open");
            }
        }

        var queueItem = await _queueManager.EnqueueAsync(
            tenantId.Value,
            authorized.EnvelopeSender,
            recipient,
            queuedRaw,
            QueueDirection.Outbound,
            ruleSubject,
            cancellationToken);

        if (ruleDecision is not null && _mailFlowEngine is not null)
        {
            try { await _mailFlowEngine.RecordFiresAsync(tenantId.Value, queueItem.Id, ruleDecision, cancellationToken); }
            catch (Exception ex) when (ex is not OperationCanceledException)
            { MailFlowEngine.RecordFailure(); _logger?.LogError(ex, "Could not record outbound rule trace for queued submission"); }
        }

        foreach (var bcc in bccRecipients.Distinct(StringComparer.OrdinalIgnoreCase))
            await _queueManager.EnqueueAsync(tenantId.Value, authorized.EnvelopeSender, bcc, queuedRaw,
                QueueDirection.Outbound, ruleSubject, cancellationToken);

        return (SmtpResponse.Queued, queueItem);
    }

    private static Dictionary<string, string> ParseHeaders(string rawMessage)
    {
        var end = rawMessage.IndexOf("\r\n\r\n", StringComparison.Ordinal);
        if (end < 0) end = rawMessage.IndexOf("\n\n", StringComparison.Ordinal);
        var block = end < 0 ? rawMessage : rawMessage[..end];
        return block.Split(new[] { "\r\n", "\n" }, StringSplitOptions.RemoveEmptyEntries)
            .Select(line => (line, colon: line.IndexOf(':'))).Where(pair => pair.colon > 0)
            .ToDictionary(pair => pair.line[..pair.colon].Trim(), pair => pair.line[(pair.colon + 1)..].Trim(), StringComparer.OrdinalIgnoreCase);
    }

    private static string AddHeader(string raw, string name, string value)
    {
        var at = raw.IndexOf("\r\n\r\n", StringComparison.Ordinal); var sep = "\r\n";
        if (at < 0) { at = raw.IndexOf("\n\n", StringComparison.Ordinal); sep = "\n"; }
        return at < 0 ? raw : raw.Insert(at, sep + name + ": " + value);
    }

    private static string ChangeSubject(string raw, string prefix)
    {
        var lines = raw.Split("\r\n", StringSplitOptions.None);
        var subject = Array.FindIndex(lines, line => line.StartsWith("Subject:", StringComparison.OrdinalIgnoreCase));
        if (subject < 0) return AddHeader(raw, "Subject", prefix.TrimEnd());
        lines[subject] = "Subject: " + prefix + lines[subject][8..].TrimStart();
        return string.Join("\r\n", lines);
    }
}
