using Miautrix.Mail.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Miautrix.Mail.Application.Admin;

/// <summary>Counts rows of <c>mail_rejection_events</c> for Reports (contract C9 "rejected").</summary>
public sealed class RejectionStats(AppDbContext db) : IRejectionStats
{
    public Task<int> CountAsync(Guid tenantId, DateTimeOffset from, DateTimeOffset to, CancellationToken ct = default) =>
        db.MailRejectionEvents.CountAsync(row => row.TenantId == tenantId && row.OccurredAt >= from && row.OccurredAt < to, ct);

    public async Task<IReadOnlyDictionary<DateOnly, int>> CountByDayAsync(
        Guid tenantId, DateTimeOffset from, DateTimeOffset to, CancellationToken ct = default)
    {
        var times = await db.MailRejectionEvents.AsNoTracking()
            .Where(row => row.TenantId == tenantId && row.OccurredAt >= from && row.OccurredAt < to)
            .Select(row => row.OccurredAt)
            .ToListAsync(ct);
        return times
            .GroupBy(time => DateOnly.FromDateTime(time.UtcDateTime))
            .ToDictionary(group => group.Key, group => group.Count());
    }
}
