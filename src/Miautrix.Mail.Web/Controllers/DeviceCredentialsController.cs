using Miautrix.Mail.Application.Auth;
using Miautrix.Mail.Identity;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Web.Infrastructure;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Miautrix.Mail.Web.Controllers;

[ApiController]
[Authorize]
[Route("api/v1/webmail/devices")]
public sealed class DeviceCredentialsController(IDeviceCredentialService devices, AppDbContext db, IRequestContextAccessor context, IPasswordHasher passwords, ITotpService totp, IDataProtectionProvider protection, ISecurityEventSink events) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List(CancellationToken ct) => Ok(new { data = await devices.ListAsync(context.CurrentTenantId, context.CurrentUserId, ct) });

    [HttpGet("notice")]
    public async Task<IActionResult> Notice(CancellationToken ct)
    {
        var tenantId = context.CurrentTenantId; var userId = context.CurrentUserId;
        var email = await db.Users.Where(x => x.TenantId == tenantId && x.Id == userId).Select(x => x.Email).FirstOrDefaultAsync(ct);
        if (email is null) return NotFound();
        var domain = email[(email.LastIndexOf('@') + 1)..];
        var mfa = await db.UserMfa.AnyAsync(x => x.TenantId == tenantId && x.UserId == userId && x.EnabledAt != null, ct);
        var enforced = await db.Domains.AnyAsync(x => x.TenantId == tenantId && x.Name.ToLower() == domain.ToLower() && x.MfaEnforced, ct);
        var recentBypass = events.GetEvents().Any(x => x.TenantId == tenantId && x.UserId == userId && x.EventCode == SecurityEventCodes.AuthMfaBypassAudit && x.Timestamp >= DateTimeOffset.UtcNow.AddDays(-30));
        return Ok(new { data = new { show = (mfa || enforced) && recentBypass } });
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateDeviceRequest request, CancellationToken ct)
    {
        var tenantId = context.CurrentTenantId; var userId = context.CurrentUserId;
        var credential = await db.UserCredentials.FirstOrDefaultAsync(x => x.TenantId == tenantId && x.UserId == userId, ct);
        if (credential is null || !passwords.VerifyPassword(request.Password ?? "", credential.PasswordHash))
        {
            events.RecordEvent(tenantId, userId, SecurityEventCodes.AuthLoginFailed, "Device re-authentication failed.");
            return Unauthorized();
        }
        var user = await db.Users.FirstOrDefaultAsync(x => x.TenantId == tenantId && x.Id == userId, ct);
        if (user is null) return NotFound();
        var domain = user.Email[(user.Email.LastIndexOf('@') + 1)..];
        var mfa = await db.UserMfa.FirstOrDefaultAsync(x => x.TenantId == tenantId && x.UserId == userId && x.EnabledAt != null, ct);
        var enforced = await db.Domains.AnyAsync(x => x.TenantId == tenantId && x.Name.ToLower() == domain.ToLower() && x.MfaEnforced, ct);
        if (mfa is not null || enforced)
        {
            if (mfa is null || string.IsNullOrWhiteSpace(request.MfaCode) || !totp.TryVerifyCode(protection.CreateProtector("Miautrix.Mail.UserTotpSecret.v1").Unprotect(mfa.TotpSecretEncrypted), request.MfaCode, out var step))
            {
                events.RecordEvent(tenantId, userId, SecurityEventCodes.AuthMfaFailed, "Device MFA re-authentication failed.");
                return Unauthorized(new { code = "mfa_confirmation_required" });
            }
            var consumed = await db.UserMfa.Where(x => x.TenantId == tenantId && x.UserId == userId && x.EnabledAt != null && x.LastUsedStep < step)
                .ExecuteUpdateAsync(update => update.SetProperty(x => x.LastUsedStep, step), ct);
            if (consumed == 0)
            {
                events.RecordEvent(tenantId, userId, SecurityEventCodes.AuthMfaFailed, "Device MFA re-authentication failed.");
                return Unauthorized(new { code = "mfa_confirmation_required" });
            }
        }
        var created = await devices.CreateAsync(tenantId, userId, request.Name ?? "Device", ct);
        return Ok(new { data = new { id = created.Id, token = created.PlaintextToken } });
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Revoke(Guid id, CancellationToken ct) =>
        await devices.RevokeAsync(context.CurrentTenantId, context.CurrentUserId, id, ct) ? NoContent() : NotFound();
}

public sealed record CreateDeviceRequest(string? Name, string? Password, string? MfaCode);

