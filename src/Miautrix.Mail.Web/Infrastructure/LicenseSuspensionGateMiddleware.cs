using Miautrix.Mail.Application.Licensing;

namespace Miautrix.Mail.Web.Infrastructure;

/// <summary>Restricts web requests while the installation license is revoked or expired.</summary>
public sealed class LicenseSuspensionGateMiddleware(RequestDelegate next)
{
    public async Task InvokeAsync(HttpContext context, ILicenseService licenseService)
    {
        var path = context.Request.Path;
        var allowed = path == "/health" || path == "/healthz" || path.StartsWithSegments("/api/v1/auth") ||
            path.StartsWithSegments("/api/v1/admin/licensing") || path == "/admin" || path.StartsWithSegments("/admin") ||
            path.StartsWithSegments("/assets");
        if (!allowed && await licenseService.IsSuspendedAsync(context.RequestAborted))
        {
            context.Response.StatusCode = StatusCodes.Status503ServiceUnavailable;
            context.Response.ContentType = "text/plain; charset=utf-8";
            await context.Response.WriteAsync("Service suspended — contact your administrator", context.RequestAborted);
            return;
        }

        await next(context);
    }
}
