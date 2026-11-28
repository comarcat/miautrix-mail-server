using Miautrix.Mail.Domain;
using Miautrix.Mail.Application.Mail;
using Miautrix.Mail.Application.Admin;
using Miautrix.Mail.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Miautrix.Mail.Licensing;

public interface ILicenseQuotaEnforcer : ILicenseQuotaService
{
    Task<bool> CanCreateMailboxAsync(Guid tenantId, CancellationToken cancellationToken = default);
    Task<Mailbox> CreateMailboxGuardedAsync(Guid tenantId, Guid domainId, string address, long quotaBytes, CancellationToken cancellationToken = default);
    Task DeliverMessageAsync(Message message, CancellationToken cancellationToken = default);
}

public class LicenseQuotaException : InvalidOperationException
{
    public LicenseQuotaException(string message) : base(message) { }
}

public class LicenseQuotaEnforcer : ILicenseQuotaEnforcer
{
    private readonly AppDbContext _db;
    private readonly LicensingOptions? _options;
    public const int DefaultMailboxAllowance = 5;

    public LicenseQuotaEnforcer(AppDbContext db, LicensingOptions? options = null)
    {
        _db = db;
        _options = options;
    }

    public async Task<int?> GetMailboxAllowanceAsync(Guid tenantId, CancellationToken cancellationToken = default)
    {
        var license = await _db.InstallationLicenses.AsNoTracking().FirstOrDefaultAsync(cancellationToken);
        if (license?.MaxUsers is > 0) return license.MaxUsers.Value;
        if (license is not null && license.Edition is "Professional" or "Enterprise" or "MSP") return null;
        return _options?.CommunityMaxUsers ?? DefaultMailboxAllowance;
    }

    public async Task EnsureCanCreateUserMailboxAsync(Guid tenantId, CancellationToken cancellationToken = default)
    {
        var allowance = await GetMailboxAllowanceAsync(tenantId, cancellationToken);
        if (allowance is null) return;
        var currentCount = await _db.Mailboxes.CountAsync(m => m.IsActive && m.Kind == "user", cancellationToken);
        if (currentCount >= allowance.Value)
            throw new LicenseQuotaException($"This installation has reached its limit of {allowance.Value} active user mailboxes. Deactivate a user mailbox or upgrade the license to create another.");
    }

    public async Task<bool> CanCreateMailboxAsync(Guid tenantId, CancellationToken cancellationToken = default)
    {
        var currentCount = await _db.Mailboxes.CountAsync(m => m.IsActive && m.Kind == "user", cancellationToken);
        var allowance = await GetMailboxAllowanceAsync(tenantId, cancellationToken);
        return allowance is null || currentCount < allowance.Value;
    }

    public async Task<Mailbox> CreateMailboxGuardedAsync(Guid tenantId, Guid domainId, string address, long quotaBytes, CancellationToken cancellationToken = default)
    {
        if (!await CanCreateMailboxAsync(tenantId, cancellationToken))
        {
            throw new LicenseQuotaException("This installation has reached its active user mailbox allowance.");
        }

        var mailbox = new Mailbox
        {
            TenantId = tenantId,
            DomainId = domainId,
            Address = address,
            QuotaBytes = quotaBytes,
            IsActive = true
        };

        _db.Mailboxes.Add(mailbox);
        await _db.SaveChangesAsync(cancellationToken);
        return mailbox;
    }

    public async Task DeliverMessageAsync(Message message, CancellationToken cancellationToken = default)
    {
        // Even if tenant is over mailbox allowance, message delivery for existing mailboxes MUST proceed!
        if (message.Uid == 0)
            message.Uid = await new MessageUidAllocator(_db).AllocateAsync(message.TenantId, message.FolderId, cancellationToken: cancellationToken);
        _db.Messages.Add(message);
        await _db.SaveChangesAsync(cancellationToken);
    }
}
