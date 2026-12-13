using System.Security.Claims;
using System.Text;
using System.Text.Encodings.Web;
using Miautrix.Mail.Application.Auth;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;

namespace Miautrix.Mail.Web.Infrastructure;

public sealed class DavBasicAuthenticationHandler(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder, ICredentialValidator validator)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    public const string SchemeName = "DavBasic";
    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var value = Request.Headers.Authorization.ToString();
        if (!value.StartsWith("Basic ", StringComparison.OrdinalIgnoreCase)) return AuthenticateResult.NoResult();
        try
        {
            var decoded = Encoding.UTF8.GetString(Convert.FromBase64String(value[6..].Trim()));
            var separator = decoded.IndexOf(':');
            if (separator < 1) return AuthenticateResult.Fail("Invalid credentials");
            var login = decoded[..separator];
            var password = decoded[(separator + 1)..];
            var ip = Context.Connection.RemoteIpAddress?.ToString() ?? "unknown";
            var result = await validator.ValidateAsync(login, password, CredentialProtocol.Dav, ip, Context.RequestAborted);
            if (result.Principal is not { } principal) return AuthenticateResult.Fail("Invalid credentials");
            var claims = new[]
            {
                new Claim(ClaimTypes.NameIdentifier, principal.UserId.ToString("D")),
                new Claim(ClaimTypes.Name, principal.Login),
                new Claim("tenant_id", principal.TenantId.ToString("D")),
                new Claim("auth_protocol", "dav")
            };
            return AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(new ClaimsIdentity(claims, SchemeName)), SchemeName));
        }
        catch (FormatException) { return AuthenticateResult.Fail("Invalid credentials"); }
    }

    protected override Task HandleChallengeAsync(AuthenticationProperties properties)
    {
        Response.StatusCode = StatusCodes.Status401Unauthorized;
        Response.Headers.WWWAuthenticate = "Basic realm=\"Miautrix CalDAV\"";
        return Task.CompletedTask;
    }
}

public sealed class DavAuthenticationMiddleware(RequestDelegate next)
{
    public async Task InvokeAsync(HttpContext context)
    {
        var path = context.Request.Path;
        if (!(path.StartsWithSegments("/dav") || path.Equals("/.well-known/caldav", StringComparison.OrdinalIgnoreCase)))
        {
            await next(context);
            return;
        }
        if (!context.Request.IsHttps)
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            return;
        }
        var auth = await context.AuthenticateAsync(DavBasicAuthenticationHandler.SchemeName);
        if (!auth.Succeeded || auth.Principal is null)
        {
            await context.ChallengeAsync(DavBasicAuthenticationHandler.SchemeName);
            return;
        }
        context.User = auth.Principal;
        await next(context);
    }
}
