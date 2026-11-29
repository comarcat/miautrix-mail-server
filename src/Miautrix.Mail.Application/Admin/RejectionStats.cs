using Miautrix.Mail.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Miautrix.Mail.Application.Admin;

public sealed class RejectionStats(AppDbContext db) : IRejectionStats
{
    public Task<long> CountAsync(Guid tenantId, DateTimeOffset from, DateTimeOffset to,
        CancellationToken cancellationToken = default) => db.MailRejectionEvents.LongCountAsync(
        row => row.TenantId == tenantId && row.OccurredAt >= from && row.OccurredAt < to,
        cancellationToken);
}
