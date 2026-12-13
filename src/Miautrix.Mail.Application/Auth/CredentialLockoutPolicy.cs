using Miautrix.Mail.Domain;
using Miautrix.Mail.Identity;
using Miautrix.Mail.Persistence;
using Microsoft.EntityFrameworkCore;
using MailDomain = Miautrix.Mail.Domain.Domain;

namespace Miautrix.Mail.Application.Auth;

/// <summary>Shared persisted account-lockout policy used by web and protocol password authentication.</summary>
public sealed class CredentialLockoutPolicy(LockoutOptions defaults)
{
    public bool IsLocked(User user, DateTimeOffset now) => user.LockedUntil > now;

    public async Task<bool> RecordFailureAsync(AppDbContext db, User user, MailDomain? domain, DateTimeOffset now, CancellationToken ct = default)
    {
        var maxAttempts = MaxAttempts(domain);
        var duration = Duration(domain);
        await db.Users.Where(x => x.TenantId == user.TenantId && x.Id == user.Id)
            .ExecuteUpdateAsync(update => update
                .SetProperty(x => x.FailedLoginCount, x => (x.LockedUntil != null && x.LockedUntil <= now ? 0 : x.FailedLoginCount) + 1)
                .SetProperty(x => x.LockedUntil, x => (x.LockedUntil != null && x.LockedUntil <= now ? 0 : x.FailedLoginCount) + 1 >= maxAttempts
                    ? now.Add(duration)
                    : x.LockedUntil != null && x.LockedUntil <= now ? null : x.LockedUntil), ct);
        await db.Entry(user).ReloadAsync(ct);
        return IsLocked(user, now);
    }

    public async Task ResetAsync(AppDbContext db, User user, CancellationToken ct = default)
    {
        await db.Users.Where(x => x.TenantId == user.TenantId && x.Id == user.Id)
            .ExecuteUpdateAsync(update => update
                .SetProperty(x => x.FailedLoginCount, 0)
                .SetProperty(x => x.LockedUntil, (DateTimeOffset?)null), ct);
        user.FailedLoginCount = 0;
        user.LockedUntil = null;
    }

    private int MaxAttempts(MailDomain? domain) => Math.Max(1, domain?.LockoutMaxFailedAttempts ?? defaults.MaxFailedAttempts);
    private TimeSpan Duration(MailDomain? domain) => TimeSpan.FromMinutes(Math.Max(1, domain?.LockoutDurationMinutes ?? (int)defaults.LockoutDuration.TotalMinutes));
}
