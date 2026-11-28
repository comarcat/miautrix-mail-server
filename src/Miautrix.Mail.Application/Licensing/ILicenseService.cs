namespace Miautrix.Mail.Application.Licensing;

public sealed record LicenseEventDto(DateTimeOffset OccurredAt, string Kind, string? ResultCode, string Message);
public sealed record LicenseStatusDto(
    string Edition, string Status, string? MaskedKey, int? MaxUsers, int ActiveUserMailboxes,
    DateTimeOffset? SubscriptionExpiryUtc, DateTimeOffset? LastCheckinAt, DateTimeOffset? NextCheckinAt,
    string? LastResultCode, bool PendingReview, IReadOnlyList<LicenseEventDto> Events);

public interface ILicenseService
{
    Task<LicenseStatusDto> GetStatusAsync(CancellationToken cancellationToken = default);
    Task<LicenseStatusDto> ActivateAsync(string licenseKey, CancellationToken cancellationToken = default);
    Task<LicenseStatusDto> CheckinAsync(CancellationToken cancellationToken = default);
    Task<LicenseStatusDto> DeactivateAsync(CancellationToken cancellationToken = default);
    Task CheckinAtStartupAsync(CancellationToken cancellationToken = default);
    Task<bool> IsSuspendedAsync(CancellationToken cancellationToken = default);
    Task RecordAdminActionAsync(Guid tenantId, Guid userId, string action, CancellationToken cancellationToken = default);
}
