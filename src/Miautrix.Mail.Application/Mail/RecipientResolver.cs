using Miautrix.Mail.Domain;
using Miautrix.Mail.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Miautrix.Mail.Application.Mail;

public sealed class RecipientResolver(AppDbContext db) : IRecipientResolver
{
    public async Task<RecipientResolution> ResolveAsync(Guid tenantId, string address, CancellationToken cancellationToken = default)
    {
        var normalized = address.Trim().ToLowerInvariant();
        var mailbox = await db.Mailboxes.AsNoTracking()
            .Where(m => m.TenantId == tenantId && m.IsActive && m.Address.ToLower() == normalized)
            .Select(m => new { m.Id, m.Address }).FirstOrDefaultAsync(cancellationToken);
        if (mailbox is not null) return new(RecipientResolutionKind.Mailbox, mailbox.Id, mailbox.Address, []);

        var alias = await db.Aliases.AsNoTracking()
            .Where(a => a.TenantId == tenantId && a.IsEnabled && a.Address.ToLower() == normalized && a.MailboxId != null)
            .Join(db.Mailboxes.AsNoTracking().Where(m => m.TenantId == tenantId && m.IsActive), a => a.MailboxId, m => (Guid?)m.Id,
                (a, m) => new { m.Id, m.Address }).FirstOrDefaultAsync(cancellationToken);
        if (alias is not null) return new(RecipientResolutionKind.Alias, alias.Id, alias.Address, []);

        var groupId = await db.Groups.AsNoTracking().Where(g => g.TenantId == tenantId && g.Address.ToLower() == normalized)
            .Select(g => (Guid?)g.Id).FirstOrDefaultAsync(cancellationToken);
        if (groupId is not null)
        {
            var members = await db.GroupMembers.AsNoTracking().Where(m => m.TenantId == tenantId && m.GroupId == groupId)
                .Select(m => m.MemberAddress).ToListAsync(cancellationToken);
            return new(RecipientResolutionKind.Group, null, null, members);
        }
        return new(RecipientResolutionKind.Unknown, null, null, []);
    }
}
