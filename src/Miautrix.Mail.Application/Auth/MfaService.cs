using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Identity;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Security;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;

namespace Miautrix.Mail.Application.Auth;

public sealed record MfaEnrollmentStart(string Secret, string OtpauthUri);
public sealed record MfaEnrollmentConfirm(IReadOnlyList<string> RecoveryCodes);
public sealed record MfaStatus(bool Enabled, DateTimeOffset? EnabledAt, int RecoveryCodesRemaining);
public sealed record MfaUserStatus(Guid UserId, string Email, bool Enabled, DateTimeOffset? EnabledAt);

public interface IMfaService
{
    Task<(Guid TenantId, Guid UserId)?> GetEnrollmentPrincipalAsync(string token);
    Task<MfaEnrollmentStart?> StartAsync(Guid tenantId, Guid userId, string? enrollmentToken, CancellationToken ct = default);
    Task<MfaEnrollmentConfirm?> ConfirmAsync(Guid tenantId, Guid userId, string code, string? enrollmentToken, CancellationToken ct = default);
    Task<bool> DisableAsync(Guid tenantId, Guid userId, string password, string code, CancellationToken ct = default);
    Task<IReadOnlyList<string>?> RegenerateRecoveryCodesAsync(Guid tenantId, Guid userId, string code, CancellationToken ct = default);
    Task<MfaStatus> GetStatusAsync(Guid tenantId, Guid userId, CancellationToken ct = default);
    Task<bool> ResetUserAsync(Guid tenantId, Guid actorId, Guid targetUserId, CancellationToken ct = default);
    Task<IReadOnlyList<MfaUserStatus>> ListTenantStatusAsync(Guid tenantId, Guid actorId, CancellationToken ct = default);
}

public sealed class MfaService(
    AppDbContext db,
    ITenantAuthorizationHelper authorization,
    ITotpService totp,
    IPasswordHasher passwordHasher,
    IDataProtectionProvider protection,
    ISecurityEventSink events) : IMfaService
{
    private readonly IDataProtector _secretProtector = protection.CreateProtector("Miautrix.Mail.UserTotpSecret.v1");
    private readonly IDataProtector _enrollmentProtector = protection.CreateProtector("Miautrix.Mail.MfaEnrollment.v1");

    public Task<(Guid TenantId, Guid UserId)?> GetEnrollmentPrincipalAsync(string token)
    {
        try
        {
            var parts = _enrollmentProtector.Unprotect(token).Split('|');
            if (parts.Length == 3 && Guid.TryParse(parts[0], out var tenant) && Guid.TryParse(parts[1], out var user) && long.TryParse(parts[2], out var exp) && DateTimeOffset.UtcNow.ToUnixTimeSeconds() < exp)
                return Task.FromResult<(Guid, Guid)?>((tenant, user));
        }
        catch (CryptographicException) { }
        return Task.FromResult<(Guid, Guid)?>(null);
    }

    public async Task<MfaEnrollmentStart?> StartAsync(Guid tenantId, Guid userId, string? enrollmentToken, CancellationToken ct = default)
    {
        if (enrollmentToken is not null && !IsEnrollmentToken(enrollmentToken, tenantId, userId)) return null;
        authorization.AssertActiveTenantMembership(tenantId, userId);

        var user = await db.Users.FirstOrDefaultAsync(x => x.TenantId == tenantId && x.Id == userId, ct);
        if (user is null) return null;
        var secret = totp.GenerateSecret();
        var mfa = await db.UserMfa.FirstOrDefaultAsync(x => x.TenantId == tenantId && x.UserId == userId, ct);
        if (mfa?.EnabledAt is not null) return null;
        if (mfa is null)
        {
            mfa = new UserMfa { TenantId = tenantId, UserId = userId };
            db.UserMfa.Add(mfa);
        }
        mfa.TotpSecretEncrypted = _secretProtector.Protect(secret);
        mfa.EnabledAt = null;
        mfa.LastUsedStep = -1;
        await db.SaveChangesAsync(ct);
        return new(secret, totp.GenerateQrCodeUri(secret, user.Email));
    }

    public async Task<MfaEnrollmentConfirm?> ConfirmAsync(Guid tenantId, Guid userId, string code, string? enrollmentToken, CancellationToken ct = default)
    {
        if (enrollmentToken is not null && !IsEnrollmentToken(enrollmentToken, tenantId, userId)) return null;
        authorization.AssertActiveTenantMembership(tenantId, userId);
        var mfa = await db.UserMfa.FirstOrDefaultAsync(x => x.TenantId == tenantId && x.UserId == userId, ct);
        if (mfa is null || mfa.EnabledAt is not null) return null;
        var secret = _secretProtector.Unprotect(mfa.TotpSecretEncrypted);
        if (!totp.TryVerifyCode(secret, code, out _)) return null;
        mfa.EnabledAt = DateTimeOffset.UtcNow;
        // Enrollment verification proves the new secret; it does not consume the first login step.
        mfa.LastUsedStep = -1;
        var codes = await ReplaceRecoveryCodesAsync(tenantId, userId, ct);
        await db.SaveChangesAsync(ct);
        events.RecordEvent(tenantId, userId, SecurityEventCodes.AuthMfaSuccess, "MFA enrollment completed.");
        return new(codes);
    }

    public async Task<bool> DisableAsync(Guid tenantId, Guid userId, string password, string code, CancellationToken ct = default)
    {
        authorization.AssertActiveTenantMembership(tenantId, userId);
        var user = await db.Users.FirstOrDefaultAsync(x => x.TenantId == tenantId && x.Id == userId, ct);
        var credential = await db.UserCredentials.FirstOrDefaultAsync(x => x.TenantId == tenantId && x.UserId == userId, ct);
        var mfa = await db.UserMfa.FirstOrDefaultAsync(x => x.TenantId == tenantId && x.UserId == userId && x.EnabledAt != null, ct);
        if (user is null || credential is null || mfa is null || !passwordHasher.VerifyPassword(password, credential.PasswordHash)) return false;
        var domain = user.Email[(user.Email.LastIndexOf('@') + 1)..];
        if (await db.Domains.AnyAsync(x => x.TenantId == tenantId && x.Name.ToLower() == domain.ToLower() && x.MfaEnforced, ct)) return false;
        var secret = _secretProtector.Unprotect(mfa.TotpSecretEncrypted);
        if (!totp.TryVerifyCode(secret, code, out var step) || step <= mfa.LastUsedStep) return false;
        db.UserMfa.Remove(mfa);
        await db.UserMfaRecoveryCodes.Where(x => x.TenantId == tenantId && x.UserId == userId).ExecuteDeleteAsync(ct);
        await db.SaveChangesAsync(ct);
        return true;
    }

    public async Task<IReadOnlyList<string>?> RegenerateRecoveryCodesAsync(Guid tenantId, Guid userId, string code, CancellationToken ct = default)
    {
        authorization.AssertActiveTenantMembership(tenantId, userId);
        var mfa = await db.UserMfa.FirstOrDefaultAsync(x => x.TenantId == tenantId && x.UserId == userId && x.EnabledAt != null, ct);
        if (mfa is null) return null;
        var secret = _secretProtector.Unprotect(mfa.TotpSecretEncrypted);
        if (!totp.TryVerifyCode(secret, code, out var step) || step <= mfa.LastUsedStep) return null;
        var consumed = await db.UserMfa.Where(x => x.TenantId == tenantId && x.UserId == userId && x.EnabledAt != null && x.LastUsedStep < step)
            .ExecuteUpdateAsync(update => update.SetProperty(x => x.LastUsedStep, step), ct);
        if (consumed == 0) return null;
        db.Entry(mfa).State = EntityState.Unchanged;
        var result = await ReplaceRecoveryCodesAsync(tenantId, userId, ct);
        await db.SaveChangesAsync(ct);
        return result;
    }

    public async Task<MfaStatus> GetStatusAsync(Guid tenantId, Guid userId, CancellationToken ct = default)
    {
        authorization.AssertActiveTenantMembership(tenantId, userId);
        var mfa = await db.UserMfa.FirstOrDefaultAsync(x => x.TenantId == tenantId && x.UserId == userId, ct);
        var remaining = await db.UserMfaRecoveryCodes.CountAsync(x => x.TenantId == tenantId && x.UserId == userId && x.UsedAt == null, ct);
        return new(mfa?.EnabledAt is not null, mfa?.EnabledAt, remaining);
    }

    public async Task<bool> ResetUserAsync(Guid tenantId, Guid actorId, Guid targetUserId, CancellationToken ct = default)
    {
        var candidate = await db.Users.IgnoreQueryFilters().FirstOrDefaultAsync(x => x.Id == targetUserId, ct);
        User target;
        try
        {
            target = authorization.AuthorizeAccess(tenantId, actorId, candidate, "user.mfa.reset");
        }
        catch (ResourceNotFoundException)
        {
            events.RecordEvent(tenantId, actorId, SecurityEventCodes.AuthPrivilegeEscalation, "MFA reset target was not found in the actor tenant.");
            return false;
        }
        await db.UserMfa.Where(x => x.TenantId == tenantId && x.UserId == targetUserId).ExecuteDeleteAsync(ct);
        await db.UserMfaRecoveryCodes.Where(x => x.TenantId == tenantId && x.UserId == targetUserId).ExecuteDeleteAsync(ct);
        db.AuditLogs.Add(new AuditLog { TenantId = tenantId, ActorId = actorId, Action = "user.mfa.reset", TargetType = "user", TargetId = targetUserId, DetailsJson = JsonSerializer.Serialize(new { target.Email }) });
        await db.SaveChangesAsync(ct);
        events.RecordEvent(tenantId, actorId, SecurityEventCodes.AuthMfaSuccess, "Administrator reset a user's MFA.");
        return true;
    }

    public async Task<IReadOnlyList<MfaUserStatus>> ListTenantStatusAsync(Guid tenantId, Guid actorId, CancellationToken ct = default)
    {
        authorization.AssertPermission(tenantId, actorId, "user.view");
        return await db.Users.Where(x => x.TenantId == tenantId)
            .GroupJoin(db.UserMfa.Where(m => m.TenantId == tenantId && m.EnabledAt != null), u => u.Id, m => m.UserId, (u, mfa) => new { u.Id, u.Email, Mfa = mfa.FirstOrDefault() })
            .Select(x => new MfaUserStatus(x.Id, x.Email, x.Mfa != null, x.Mfa == null ? null : x.Mfa.EnabledAt))
            .ToListAsync(ct);
    }

    private async Task<List<string>> ReplaceRecoveryCodesAsync(Guid tenantId, Guid userId, CancellationToken ct)
    {
        await db.UserMfaRecoveryCodes.Where(x => x.TenantId == tenantId && x.UserId == userId).ExecuteDeleteAsync(ct);
        var codes = Enumerable.Range(0, 10).Select(_ => Convert.ToHexString(RandomNumberGenerator.GetBytes(8))).ToList();
        foreach (var code in codes)
            db.UserMfaRecoveryCodes.Add(new UserMfaRecoveryCode { TenantId = tenantId, UserId = userId, CodeHash = passwordHasher.HashPassword(code) });
        return codes;
    }

    private bool IsEnrollmentToken(string token, Guid tenantId, Guid userId)
    {
        try
        {
            var parts = _enrollmentProtector.Unprotect(token).Split('|');
            return parts.Length == 3 && Guid.TryParse(parts[0], out var t) && t == tenantId && Guid.TryParse(parts[1], out var u) && u == userId && long.TryParse(parts[2], out var exp) && DateTimeOffset.UtcNow.ToUnixTimeSeconds() < exp;
        }
        catch (CryptographicException) { return false; }
    }
}
