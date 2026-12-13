namespace Miautrix.Mail.Domain;

public abstract class EntityBase
{
    public Guid Id { get; set; } = Guid.NewGuid();

    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public abstract class TenantScopedEntityBase : EntityBase
{
    public Guid TenantId { get; set; }

    public Tenant Tenant { get; set; } = null!;
}

public class Tenant : EntityBase
{
    public string Slug { get; set; } = string.Empty;
}

// Tenancy/identity
public class Domain : TenantScopedEntityBase
{
    public string Name { get; set; } = string.Empty;
    public bool IsVerified { get; set; }
    public bool MfaEnforced { get; set; }
    public int? SessionLifetimeMinutes { get; set; }
    public int? LockoutMaxFailedAttempts { get; set; }
    public int? LockoutDurationMinutes { get; set; }
    public double SpamRejectScore { get; set; } = 14.0;
    public double SpamQuarantineScore { get; set; } = 10.0;
    public double SpamHeaderScore { get; set; } = 6.0;
    public double SpamGreylistScore { get; set; } = 4.0;
    public bool SpamGreylistingEnabled { get; set; } = true;
    public bool SpamSpfDmarcEnforcementEnabled { get; set; } = true;
    public bool MalwareScanningEnabled { get; set; } = true;
    public bool MalwareBlockExecutables { get; set; } = true;
    public bool MalwareBlockMacros { get; set; } = true;
    public bool MalwareBlockEncryptedArchives { get; set; } = true;
    public long MalwareMaxFileSizeBytes { get; set; } = 52_428_800;
    public int MalwareArchiveRecursionLimit { get; set; } = 8;
    public int MalwareScanTimeoutSeconds { get; set; } = 15;
    public string MalwareTimeoutAction { get; set; } = "quarantine";
    public string MalwareDetectedAction { get; set; } = "quarantine";
    public string? DkimSelector { get; set; }
    public string? DkimPublicKey { get; set; }
    public string? SpfRecord { get; set; }
    public string? DmarcRecord { get; set; }
    public bool IsPrimary { get; set; }
    public string MtaStsMode { get; set; } = "none";
    public int MtaStsMaxAge { get; set; } = 604800;
    public string? TlsReportRua { get; set; }
    public string? MtaStsMx { get; set; }

    /// <summary>
    /// How this domain's SMTP traffic is relayed. <c>local</c> means the domain publishes its own
    /// MX and TXT records and we bind the mail ports; <c>cloudflare</c> means Cloudflare relays
    /// inbound and outbound SMTP through a Worker; <c>direct</c> means outbound delivery connects
    /// to the recipient's MX servers. The setting is selected by the sending domain.
    /// Cloudflare has no IMAP/POP3 product, so mailbox access stays local in both modes.
    /// </summary>
    public string TransportMode { get; set; } = DomainTransportModes.Local;

    /// <summary>Cloudflare zone the domain belongs to. Not a secret — shown in the admin UI.</summary>
    public string? CloudflareZoneId { get; set; }

    /// <summary>Base URL of the deployed Cloudflare Worker that relays this domain's mail.</summary>
    public string? CloudflareWorkerUrl { get; set; }
}

/// <summary>
/// The values <see cref="Domain.TransportMode"/> may hold. Kept as constants rather than an enum
/// so the column stays a plain string and adding a mode needs no destructive type migration.
/// </summary>
public static class DomainTransportModes
{
    /// <summary>MX points at us; we bind 25/465/587/993 and verification checks our own DNS records.</summary>
    public const string Local = "local";

    /// <summary>Cloudflare relays SMTP via a Worker; verification checks the Worker instead of DNS.</summary>
    public const string Cloudflare = "cloudflare";

    /// <summary>Deliver directly to recipient MX hosts.</summary>
    public const string Direct = "direct";

    public static bool IsKnown(string? mode) =>
        mode is Local or Cloudflare or Direct;
}
public class User : TenantScopedEntityBase
{
    public string Email { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
    public bool IsService { get; set; }
    public int FailedLoginCount { get; set; }
    public DateTimeOffset? LockedUntil { get; set; }
}

public class UserMfa
{
    public Guid TenantId { get; set; }
    public Guid UserId { get; set; }
    public string TotpSecretEncrypted { get; set; } = string.Empty;
    public DateTimeOffset? EnabledAt { get; set; }
    public long LastUsedStep { get; set; } = -1;
}

public class UserMfaRecoveryCode
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid UserId { get; set; }
    public string CodeHash { get; set; } = string.Empty;
    public DateTimeOffset? UsedAt { get; set; }
}
public class UserCredential : TenantScopedEntityBase
{
    public Guid UserId { get; set; }
    public string PasswordHash { get; set; } = string.Empty;
    public string Algorithm { get; set; } = "argon2id";
    public bool MustChangePassword { get; set; }
}

public class DeviceCredential
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid UserId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string TokenHash { get; set; } = string.Empty;
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? LastUsedAt { get; set; }
    public DateTimeOffset? RevokedAt { get; set; }
}
public class UserIdentity : TenantScopedEntityBase { }
public class IdentityProvider : TenantScopedEntityBase { }
public class IdentityProviderGroup : TenantScopedEntityBase { }
public class Role : TenantScopedEntityBase
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
}
public class Permission : TenantScopedEntityBase
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
}

public class RolePermission : TenantScopedEntityBase
{
    public Guid? RoleId { get; set; }
    public Guid? PermissionId { get; set; }
}
public class Membership : TenantScopedEntityBase
{
    public Guid? UserId { get; set; }
    public Guid? RoleId { get; set; }
}
public class Session : TenantScopedEntityBase
{
    public Guid UserId { get; set; }
    public string AccessTokenHash { get; set; } = string.Empty;
    public DateTimeOffset ExpiresAt { get; set; }
    public DateTimeOffset? LastSeenAt { get; set; }
    public DateTimeOffset? RevokedAt { get; set; }
    public string? ClientHash { get; set; }
}
public class RefreshToken : TenantScopedEntityBase
{
    public Guid SessionId { get; set; }
    public Guid UserId { get; set; }
    public string TokenHash { get; set; } = string.Empty;
    public DateTimeOffset ExpiresAt { get; set; }
    public DateTimeOffset? UsedAt { get; set; }
    public DateTimeOffset? RevokedAt { get; set; }
}
public class ApplicationPassword : TenantScopedEntityBase { }
public class ApiKey : TenantScopedEntityBase { }
public class Invitation : TenantScopedEntityBase { }

// Mail
public class Mailbox : TenantScopedEntityBase
{
    public Guid DomainId { get; set; }
    public string Address { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Kind { get; set; } = "user";
    public string? Organization { get; set; }
    public string? Department { get; set; }
    public string? Phone { get; set; }
    public long QuotaBytes { get; set; } = 10L * 1024 * 1024 * 1024;
    public long UsedBytes { get; set; }
    public bool IsActive { get; set; } = true;
}

public class MailboxDelegate : TenantScopedEntityBase
{
    public Guid MailboxId { get; set; }
    public Guid UserId { get; set; }
    public string AccessLevel { get; set; } = "read";
    public bool CanSendAs { get; set; }
    public bool CanSendOnBehalf { get; set; }
}

public class Folder : TenantScopedEntityBase
{
    public Guid MailboxId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Role { get; set; } = "custom";
    public string? Origin { get; set; }

    public Guid? ParentId { get; set; }

    public uint UidNext { get; set; } = 1;
    public uint UidValidity { get; set; } = 1;
}

/// <summary>An explicit IMAP folder subscription owned by one user, including to delegated folders.</summary>
public class ImapFolderSubscription : TenantScopedEntityBase
{
    public Guid UserId { get; set; }
    public Guid FolderId { get; set; }
    public bool Subscribed { get; set; } = true;
}

public class Message : TenantScopedEntityBase
{
    public Guid MailboxId { get; set; }
    public Guid FolderId { get; set; }
    public string Sender { get; set; } = string.Empty;
    public string Recipient { get; set; } = string.Empty;
    public string Subject { get; set; } = string.Empty;
    public DateTimeOffset Date { get; set; } = DateTimeOffset.UtcNow;
    public string ContentHash { get; set; } = string.Empty;
    public string StoragePath { get; set; } = string.Empty;
    public long SizeBytes { get; set; }
    public string Flags { get; set; } = string.Empty;
    public uint Uid { get; set; }
    public bool IsRead { get; set; }
    public bool IsRecent { get; set; } = true;
    public string? BodyText { get; set; }
    public string? BodyHtml { get; set; }
    public string RawHeaders { get; set; } = string.Empty;
}

public class MessageRecipient : TenantScopedEntityBase
{
    public Guid MessageId { get; set; }
    public string Type { get; set; } = "to";
    public string Address { get; set; } = string.Empty;
}

public class MessageFlag : TenantScopedEntityBase
{
    public Guid MessageId { get; set; }
    public string Flag { get; set; } = string.Empty; // e.g., "red", "blue", "green", "orange", "purple"
}

public class FlagAlertConfiguration : TenantScopedEntityBase
{
    public Guid MailboxId { get; set; }
    public string Flag { get; set; } = string.Empty; // e.g., "red", "blue", "green", "orange", "purple"
    public string AlertConfigurationJson { get; set; } = string.Empty; // Alert settings for this flag
}

public class MailSignature : TenantScopedEntityBase
{
    public Guid UserId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string ContentText { get; set; } = string.Empty;
    public string? ContentHtml { get; set; }
    public bool IsDefault { get; set; }
}

public class Contact : TenantScopedEntityBase
{
    public Guid UserId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string? Organization { get; set; }
    public string? Department { get; set; }
    public string? Phone { get; set; }
}

public class CalendarEvent : TenantScopedEntityBase
{
    public Guid UserId { get; set; }
    public string Uid { get; set; } = string.Empty;
    public string Etag { get; set; } = string.Empty;
    public string? IcalRaw { get; set; }
    public DateTimeOffset? RecurrenceId { get; set; }
    public Guid? ParentEventId { get; set; }
    public CalendarEvent? ParentEvent { get; set; }
    public DateTimeOffset? DeletedAt { get; set; }
    public string Title { get; set; } = string.Empty;
    public DateTimeOffset StartTime { get; set; }
    public DateTimeOffset EndTime { get; set; }
    public string? Location { get; set; }
    public string? Description { get; set; }
    public string? Organizer { get; set; }
    public string Status { get; set; } = "confirmed";
    public string Visibility { get; set; } = "private";
    public string ShowAs { get; set; } = "busy";
    public string? RecurrenceFrequency { get; set; }
    public int RecurrenceInterval { get; set; } = 1;
    public DateTimeOffset? RecurrenceUntil { get; set; }
    public int Sequence { get; set; }
}

public class CalendarChange
{
    public long Id { get; set; }
    public Guid TenantId { get; set; }
    public Guid OwnerUserId { get; set; }
    public string Collection { get; set; } = "default";
    public string Uid { get; set; } = string.Empty;
    public string ChangeType { get; set; } = "upsert";
    public DateTimeOffset ChangedAt { get; set; }
}

public class CalendarCollectionSetting
{
    public Guid TenantId { get; set; }
    public Guid UserId { get; set; }
    public string Collection { get; set; } = "default";
    public string? DisplayName { get; set; }
    public string? Color { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
}

public class CalendarEventAttendee : TenantScopedEntityBase
{
    public Guid EventId { get; set; }
    public string Email { get; set; } = string.Empty;
    public string? DisplayName { get; set; }
    public string Role { get; set; } = "required";
    public bool IsExternal { get; set; }
    public string ResponseStatus { get; set; } = "needs_action";
    public DateTimeOffset? RespondedAt { get; set; }
    public string? TokenHash { get; set; }
    public DateTimeOffset? TokenExpiresAt { get; set; }
    public DateTimeOffset? ProposedStartTime { get; set; }
    public DateTimeOffset? ProposedEndTime { get; set; }
    public string? ProposalNote { get; set; }
    public Guid? MirroredEventId { get; set; }
}

public class CalendarSubscription : TenantScopedEntityBase
{
    public Guid UserId { get; set; }
    public Guid TargetUserId { get; set; }
}

public class Attachment : TenantScopedEntityBase
{
    public Guid MessageId { get; set; }
    public string FileName { get; set; } = string.Empty;
    public string ContentType { get; set; } = "application/octet-stream";
    public long SizeBytes { get; set; }
    public string ContentHash { get; set; } = string.Empty;
    public string StoragePath { get; set; } = string.Empty;
}

public class Alias : TenantScopedEntityBase
{
    public string Address { get; set; } = string.Empty;
    public string TargetAddress { get; set; } = string.Empty;
    public Guid? MailboxId { get; set; }
    public Guid? DomainId { get; set; }
    public bool IsEnabled { get; set; } = true;
}

public class Group : TenantScopedEntityBase
{
    public string Address { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
}

public class GroupMember : TenantScopedEntityBase
{
    public Guid GroupId { get; set; }
    public string MemberAddress { get; set; } = string.Empty;
}

public class SieveScript : TenantScopedEntityBase
{
    public Guid MailboxId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Content { get; set; } = string.Empty;
    public bool IsActive { get; set; }
}

public class SieveVacationResponse : TenantScopedEntityBase
{
    public Guid MailboxId { get; set; }
    public string SenderHash { get; set; } = string.Empty;
    public string Handle { get; set; } = string.Empty;
    public DateTimeOffset LastSentAt { get; set; }
}

// Flow/policy
public class MailFlowRule : TenantScopedEntityBase
{
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public Guid? DomainId { get; set; }
    public string Direction { get; set; } = "inbound";
    public string MatchMode { get; set; } = "all";
    public int SchemaVersion { get; set; } = 1;
    public bool StopAfterMatch { get; set; }
    public bool PendingReview { get; set; }
    public Guid? UpdatedBy { get; set; }
    public DateTimeOffset? LastFiredAt { get; set; }
    public long FireCount { get; set; }
    public int Priority { get; set; }
    public bool IsEnabled { get; set; } = true;
    public string ConditionsJson { get; set; } = "[]";
    public string ActionsJson { get; set; } = "[]";
}

public class MailFlowRuleTrace : TenantScopedEntityBase
{
    public Guid QueueItemId { get; set; }
    public Guid RuleId { get; set; }
    public string ActionsJson { get; set; } = "[]";
    public DateTimeOffset FiredAt { get; set; }
}

public enum QueueDirection
{
    Inbound,
    Outbound
}

public class SmtpQueueItem : TenantScopedEntityBase
{
    public QueueDirection Direction { get; set; }
    public string? SourceIp { get; set; }
    public string Sender { get; set; } = string.Empty;
    /// <summary>Verified mailbox address used to choose a transport for system-generated Sieve mail.</summary>
    public string? TransportSenderOverride { get; set; }
    public string Recipient { get; set; } = string.Empty;
    public string? Subject { get; set; }
    public string RawMessage { get; set; } = string.Empty;
    public string Status { get; set; } = "Pending";
    public int Attempts { get; set; }
    public DateTimeOffset NextAttemptAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? LastAttemptAt { get; set; }
    public string? LastError { get; set; }
}

public class SmtpDeliveryAttempt : TenantScopedEntityBase
{
    public Guid QueueItemId { get; set; }
    public int AttemptNumber { get; set; }
    public DateTimeOffset AttemptedAt { get; set; } = DateTimeOffset.UtcNow;
    public bool Success { get; set; }
    public string? ErrorMessage { get; set; }
    public int? ResponseCode { get; set; }
    public double? NextRetryDelaySeconds { get; set; }
}

public class SpamVerdict : TenantScopedEntityBase
{
    public string Sender { get; set; } = string.Empty;
    public string Recipient { get; set; } = string.Empty;
    public double Score { get; set; }
    public double Threshold { get; set; }
    public bool IsSpam { get; set; }
    public string ReasonsJson { get; set; } = string.Empty;
    public bool DnsblListed { get; set; }
    public bool Greylisted { get; set; }
    public string? SpfResult { get; set; }
    public string? DkimResult { get; set; }
    public string? DmarcResult { get; set; }
}

public class MalwareVerdict : TenantScopedEntityBase
{
    public string Sender { get; set; } = string.Empty;
    public string Recipient { get; set; } = string.Empty;
    public bool IsMalware { get; set; }
    public string? ThreatName { get; set; }
    public string Engine { get; set; } = "clamav";
}

public class QuarantineItem : TenantScopedEntityBase
{
    public string Sender { get; set; } = string.Empty;
    public string Recipient { get; set; } = string.Empty;
    public string? Subject { get; set; }
    public string RawMessage { get; set; } = string.Empty;
    public double SpamScore { get; set; }
    public double Threshold { get; set; }
    public string ReasonsJson { get; set; } = string.Empty;
    public string Status { get; set; } = "Quarantined";
    public DateTimeOffset QuarantinedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? ReleasedAt { get; set; }
    public DateTimeOffset? TrainedAt { get; set; }
    public bool IsDelivered { get; set; }
}

public class MailRejectionEvent : TenantScopedEntityBase
{
    public DateTimeOffset OccurredAt { get; set; } = DateTimeOffset.UtcNow;
    public string Stage { get; set; } = "data";
    public string Reason { get; set; } = "other";
    public int ReplyCode { get; set; }
    public string? RemoteIp { get; set; }
    public string? MailFrom { get; set; }
    public string? RcptTo { get; set; }
    public Guid? RuleId { get; set; }
    public string? RuleName { get; set; }
}
public class DkimKey : TenantScopedEntityBase
{
    public string Selector { get; set; } = string.Empty;
    public string DomainName { get; set; } = string.Empty;
    public string PrivateKeyPem { get; set; } = string.Empty;
    public string PublicKeyPem { get; set; } = string.Empty;
}
public class DomainDnsSetting : TenantScopedEntityBase { }

// Operations
public class SecurityEvent : TenantScopedEntityBase { }
public class AuditLog : TenantScopedEntityBase
{
    public string Action { get; set; } = string.Empty;
    public Guid? ActorId { get; set; }
    public string TargetType { get; set; } = string.Empty;
    public Guid? TargetId { get; set; }
    public string? DetailsJson { get; set; }
    public string? IpAddress { get; set; }
}
public class SystemEvent : TenantScopedEntityBase { }
public class BackupJob : TenantScopedEntityBase
{
    public string Name { get; set; } = string.Empty;
    public string Status { get; set; } = "Pending";
    public string? ArchivePath { get; set; }
    public long SizeBytes { get; set; }
    public DateTimeOffset? CompletedAt { get; set; }
    public string? ErrorMessage { get; set; }
}
public class BackupHistory : TenantScopedEntityBase { }
public class Setting : TenantScopedEntityBase { }
public class Job : TenantScopedEntityBase { }
public class JobDeadLetter : TenantScopedEntityBase { }
public class IdempotencyKey : TenantScopedEntityBase { }
public class Deploy : TenantScopedEntityBase { }

public sealed class InstallationLicense : EntityBase
{
    public int SingletonKey { get; set; } = 1;
    public string? LicenseKeyEncrypted { get; set; }
    public string? LicenseKeyHash { get; set; }
    public string? MaskedKey { get; set; }
    public Guid? ActivationId { get; set; }
    public Guid InstallGuid { get; set; }
    public string Edition { get; set; } = "Community";
    public Guid? VersionId { get; set; }
    public Guid? ProductId { get; set; }
    public int? MaxUsers { get; set; }
    public string Status { get; set; } = "Community";
    public DateTimeOffset? SubscriptionExpiryUtc { get; set; }
    public DateTimeOffset? LastCheckinAt { get; set; }
    public DateTimeOffset? NextCheckinAt { get; set; }
    public string? LastResultCode { get; set; }
    public string? LicenseFile { get; set; }
}

public sealed class InstallationLicenseEvent : EntityBase
{
    public DateTimeOffset OccurredAt { get; set; }
    public string Kind { get; set; } = "info";
    public string? ResultCode { get; set; }
    public string Message { get; set; } = string.Empty;
}
