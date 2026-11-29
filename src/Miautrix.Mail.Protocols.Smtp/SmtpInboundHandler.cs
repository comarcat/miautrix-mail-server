using Miautrix.Mail.Domain;
using Miautrix.Mail.Queue;
using Miautrix.Mail.Application.Transport;
using System.Net;
using Microsoft.Extensions.Logging;
using Miautrix.Mail.MailFlow;
using Miautrix.Mail.Application.Mail.Mime;
using Miautrix.Mail.Application.Mail;
using Miautrix.Mail.Persistence;
using Microsoft.Extensions.DependencyInjection;

namespace Miautrix.Mail.Protocols.Smtp;

public interface ISmtpInboundHandler
{
    SmtpResponse HandleRcptTo(string recipientAddress, out Guid tenantId);
    Task<(SmtpResponse Response, Guid TenantId)> HandleRcptToAsync(string recipientAddress,
        CancellationToken cancellationToken = default);
    Task<(SmtpResponse Response, Guid TenantId)> HandleRcptToWithContextAsync(
        string recipientAddress, string? sender, string? remoteIp,
        CancellationToken cancellationToken = default, string stage = "rcpt") =>
        HandleRcptToAsync(recipientAddress, cancellationToken);

    Task<(SmtpResponse Response, SmtpQueueItem? QueueItem)> HandleDataAsync(
        Guid tenantId,
        string sender,
        string recipient,
        string rawMessage,
        string? subject = null,
        CancellationToken cancellationToken = default,
        InboundMailPath path = InboundMailPath.Smtp25,
        IPAddress? clientIp = null,
        string? helo = null,
        string? cloudflareAuthenticationResults = null,
        InboundAuthenticationResult? precomputedAuthentication = null);
}

public sealed class SmtpInboundHandler : ISmtpInboundHandler
{
    private readonly ISmtpDomainValidator _domainValidator;
    private readonly ISmtpQueueManager _queueManager;
    private readonly IInboundAuthenticationService? _authentication;
    private readonly InboundAuthenticationOptions? _authenticationOptions;
    private readonly ILogger<SmtpInboundHandler>? _logger;
    private readonly IMailFlowEngine? _mailFlowEngine;
    private readonly IMimeMessageParser? _mimeParser;
    private readonly IRecipientResolver? _recipientResolver;
    private readonly IServiceScopeFactory? _scopeFactory;

    public SmtpInboundHandler(
        ISmtpDomainValidator domainValidator,
        ISmtpQueueManager queueManager,
        IInboundAuthenticationService? authentication = null,
        InboundAuthenticationOptions? authenticationOptions = null,
        ILogger<SmtpInboundHandler>? logger = null,
        IMailFlowEngine? mailFlowEngine = null,
        IMimeMessageParser? mimeParser = null,
        IRecipientResolver? recipientResolver = null,
        IServiceScopeFactory? scopeFactory = null)
    {
        _domainValidator = domainValidator;
        _queueManager = queueManager;
        _authentication = authentication;
        _authenticationOptions = authenticationOptions;
        _logger = logger;
        _mailFlowEngine = mailFlowEngine;
        _mimeParser = mimeParser;
        _recipientResolver = recipientResolver;
        _scopeFactory = scopeFactory;
    }

    public Task<(SmtpResponse Response, Guid TenantId)> HandleRcptToAsync(
        string recipientAddress, CancellationToken cancellationToken = default) =>
        HandleRcptToWithContextAsync(recipientAddress, null, null, cancellationToken);

    public async Task<(SmtpResponse Response, Guid TenantId)> HandleRcptToWithContextAsync(
        string recipientAddress, string? sender, string? remoteIp,
        CancellationToken cancellationToken = default, string stage = "rcpt")
    {
        if (!_domainValidator.IsDomainLocal(recipientAddress, out var tenantId))
        {
            // Open-relay protection: reject recipient outside tenant domains
            return (SmtpResponse.RelayAccessDenied, Guid.Empty);
        }
        if (_recipientResolver is null) return (SmtpResponse.Ok, tenantId);
        var resolved = await _recipientResolver.ResolveAsync(tenantId, recipientAddress, cancellationToken);
        if (resolved.Kind == RecipientResolutionKind.Unknown)
        {
            _ = RecordRejectionAsync(tenantId, stage, "unknown_recipient", 550,
                sender, recipientAddress, remoteIp);
            return (SmtpResponse.InvalidRecipient, tenantId);
        }
        return (SmtpResponse.Ok, tenantId);
    }

    // Kept for direct protocol callers; SMTP listener uses the async resolver above.
    public SmtpResponse HandleRcptTo(string recipientAddress, out Guid tenantId)
    {
        if (!_domainValidator.IsDomainLocal(recipientAddress, out tenantId)) return SmtpResponse.RelayAccessDenied;
        return SmtpResponse.Ok;
    }

    public async Task<(SmtpResponse Response, SmtpQueueItem? QueueItem)> HandleDataAsync(
        Guid tenantId,
        string sender,
        string recipient,
        string rawMessage,
        string? subject = null,
        CancellationToken cancellationToken = default,
        InboundMailPath path = InboundMailPath.Smtp25,
        IPAddress? clientIp = null,
        string? helo = null,
        string? cloudflareAuthenticationResults = null,
        InboundAuthenticationResult? precomputedAuthentication = null)
    {
        if (!_domainValidator.IsDomainLocal(recipient, out var resolvedTenantId) || resolvedTenantId != tenantId)
        {
            return (SmtpResponse.RelayAccessDenied, null);
        }

        if (_authentication is not null && _authenticationOptions?.Mode != AuthenticationMode.Off)
        {
            InboundAuthenticationResult auth;
            if (precomputedAuthentication is not null)
            {
                auth = precomputedAuthentication;
            }
            else
            {
                try
                {
                    auth = await _authentication.EvaluateAsync(new InboundAuthenticationInput(clientIp, helo, sender, rawMessage, path, cloudflareAuthenticationResults), cancellationToken);
                }
                catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested) { throw; }
                catch
                {
                    var authserv = _authenticationOptions?.AuthservId ?? "unknown";
                    auth = new(new("temperror", null), [new(null, null, "temperror", "verification service error")],
                        new("temperror", null, null, "none", []), $"{authserv}; spf=temperror; dkim=temperror; dmarc=temperror");
                }
            }

            _logger?.LogInformation("Inbound authentication path={Path} SPF={SpfResult} SPFDomain={SpfDomain} DKIM={DkimResults} DMARC={DmarcResult} FromDomain={FromDomain}",
                path, auth.Spf.Result, auth.Spf.Domain ?? "unknown",
                string.Join(",", auth.Dkim.Select(signature => $"{signature.Domain ?? "unknown"}:{signature.Result}")),
                auth.Dmarc.Result, auth.Dmarc.Domain ?? "unknown");

            var temporaryError = auth.Spf.Result == "temperror" || auth.Dmarc.Result == "temperror" || auth.Dkim.Any(item => item.Result == "temperror");
            if (_authenticationOptions?.Mode == AuthenticationMode.Enforce && !temporaryError &&
                auth.Dmarc.Result == "fail" && auth.Dmarc.Disposition == "reject")
            {
                _ = RecordRejectionAsync(tenantId, Stage(path), "antispam", 550,
                    sender, recipient, clientIp?.ToString());
                return (new SmtpResponse(550, "5.7.1", "Message rejected by DMARC policy"), null);
            }

            var separator = rawMessage.IndexOf("\r\n\r\n", StringComparison.Ordinal);
            var headerEnd = separator >= 0 ? separator : rawMessage.IndexOf("\n\n", StringComparison.Ordinal);
            var headerLength = separator >= 0 ? 4 : 2;
            var headerBlock = headerEnd >= 0 ? rawMessage[..headerEnd] : rawMessage;
            var lines = headerBlock.Split(new[] { "\r\n", "\n" }, StringSplitOptions.None);
            var retainedLines = new List<string>();
            var skipField = false;
            foreach (var line in lines)
            {
                if (line.StartsWith(" ", StringComparison.Ordinal) || line.StartsWith("\t", StringComparison.Ordinal))
                {
                    if (!skipField) retainedLines.Add(line);
                    continue;
                }
                skipField = false;
                if (line.StartsWith("Authentication-Results:", StringComparison.OrdinalIgnoreCase))
                {
                    var authserv = line[(line.IndexOf(':') + 1)..].Trim().Split(';', 2)[0].Trim();
                    skipField = authserv.Equals(_authenticationOptions?.AuthservId, StringComparison.OrdinalIgnoreCase);
                    if (skipField) continue;
                }
                retainedLines.Add(line);
            }
            var retained = string.Join("\r\n", retainedLines);
            rawMessage = "Authentication-Results: " + auth.AuthenticationResults + "\r\n" + retained + "\r\n\r\n" + (headerEnd >= 0 ? rawMessage[(headerEnd + headerLength)..] : string.Empty);
        }

        // Evaluate the same policy engine used by admin simulation, after authentication and
        // before persistence. Engine failures are deliberately fail-open.
        if (_mailFlowEngine is not null)
        {
            try
            {
                var headerEndIndex = rawMessage.IndexOf("\r\n\r\n", StringComparison.Ordinal);
                var separatorLength = 4;
                if (headerEndIndex < 0) { headerEndIndex = rawMessage.IndexOf("\n\n", StringComparison.Ordinal); separatorLength = 2; }
                var headerBlock = headerEndIndex >= 0 ? rawMessage[..headerEndIndex] : string.Empty;
                var headers = headerBlock.Split(new[] { "\r\n", "\n" }, StringSplitOptions.RemoveEmptyEntries)
                    .Select(line => (Line: line, Colon: line.IndexOf(':')))
                    .Where(pair => pair.Colon > 0)
                    .ToDictionary(pair => pair.Line[..pair.Colon].Trim(), pair => pair.Line[(pair.Colon + 1)..].Trim(), StringComparer.OrdinalIgnoreCase);
                var bodyStart = headerEndIndex >= 0 ? headerEndIndex + separatorLength : rawMessage.Length;
                var parsed = _mimeParser?.Parse(rawMessage);
                var body = parsed?.BodyText ?? rawMessage[bodyStart..];
                if (body.Length > 256 * 1024) body = body[..(256 * 1024)];
                static string AuthResult(string results, string protocol) => System.Text.RegularExpressions.Regex.Match(results, $@"(?:^|;\s*){protocol}=([a-z]+)", System.Text.RegularExpressions.RegexOptions.IgnoreCase).Groups[1].Value.ToLowerInvariant() is { Length: > 0 } value ? value : "none";
                var authResults = headers.GetValueOrDefault("Authentication-Results") ?? string.Empty;
                var result = await _mailFlowEngine.EvaluateAsync(tenantId, new RuleSampleV1(sender, recipient,
                    subject ?? headers.GetValueOrDefault("Subject") ?? string.Empty, headers, body,
                    System.Text.Encoding.UTF8.GetByteCount(rawMessage), parsed?.Attachments.Select(attachment => new RuleAttachmentSample(attachment.FileName ?? string.Empty, attachment.ContentType)).ToList() ?? [], 0,
                    AuthResult(authResults, "spf"), AuthResult(authResults, "dkim"), AuthResult(authResults, "dmarc"), clientIp?.ToString() ?? string.Empty), cancellationToken);
                if (result.Reject is { } reject)
                {
                    var rejectRule = result.Rules.FirstOrDefault(trace => trace.Matched);
                    var rejectionReason = rejectRule?.RuleName.StartsWith(
                        "Block sender domain:", StringComparison.OrdinalIgnoreCase) == true
                        ? "block_rule" : "rule";
                    _ = RecordRejectionAsync(tenantId, Stage(path), rejectionReason,
                        reject.SmtpCode, sender, recipient, clientIp?.ToString(),
                        rejectRule?.RuleName, rejectRule?.RuleId);
                    return (new SmtpResponse(reject.SmtpCode, reject.EnhancedCode, reject.Message), null);
                }
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested) { throw; }
            catch (Exception ex)
            {
                MailFlowEngine.RecordFailure();
                _logger?.LogError(ex, "Mail-flow evaluation failed for inbound message; delivering fail-open");
            }
        }

        var queueItem = await _queueManager.EnqueueAsync(
            tenantId,
            sender,
            recipient,
            rawMessage,
            QueueDirection.Inbound,
            subject,
            cancellationToken,
            sourceIp: clientIp?.ToString());

        return (SmtpResponse.Queued, queueItem);
    }

    private static string Stage(InboundMailPath path) =>
        path == InboundMailPath.CloudflareWebhook ? "webhook" : "data";

    private async Task RecordRejectionAsync(Guid tenantId, string stage, string reason, int code,
        string? sender, string? recipient, string? remoteIp, string? ruleName = null,
        Guid? ruleId = null)
    {
        if (_scopeFactory is null || tenantId == Guid.Empty) return;
        try
        {
            await using var scope = _scopeFactory.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.MailRejectionEvents.Add(new MailRejectionEvent
            {
                TenantId = tenantId,
                OccurredAt = DateTimeOffset.UtcNow,
                Stage = stage,
                Reason = reason,
                ReplyCode = code,
                RemoteIp = remoteIp,
                MailFrom = sender,
                RcptTo = recipient,
                RuleId = ruleId,
                RuleName = ruleName
            });
            await db.SaveChangesAsync();
        }
        catch (Exception ex)
        {
            _logger?.LogWarning(ex, "Could not record an inbound mail rejection event.");
        }
    }
}
