namespace Miautrix.Mail.Application.Admin;

public interface IRejectionStats
{
    Task<long> CountAsync(Guid tenantId, DateTimeOffset from, DateTimeOffset to,
        CancellationToken cancellationToken = default);
}
