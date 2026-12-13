using Miautrix.Mail.Application.Auth;
using Miautrix.Mail.Web.Infrastructure;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Miautrix.Mail.Web.Controllers;

[ApiController]
[Authorize]
[Route("api/v1/auth/mfa")]
public sealed class MfaController(IMfaService mfa, IRequestContextAccessor context) : ControllerBase
{
    [HttpGet("status")]
    public async Task<IResult> Status(CancellationToken ct) => Results.Json(new { data = await mfa.GetStatusAsync(context.CurrentTenantId, context.CurrentUserId, ct) });

    [HttpPost("enrollment/start")]
    public async Task<IResult> Start(CancellationToken ct)
    {
        var result = await mfa.StartAsync(context.CurrentTenantId, context.CurrentUserId, null, ct);
        return result is null ? Results.BadRequest(new { code = "mfa_already_enabled" }) : Results.Json(new { data = result });
    }

    [HttpPost("enrollment/confirm")]
    public async Task<IResult> Confirm([FromBody] MfaCodeRequest request, CancellationToken ct)
    {
        var result = await mfa.ConfirmAsync(context.CurrentTenantId, context.CurrentUserId, request.Code, null, ct);
        return result is null ? Results.BadRequest(new { code = "invalid_code" }) : Results.Json(new { data = result });
    }

    [HttpPost("disable")]
    public async Task<IResult> Disable([FromBody] MfaDisableRequest request, CancellationToken ct) =>
        await mfa.DisableAsync(context.CurrentTenantId, context.CurrentUserId, request.Password, request.Code, ct)
            ? Results.NoContent() : Results.BadRequest(new { code = "mfa_disable_refused" });

    [HttpPost("recovery-codes/regenerate")]
    public async Task<IResult> RegenerateRecoveryCodes([FromBody] MfaCodeRequest request, CancellationToken ct)
    {
        var codes = await mfa.RegenerateRecoveryCodesAsync(context.CurrentTenantId, context.CurrentUserId, request.Code, ct);
        return codes is null ? Results.BadRequest(new { code = "invalid_code" }) : Results.Json(new { data = new { recoveryCodes = codes } });
    }
}

public sealed record MfaDisableRequest(string Password, string Code);
public sealed record MfaCodeRequest(string Code);
