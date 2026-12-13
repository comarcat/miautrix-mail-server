using Miautrix.Mail.Web.Contracts;

namespace Miautrix.Mail.Web.Infrastructure;

/// <summary>
/// Enforces <c>Idempotency-Key</c> on mutating verbs. A missing key on a mutating
/// request is a 400. A repeated key replays the previously captured response rather
/// than re-running the mutation, so a retried POST/DELETE cannot double-fire.
/// </summary>
public sealed class IdempotencyMiddleware
{
    private static readonly HashSet<string> MutatingMethods = new(StringComparer.OrdinalIgnoreCase)
    {
        "POST", "PUT", "PATCH", "DELETE",
    };

    private readonly RequestDelegate _next;
    private readonly IIdempotencyStore _store;

    public IdempotencyMiddleware(RequestDelegate next, IIdempotencyStore store)
    {
        _next = next;
        _store = store;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        if (!MutatingMethods.Contains(context.Request.Method))
        {
            await _next(context);
            return;
        }

        // Exempt authentication endpoints from idempotency requirements
        var path = context.Request.Path.Value ?? string.Empty;
        // CalDAV uses HTTP's native If-Match / If-None-Match preconditions for safe retries;
        // third-party DAV clients do not send this application's API idempotency header.
        if (path.StartsWith("/dav", StringComparison.OrdinalIgnoreCase))
        {
            await _next(context);
            return;
        }
        if (path.StartsWith("/api/v1/auth", StringComparison.OrdinalIgnoreCase) ||
            path.StartsWith("/auth", StringComparison.OrdinalIgnoreCase))
        {
            await _next(context);
            return;
        }

        // The Cloudflare inbound webhook is machine-to-machine: the Worker posts raw MIME and has
        // no notion of this header, so requiring it would reject every relayed message with
        // "idempotency_key_required". Retry deduplication for this path belongs on the message
        // itself (Message-Id), which is the mail layer's identity to define, not a header we ask
        // the transport to invent.
        if (path.StartsWith("/api/v1/inbound", StringComparison.OrdinalIgnoreCase))
        {
            await _next(context);
            return;
        }

        // Public calendar RSVP forms are reached from invitation emails and cannot be expected to
        // provide a custom header. These mutations are idempotent by state instead: repeating the
        // same response writes the same attendee status.
        if (path.StartsWith("/api/v1/public", StringComparison.OrdinalIgnoreCase))
        {
            await _next(context);
            return;
        }

        // Outlook Autodiscover uses POST for a read-only client configuration lookup.
        if (path.Equals("/autodiscover/autodiscover.xml", StringComparison.OrdinalIgnoreCase))
        {
            await _next(context);
            return;
        }

        var idempotencyKey = context.Request.Headers["Idempotency-Key"].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(idempotencyKey))
        {
            context.Response.StatusCode = StatusCodes.Status400BadRequest;
            await ApiResults.Error(
                context,
                StatusCodes.Status400BadRequest,
                "idempotency_key_required",
                "An Idempotency-Key header is required on mutating requests.").ExecuteAsync(context);
            return;
        }

        var tenantKey = context.Request.Headers["X-Tenant-Id"].FirstOrDefault() ?? "unknown";

        if (_store.TryGet(tenantKey, idempotencyKey, out var cached) && cached is not null)
        {
            context.Response.StatusCode = cached.StatusCode;
            context.Response.ContentType = cached.ContentType;
            await context.Response.Body.WriteAsync(cached.Body);
            return;
        }

        // Buffer the downstream response so it can be captured for replay.
        var originalBody = context.Response.Body;
        using var buffer = new MemoryStream();
        context.Response.Body = buffer;

        try
        {
            await _next(context);

            buffer.Position = 0;
            var body = buffer.ToArray();
            _store.Store(tenantKey, idempotencyKey, new CapturedResponse(
                context.Response.StatusCode,
                context.Response.ContentType ?? "application/json",
                body));

            buffer.Position = 0;
            await buffer.CopyToAsync(originalBody);
        }
        finally
        {
            context.Response.Body = originalBody;
        }
    }
}
