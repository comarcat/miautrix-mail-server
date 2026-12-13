using Miautrix.Mail.Domain;
using Miautrix.Mail.Identity;
using Miautrix.Mail.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Miautrix.Mail.Application.Auth;

public sealed class CredentialValidator(AppDbContext db, IPasswordHasher hasher, ISecurityEventSink events, CredentialLockoutPolicy lockoutPolicy, IDeviceTokenVerifier deviceTokens, ICredentialAttemptLimiter limiter) : ICredentialValidator
{
    public async Task<CredentialResult> ValidateAsync(string loginOrAddress, string passwordOrDeviceToken, CredentialProtocol protocol, string remoteIp, CancellationToken ct = default)
    {
        var login = loginOrAddress?.Trim().ToLowerInvariant() ?? string.Empty;
        var ip = string.IsNullOrWhiteSpace(remoteIp) ? "unknown" : remoteIp;
        User? user;
        if (string.IsNullOrEmpty(login))
        {
            user = null;
        }
        else if (login.Contains('@'))
        {
            // The same address can exist in separate tenants; preserve deterministic
            // tenant selection for exact-address protocol authentication.
            user = await db.Users.OrderBy(x => x.CreatedAt).ThenBy(x => x.Id)
                .FirstOrDefaultAsync(x => x.Email.ToLower() == login, ct);
        }
        else
        {
            var matchingUsers = await db.Users.Where(x => x.Email.ToLower().StartsWith(login + "@"))
                .OrderBy(x => x.CreatedAt).ThenBy(x => x.Id).Take(2).ToListAsync(ct);
            user = matchingUsers.Count == 1 ? matchingUsers[0] : null;
        }
        if (user is null)
        {
            var limited = limiter.IsLimited(ip, protocol, DateTimeOffset.UtcNow);
            if (!limited) limiter.RecordFailure(ip, protocol, DateTimeOffset.UtcNow);
            events.RecordEvent(Guid.Empty, null, SecurityEventCodes.AuthLoginFailed, limited ? "Credential authentication rate limited" : "Credential authentication failed", ip);
            return new(null, limited ? CredentialReason.Locked : CredentialReason.Invalid, SecurityEventCodes.AuthLoginFailed);
        }
        var now = DateTimeOffset.UtcNow;
        if (!user.IsActive || !await db.Memberships.AnyAsync(x => x.TenantId == user.TenantId && x.UserId == user.Id, ct))
            return Refuse(user, CredentialReason.Inactive, SecurityEventCodes.AuthAccountLocked, ip, "Credential authentication refused");
        if (lockoutPolicy.IsLocked(user, now))
            return Refuse(user, CredentialReason.Locked, SecurityEventCodes.AuthAccountLocked, ip, "Credential account locked");
        if (limiter.IsLimited(ip, protocol, now))
        {
            events.RecordEvent(user.TenantId, user.Id, SecurityEventCodes.AuthLoginFailed, "Credential authentication rate limited", ip);
            return new(null, CredentialReason.Locked, SecurityEventCodes.AuthLoginFailed);
        }

        var cred = await db.UserCredentials.FirstOrDefaultAsync(x => x.TenantId == user.TenantId && x.UserId == user.Id, ct);
        var passwordOkay = cred is not null && !string.IsNullOrEmpty(passwordOrDeviceToken) && hasher.VerifyPassword(passwordOrDeviceToken, cred.PasswordHash);
        var deviceOkay = !passwordOkay && !string.IsNullOrEmpty(passwordOrDeviceToken) && await deviceTokens.VerifyAsync(user.TenantId, user.Id, passwordOrDeviceToken, ct);
        if (!passwordOkay && !deviceOkay)
        {
            limiter.RecordFailure(ip, protocol, now);
            var loginDomain = DomainFromEmail(user.Email);
            var domain = await db.Domains.FirstOrDefaultAsync(x => x.TenantId == user.TenantId && x.Name.ToLower() == loginDomain, ct);
            var locked = await lockoutPolicy.RecordFailureAsync(db, user, domain, now, ct);
            var code = locked ? SecurityEventCodes.AuthAccountLocked : SecurityEventCodes.AuthLoginFailed;
            events.RecordEvent(user.TenantId, user.Id, code, "Credential authentication failed", ip);
            return new(null, locked ? CredentialReason.Locked : CredentialReason.Invalid, code);
        }

        await lockoutPolicy.ResetAsync(db, user, ct);
        limiter.RecordSuccess(ip, protocol);
        var loginDomainName = DomainFromEmail(user.Email);
        var mfaRequired = passwordOkay && (await db.Domains.AnyAsync(x => x.TenantId == user.TenantId && x.Name.ToLower() == loginDomainName && x.MfaEnforced, ct) || await db.UserMfa.AnyAsync(x => x.TenantId == user.TenantId && x.UserId == user.Id && x.EnabledAt != null, ct));
        var reason = mfaRequired ? CredentialReason.MfaPasswordAuditOnly : deviceOkay ? CredentialReason.AcceptedDeviceToken : CredentialReason.AcceptedPassword;
        var eventCode = mfaRequired ? SecurityEventCodes.AuthMfaBypassAudit : SecurityEventCodes.AuthLoginSuccess;
        events.RecordEvent(user.TenantId, user.Id, eventCode, mfaRequired ? "MFA enforced domain password authentication accepted for Phase 1 audit" : "Credential authentication succeeded", ip);
        return new(new(user.TenantId, user.Id, user.Email), reason, eventCode);
    }

    private CredentialResult Refuse(User user, CredentialReason reason, string code, string ip, string message)
    {
        events.RecordEvent(user.TenantId, user.Id, code, message, ip);
        return new(null, reason, code);
    }

    private static string DomainFromEmail(string email) => email[(email.LastIndexOf('@') + 1)..].ToLowerInvariant();
}

public interface ICredentialAttemptLimiter
{
    bool IsLimited(string ip, CredentialProtocol protocol, DateTimeOffset now);
    void RecordFailure(string ip, CredentialProtocol protocol, DateTimeOffset now);
    void RecordSuccess(string ip, CredentialProtocol protocol);
}

/// <summary>Process-local sliding window: at most 20 failed attempts per IP and protocol in five minutes.</summary>
public sealed class InMemoryCredentialAttemptLimiter : ICredentialAttemptLimiter
{
    private readonly object _gate = new();
    private readonly Dictionary<(string Ip, CredentialProtocol Protocol), Queue<DateTimeOffset>> _attempts = new();
    public bool IsLimited(string ip, CredentialProtocol protocol, DateTimeOffset now) { lock (_gate) { var q = Get(ip, protocol); Prune(q, now); return q.Count >= 20; } }
    public void RecordFailure(string ip, CredentialProtocol protocol, DateTimeOffset now) { lock (_gate) Get(ip, protocol).Enqueue(now); }
    public void RecordSuccess(string ip, CredentialProtocol protocol) { }
    private Queue<DateTimeOffset> Get(string ip, CredentialProtocol protocol) { var key = (ip, protocol); if (!_attempts.TryGetValue(key, out var q)) _attempts[key] = q = new(); return q; }
    private static void Prune(Queue<DateTimeOffset> q, DateTimeOffset now) { while (q.TryPeek(out var t) && now - t >= TimeSpan.FromMinutes(5)) q.Dequeue(); }
}
