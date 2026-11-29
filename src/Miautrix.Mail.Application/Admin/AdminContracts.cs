using System;
using System.Collections.Generic;
using System.Text.Json.Serialization;
using Miautrix.Mail.Domain;
using Miautrix.Mail.MailFlow;

namespace Miautrix.Mail.Application.Admin;

public sealed record AliasDto(Guid Id, string Address, Guid? DomainId, Guid? MailboxId, string MailboxAddress, string MailboxKind, bool IsEnabled, DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt);
public sealed record CreateAliasRequest(string Address, Guid MailboxId, bool IsEnabled = true);
public sealed record UpdateAliasRequest(Guid MailboxId, bool IsEnabled);
public sealed record AliasValidationIssue(string Path, string Message);
public sealed class AliasValidationException(IReadOnlyList<AliasValidationIssue> errors) : Exception("Alias validation failed.")
{
    public IReadOnlyList<AliasValidationIssue> Errors { get; } = errors;
}
public sealed class AliasAddressTakenException : Exception { }

// Domain Contracts
public sealed record DomainDto(
    Guid Id,
    string Name,
    bool IsVerified,
    bool MfaEnforced,
    string? DkimSelector,
    string? DkimPublicKey,
    string? SpfRecord,
    string? DmarcRecord,
    bool IsPrimary,
    DateTimeOffset CreatedAt,
    string TransportMode,
    string? CloudflareZoneId,
    string? CloudflareWorkerUrl,
    string MtaStsMode = "none",
    int MtaStsMaxAge = 604800,
    string? TlsReportRua = null,
    string MtaStsId = "",
    string? MtaStsMx = null);

public sealed record CreateDomainRequest(
    string Name,
    bool IsPrimary = false,
    string TransportMode = DomainTransportModes.Local,
    string? CloudflareZoneId = null,
    string? CloudflareWorkerUrl = null);

public sealed record UpdateDomainRequest(
    string? Name = null,
    bool? IsPrimary = null,
    string? DkimSelector = null,
    string? SpfRecord = null,
    string? DmarcRecord = null,
    string? TransportMode = null,
    string? CloudflareZoneId = null,
    string? CloudflareWorkerUrl = null,
    string? MtaStsMode = null,
    int? MtaStsMaxAge = null,
    string? TlsReportRua = null,
    string? MtaStsMx = null);

/// <summary>
/// The DNS status fields are null when the domain does not use the local transport: a
/// Cloudflare-mode domain has no DKIM/SPF/DMARC verdict of its own. Empty string would render in
/// the admin UI as "checked and failed", which is a different statement.
/// </summary>
public sealed record VerifyDomainResult(
    bool IsVerified,
    string Message,
    string TransportMode,
    string? DkimStatus,
    string? SpfStatus,
    string? DmarcStatus,
    string? WorkerStatus);

// User Contracts
public sealed record AdminUserDto(
    Guid Id,
    string Email,
    string Name,
    bool IsActive,
    string Role,
    long MailboxQuotaBytes,
    long MailboxUsedBytes,
    DateTimeOffset CreatedAt,
    bool MustChangePassword,
    bool IsService,
    string MailboxKind,
    Guid? MailboxId = null);

public sealed record MailboxDelegateDto(
    Guid UserId,
    string Email,
    string Name,
    string AccessLevel,
    bool CanSendAs,
    bool CanSendOnBehalf);

public sealed record MailboxDelegateRequest(
    Guid UserId,
    string AccessLevel,
    bool CanSendAs = false,
    bool CanSendOnBehalf = false);

public sealed record SharedMailboxDto(
    Guid Id,
    string Email,
    string Name,
    long MailboxQuotaBytes,
    long MailboxUsedBytes,
    bool IsActive,
    DateTimeOffset CreatedAt,
    IReadOnlyList<MailboxDelegateDto> Delegates);

public sealed record CreateSharedMailboxRequest(
    string Email,
    string Name,
    long? QuotaBytes = 10737418240,
    IReadOnlyList<MailboxDelegateRequest>? Delegates = null);

public sealed record SharedFolderDto(Guid Id, Guid MailboxId, string Name, string Path,
    int MessageCount, string? Origin, Guid? ParentId);
public sealed record MoveSharedFolderRequest(Guid TargetMailboxId, bool DryRun);
public sealed record SharedFolderMoveResult(int FolderCount, int MessageCount, bool DryRun);

public sealed record CreateUserRequest(
    string Email,
    string Name,
    string? Password = null,
    string? Role = "member",
    long? QuotaBytes = 10737418240,
    bool MustChangePassword = false,
    bool IsService = false,
    string? MailboxKind = "user",
    IReadOnlyList<MailboxDelegateRequest>? Delegates = null);

public sealed record UpdateUserRequest(
    string? Name,
    bool? IsActive,
    string? Role,
    long? QuotaBytes,
    string? Email,
    bool? MustChangePassword,
    bool? IsService);

public sealed record ResetPasswordRequest(
    string? Password,
    bool MustChangePassword,
    bool GeneratePassword = false);

public sealed record ResetPasswordResult(
    string? GeneratedPassword);

// Orphan mailbox contracts
public sealed record OrphanMailboxDto(
    Guid Id,
    string Email,
    string Name,
    string Kind,
    long MailboxQuotaBytes,
    long MailboxUsedBytes,
    bool IsActive,
    DateTimeOffset CreatedAt,
    int MessageCount,
    int AttachmentCount);

public sealed record AssignMailboxRequest(
    string Address,
    string? Name = null,
    IReadOnlyList<MailboxDelegateRequest>? Delegates = null,
    long? QuotaBytes = null);

public sealed record DeleteMailboxRequest(
    string ConfirmAddress);

public sealed record DeleteMailboxResult(
    int MessagesDeleted,
    int AttachmentsDeleted,
    int BlobsDeleted);

public sealed record MailboxArchiveDto(
    string TempFilePath,
    string FileName);

// Quarantine Contracts
public sealed record QuarantineItemDto(
    Guid Id,
    string Sender,
    string Recipient,
    string? Subject,
    double SpamScore,
    double Threshold,
    string ReasonsJson,
    string Status,
    DateTimeOffset QuarantinedAt,
    DateTimeOffset? ReleasedAt);

public sealed record QuarantineFilter(
    string? Status = null,
    string? Search = null,
    int Limit = 50,
    string? Cursor = null,
    DateTimeOffset? From = null,
    DateTimeOffset? To = null);

// Audit Contracts
public sealed record AuditLogDto(
    Guid Id,
    string Action,
    Guid? ActorId,
    string? ActorEmail,
    string TargetType,
    Guid? TargetId,
    string? DetailsJson,
    string? IpAddress,
    DateTimeOffset CreatedAt);

public sealed record AuditFilter(
    string? Action = null,
    string? Search = null,
    int Limit = 50,
    string? Cursor = null);

// Mail-flow contracts are versioned in Miautrix.Mail.MailFlow.RuleSchemaV1.

// System & Telemetry Contracts
public sealed record TransportDashboardMetricDto(
    string TransportMode,
    int ActiveQueued,
    int Retrying,
    int DeadLetters,
    int OutboundDelivered24h,
    int OutboundDeliveredTotal,
    int SuccessfulAttempts24h,
    int FailedAttempts24h,
    int TotalAttempts24h,
    int RetryAttempts24h,
    double? DeliverySuccessRate24h,
    DateTimeOffset? LastDeliveryAttemptAt,
    int? LastDeliveryResponseCode,
    string? LastDeliveryError);

public sealed record DashboardSummaryDto(
    int ActiveQueued,
    int Retrying,
    int DeadLetters,
    int Delivered24h, // mailbox delivered (last 24h)
    int Quarantined24h,
    int SpamBlocked24h,
    string SystemHealth,
    long UptimeSeconds,
    int TenantCount,
    IReadOnlyList<TransportDashboardMetricDto> TransportBreakdown);

public sealed record SystemInfoDto(
    string? Version,
    long UptimeSeconds,
    string? Os,
    string? Runtime,
    int? CpuCores);

public sealed record ReportDayDto(string Day, int Inbound, int Outbound, int Delivered, int Bounced, int Rejected, int Spam);
public sealed record ReportTotalsDto(int Inbound, int Outbound, int Delivered, int Deferred, int Bounced, int Rejected, int Spam, int Quarantined);
public sealed record ReportSummaryDto(string Range, DateTimeOffset From, DateTimeOffset To, ReportTotalsDto Totals, IReadOnlyList<ReportDayDto> Series);
public sealed record IdentityStatusDto(
    int LocalAccounts,
    int MfaEnforcedDomains,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] int? UsersWithMfa,
    int AppPasswords,
    string ExternalProviders);

public interface IRejectionStats
{
    Task<int> CountAsync(Guid tenantId, DateTimeOffset from, DateTimeOffset to, CancellationToken ct = default);
    Task<IReadOnlyDictionary<DateOnly, int>> CountByDayAsync(Guid tenantId, DateTimeOffset from, DateTimeOffset to, CancellationToken ct = default);
}

public sealed class EmptyRejectionStats : IRejectionStats
{
    public Task<int> CountAsync(Guid tenantId, DateTimeOffset from, DateTimeOffset to, CancellationToken ct = default) => Task.FromResult(0);
    public Task<IReadOnlyDictionary<DateOnly, int>> CountByDayAsync(Guid tenantId, DateTimeOffset from, DateTimeOffset to, CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyDictionary<DateOnly, int>>(new Dictionary<DateOnly, int>());
}

public sealed record BackupJobDto(
    Guid Id,
    string Name,
    string Status,
    long SizeBytes,
    DateTimeOffset CreatedAt,
    DateTimeOffset? CompletedAt);

public sealed record SecuritySettingsDto(
    string PasswordHashingAlgorithm,
    int Argon2MemoryKb,
    int Argon2Iterations,
    int Argon2Parallelism,
    int SessionLifetimeMinutes,
    int RefreshLifetimeDays,
    int LockoutMaxFailedAttempts,
    int LockoutDurationMinutes,
    bool MfaEnforced);

public sealed record UpdateSecuritySettingsRequest(
    bool? MfaEnforced = null,
    int? SessionLifetimeMinutes = null,
    int? LockoutMaxFailedAttempts = null,
    int? LockoutDurationMinutes = null);

public sealed record AntiSpamSettingsDto(
    double RejectScore,
    double QuarantineScore,
    double HeaderScore,
    double GreylistScore,
    bool GreylistingEnabled,
    bool SpfDmarcEnforcementEnabled);

public sealed record UpdateAntiSpamSettingsRequest(
    double? RejectScore = null,
    double? QuarantineScore = null,
    double? HeaderScore = null,
    double? GreylistScore = null,
    bool? GreylistingEnabled = null,
    bool? SpfDmarcEnforcementEnabled = null);

public sealed record AntiMalwareSettingsDto(
    bool ScanningEnabled,
    bool BlockExecutables,
    bool BlockMacros,
    bool BlockEncryptedArchives,
    long MaxFileSizeBytes,
    int ArchiveRecursionLimit,
    int ScanTimeoutSeconds,
    string TimeoutAction,
    string DetectedAction);

public sealed record UpdateAntiMalwareSettingsRequest(
    bool? ScanningEnabled = null,
    bool? BlockExecutables = null,
    bool? BlockMacros = null,
    bool? BlockEncryptedArchives = null,
    long? MaxFileSizeBytes = null,
    int? ArchiveRecursionLimit = null,
    int? ScanTimeoutSeconds = null,
    string? TimeoutAction = null,
    string? DetectedAction = null);

public sealed record AntiMalwareStatusDto(
    bool ScannerConfigured,
    bool ScannerAvailable,
    string Engine,
    string? Version,
    string? SocketPath,
    int Clean24h,
    int Threats24h,
    int Errors24h,
    DateTimeOffset? LastScanAt,
    string? LastError);

public sealed record TenantDto(
    Guid Id,
    string Slug);
