using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Miautrix.Mail.Domain;

using DomainEntity = Miautrix.Mail.Domain.Domain;

namespace Miautrix.Mail.Persistence;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
    {
    }

    public DbSet<Tenant> Tenants => Set<Tenant>();

    public override int SaveChanges() => SaveChanges(acceptAllChangesOnSuccess: true);

    public override int SaveChanges(bool acceptAllChangesOnSuccess)
    {
        PrepareCalendarChanges();
        return base.SaveChanges(acceptAllChangesOnSuccess);
    }

    public override Task<int> SaveChangesAsync(CancellationToken cancellationToken = default) =>
        SaveChangesAsync(acceptAllChangesOnSuccess: true, cancellationToken);

    public override async Task<int> SaveChangesAsync(bool acceptAllChangesOnSuccess, CancellationToken cancellationToken = default)
    {
        await PrepareCalendarChangesAsync(cancellationToken);
        return await base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
    }

    private void PrepareCalendarChanges()
    {
        var changedEvents = ChangeTracker.Entries<CalendarEvent>()
            .Where(entry => entry.State is EntityState.Added or EntityState.Modified or EntityState.Deleted)
            .ToList();
        foreach (var attendee in ChangeTracker.Entries<CalendarEventAttendee>()
                     .Where(entry => entry.State is EntityState.Added or EntityState.Modified or EntityState.Deleted))
        {
            var calendarEvent = ChangeTracker.Entries<CalendarEvent>()
                .FirstOrDefault(entry => entry.Entity.TenantId == attendee.Entity.TenantId && entry.Entity.Id == attendee.Entity.EventId);
            if (calendarEvent is null)
            {
                var entity = CalendarEvents.IgnoreQueryFilters().AsNoTracking()
                    .FirstOrDefault(entry => entry.TenantId == attendee.Entity.TenantId && entry.Id == attendee.Entity.EventId);
                if (entity is not null)
                {
                    CalendarEvents.Attach(entity);
                    calendarEvent = Entry(entity);
                }
            }
            if (calendarEvent is not null && !changedEvents.Contains(calendarEvent)) changedEvents.Add(calendarEvent);
        }
        PersistCalendarChanges(changedEvents);
    }

    private async Task PrepareCalendarChangesAsync(CancellationToken cancellationToken)
    {
        var changedEvents = ChangeTracker.Entries<CalendarEvent>()
            .Where(entry => entry.State is EntityState.Added or EntityState.Modified or EntityState.Deleted)
            .ToList();
        foreach (var attendee in ChangeTracker.Entries<CalendarEventAttendee>()
                     .Where(entry => entry.State is EntityState.Added or EntityState.Modified or EntityState.Deleted))
        {
            var calendarEvent = ChangeTracker.Entries<CalendarEvent>()
                .FirstOrDefault(entry => entry.Entity.TenantId == attendee.Entity.TenantId && entry.Entity.Id == attendee.Entity.EventId);
            if (calendarEvent is null)
            {
                var entity = await CalendarEvents.IgnoreQueryFilters().AsNoTracking()
                    .FirstOrDefaultAsync(entry => entry.TenantId == attendee.Entity.TenantId && entry.Id == attendee.Entity.EventId, cancellationToken);
                if (entity is not null)
                {
                    CalendarEvents.Attach(entity);
                    calendarEvent = Entry(entity);
                }
            }
            if (calendarEvent is not null && !changedEvents.Contains(calendarEvent)) changedEvents.Add(calendarEvent);
        }
        PersistCalendarChanges(changedEvents);
    }

    private void PersistCalendarChanges(IReadOnlyList<Microsoft.EntityFrameworkCore.ChangeTracking.EntityEntry<CalendarEvent>> changedEvents)
    {
        var now = DateTimeOffset.UtcNow;
        foreach (var entry in changedEvents)
        {
            var calendarEvent = entry.Entity;
            if (entry.State == EntityState.Added && string.IsNullOrEmpty(calendarEvent.Uid))
                calendarEvent.Uid = $"{calendarEvent.Id:D}@miautrix.mail";

            calendarEvent.Etag = $"\"{Guid.NewGuid():N}\"";
            if (entry.State != EntityState.Deleted)
                calendarEvent.UpdatedAt = now;
        }

        foreach (var group in changedEvents.GroupBy(entry => (entry.Entity.TenantId, entry.Entity.UserId, entry.Entity.Uid)))
        {
            var entry = group.First();
            var calendarEvent = entry.Entity;
            CalendarChanges.Add(new CalendarChange
            {
                TenantId = calendarEvent.TenantId,
                OwnerUserId = calendarEvent.UserId,
                Collection = "default",
                Uid = calendarEvent.Uid,
                ChangeType = group.Any(item => item.State == EntityState.Deleted || item.Entity.DeletedAt is not null) ? "delete" : "upsert",
                ChangedAt = now
            });
        }
    }
    public DbSet<DomainEntity> Domains => Set<DomainEntity>();
    public DbSet<User> Users => Set<User>();
    public DbSet<UserCredential> UserCredentials => Set<UserCredential>();
    public DbSet<DeviceCredential> DeviceCredentials => Set<DeviceCredential>();
    public DbSet<UserMfa> UserMfa => Set<UserMfa>();
    public DbSet<UserMfaRecoveryCode> UserMfaRecoveryCodes => Set<UserMfaRecoveryCode>();
    public DbSet<UserIdentity> UserIdentities => Set<UserIdentity>();
    public DbSet<IdentityProvider> IdentityProviders => Set<IdentityProvider>();
    public DbSet<IdentityProviderGroup> IdentityProviderGroups => Set<IdentityProviderGroup>();
    public DbSet<Role> Roles => Set<Role>();
    public DbSet<Permission> Permissions => Set<Permission>();
    public DbSet<RolePermission> RolePermissions => Set<RolePermission>();
    public DbSet<Membership> Memberships => Set<Membership>();
    public DbSet<Session> Sessions => Set<Session>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<ApplicationPassword> ApplicationPasswords => Set<ApplicationPassword>();
    public DbSet<ApiKey> ApiKeys => Set<ApiKey>();
    public DbSet<Invitation> Invitations => Set<Invitation>();

    public DbSet<Mailbox> Mailboxes => Set<Mailbox>();
    public DbSet<MailboxDelegate> MailboxDelegates => Set<MailboxDelegate>();
    public DbSet<Folder> Folders => Set<Folder>();
    public DbSet<ImapFolderSubscription> ImapFolderSubscriptions => Set<ImapFolderSubscription>();
    public DbSet<Message> Messages => Set<Message>();
    public DbSet<MessageRecipient> MessageRecipients => Set<MessageRecipient>();
    public DbSet<MessageFlag> MessageFlags => Set<MessageFlag>();
    public DbSet<FlagAlertConfiguration> FlagAlertConfigurations => Set<FlagAlertConfiguration>();
    public DbSet<MailSignature> MailSignatures => Set<MailSignature>();
    public DbSet<Contact> Contacts => Set<Contact>();
    public DbSet<CalendarEvent> CalendarEvents => Set<CalendarEvent>();
    public DbSet<CalendarChange> CalendarChanges => Set<CalendarChange>();
    public DbSet<CalendarCollectionSetting> CalendarCollectionSettings => Set<CalendarCollectionSetting>();
    public DbSet<CalendarEventAttendee> CalendarEventAttendees => Set<CalendarEventAttendee>();
    public DbSet<CalendarSubscription> CalendarSubscriptions => Set<CalendarSubscription>();
    public DbSet<Attachment> Attachments => Set<Attachment>();
    public DbSet<Alias> Aliases => Set<Alias>();
    public DbSet<Group> Groups => Set<Group>();
    public DbSet<GroupMember> GroupMembers => Set<GroupMember>();
    public DbSet<SieveScript> SieveScripts => Set<SieveScript>();
    public DbSet<SieveVacationResponse> SieveVacationResponses => Set<SieveVacationResponse>();

    public DbSet<MailFlowRule> MailFlowRules => Set<MailFlowRule>();
    public DbSet<MailFlowRuleTrace> MailFlowRuleTraces => Set<MailFlowRuleTrace>();
    public DbSet<SmtpQueueItem> SmtpQueue => Set<SmtpQueueItem>();
    public DbSet<SmtpDeliveryAttempt> SmtpDeliveryAttempts => Set<SmtpDeliveryAttempt>();
    public DbSet<SpamVerdict> SpamVerdicts => Set<SpamVerdict>();
    public DbSet<MalwareVerdict> MalwareVerdicts => Set<MalwareVerdict>();
    public DbSet<QuarantineItem> Quarantine => Set<QuarantineItem>();
    public DbSet<MailRejectionEvent> MailRejectionEvents => Set<MailRejectionEvent>();
    public DbSet<DkimKey> DkimKeys => Set<DkimKey>();
    public DbSet<DomainDnsSetting> DomainDnsSettings => Set<DomainDnsSetting>();

    public DbSet<SecurityEvent> SecurityEvents => Set<SecurityEvent>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();
    public DbSet<SystemEvent> SystemEvents => Set<SystemEvent>();
    public DbSet<BackupJob> BackupJobs => Set<BackupJob>();
    public DbSet<BackupHistory> BackupHistories => Set<BackupHistory>();
    public DbSet<Setting> Settings => Set<Setting>();
    public DbSet<Job> Jobs => Set<Job>();
    public DbSet<JobDeadLetter> JobDeadLetters => Set<JobDeadLetter>();
    public DbSet<IdempotencyKey> IdempotencyKeys => Set<IdempotencyKey>();
    public DbSet<Deploy> Deploys => Set<Deploy>();

#pragma warning disable CS0618 // Legacy empty shell sets retained for backwards compatibility.
#pragma warning restore CS0618
    public DbSet<InstallationLicense> InstallationLicenses => Set<InstallationLicense>();
    public DbSet<InstallationLicenseEvent> InstallationLicenseEvents => Set<InstallationLicenseEvent>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        // ---- Global tenants table (not tenant_id scoped) ----
        modelBuilder.Entity<Tenant>(entity =>
        {
            entity.ToTable("tenants");
            entity.HasKey(e => e.Id);

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.CreatedAt).HasColumnName("created_at");
            entity.Property(e => e.UpdatedAt).HasColumnName("updated_at");
            entity.Property(e => e.Slug)
                .HasColumnName("slug")
                .IsRequired();
        });

        // ---- Tenant-scoped tables (TPC mapping) ----
        modelBuilder.Entity<TenantScopedEntityBase>().UseTpcMappingStrategy();
        modelBuilder.Entity<TenantScopedEntityBase>().HasKey(e => e.Id);

        modelBuilder.Entity<TenantScopedEntityBase>()
            .Property(e => e.Id).HasColumnName("id");
        modelBuilder.Entity<TenantScopedEntityBase>()
            .Property(e => e.CreatedAt).HasColumnName("created_at");
        modelBuilder.Entity<TenantScopedEntityBase>()
            .Property(e => e.UpdatedAt).HasColumnName("updated_at");
        modelBuilder.Entity<TenantScopedEntityBase>()
            .Property(e => e.TenantId).HasColumnName("tenant_id").IsRequired();

        ConfigureTenantScoped<DomainEntity>(modelBuilder, "domains");
        modelBuilder.Entity<DomainEntity>(entity =>
        {
            entity.Property(e => e.Name).HasColumnName("name").IsRequired();
            entity.Property(e => e.IsVerified).HasColumnName("is_verified");
            entity.Property(e => e.MtaStsMode).HasColumnName("mta_sts_mode").HasDefaultValue("none").IsRequired();
            entity.Property(e => e.MtaStsMaxAge).HasColumnName("mta_sts_max_age").HasDefaultValue(604800).IsRequired();
            entity.Property(e => e.TlsReportRua).HasColumnName("tls_report_rua");
            entity.Property(e => e.MtaStsMx).HasColumnName("mta_sts_mx");
            entity.Property(e => e.MfaEnforced).HasColumnName("mfa_enforced").HasDefaultValue(false).IsRequired();
            entity.Property(e => e.SessionLifetimeMinutes).HasColumnName("session_lifetime_minutes");
            entity.Property(e => e.LockoutMaxFailedAttempts).HasColumnName("lockout_max_failed_attempts");
            entity.Property(e => e.LockoutDurationMinutes).HasColumnName("lockout_duration_minutes");
            entity.Property(e => e.SpamRejectScore).HasColumnName("spam_reject_score").HasDefaultValue(14.0).IsRequired();
            entity.Property(e => e.SpamQuarantineScore).HasColumnName("spam_quarantine_score").HasDefaultValue(10.0).IsRequired();
            entity.Property(e => e.SpamHeaderScore).HasColumnName("spam_header_score").HasDefaultValue(6.0).IsRequired();
            entity.Property(e => e.SpamGreylistScore).HasColumnName("spam_greylist_score").HasDefaultValue(4.0).IsRequired();
            entity.Property(e => e.SpamGreylistingEnabled).HasColumnName("spam_greylisting_enabled").HasDefaultValue(true).IsRequired();
            entity.Property(e => e.SpamSpfDmarcEnforcementEnabled).HasColumnName("spam_spf_dmarc_enforcement_enabled").HasDefaultValue(true).IsRequired();
            entity.Property(e => e.MalwareScanningEnabled).HasColumnName("malware_scanning_enabled").HasDefaultValue(true).IsRequired();
            entity.Property(e => e.MalwareBlockExecutables).HasColumnName("malware_block_executables").HasDefaultValue(true).IsRequired();
            entity.Property(e => e.MalwareBlockMacros).HasColumnName("malware_block_macros").HasDefaultValue(true).IsRequired();
            entity.Property(e => e.MalwareBlockEncryptedArchives).HasColumnName("malware_block_encrypted_archives").HasDefaultValue(true).IsRequired();
            entity.Property(e => e.MalwareMaxFileSizeBytes).HasColumnName("malware_max_file_size_bytes").HasDefaultValue(52_428_800L).IsRequired();
            entity.Property(e => e.MalwareArchiveRecursionLimit).HasColumnName("malware_archive_recursion_limit").HasDefaultValue(8).IsRequired();
            entity.Property(e => e.MalwareScanTimeoutSeconds).HasColumnName("malware_scan_timeout_seconds").HasDefaultValue(15).IsRequired();
            entity.Property(e => e.MalwareTimeoutAction).HasColumnName("malware_timeout_action").HasDefaultValue("quarantine").IsRequired();
            entity.Property(e => e.DkimSelector).HasColumnName("dkim_selector");
            entity.Property(e => e.DkimPublicKey).HasColumnName("dkim_public_key");
            entity.Property(e => e.SpfRecord).HasColumnName("spf_record");
            entity.Property(e => e.DmarcRecord).HasColumnName("dmarc_record");
            entity.Property(e => e.IsPrimary).HasColumnName("is_primary");
            // Defaulted so the migration backfills existing rows to "local" in the same statement:
            // an EXPAND, safe to apply before the new code ships.
            entity.Property(e => e.TransportMode)
                .HasColumnName("transport_mode")
                .HasDefaultValue(DomainTransportModes.Local)
                .IsRequired();
            entity.Property(e => e.CloudflareZoneId).HasColumnName("cloudflare_zone_id");
            entity.Property(e => e.CloudflareWorkerUrl).HasColumnName("cloudflare_worker_url");
        });

        ConfigureTenantScoped<User>(modelBuilder, "users");
        modelBuilder.Entity<User>(entity =>
        {
            entity.Property(e => e.Email).HasColumnName("email").IsRequired();
            entity.Property(e => e.Name).HasColumnName("name");
            entity.Property(e => e.IsActive).HasColumnName("is_active");
            entity.Property(e => e.IsService).HasColumnName("is_service");
            entity.Property(e => e.FailedLoginCount).HasColumnName("failed_login_count").HasDefaultValue(0).IsRequired();
            entity.Property(e => e.LockedUntil).HasColumnName("locked_until");
        });

        ConfigureTenantScoped<UserCredential>(modelBuilder, "user_credentials");
        modelBuilder.Entity<DeviceCredential>(entity =>
        {
            entity.ToTable("device_credentials");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Id).HasColumnName("id");
            entity.Property(x => x.TenantId).HasColumnName("tenant_id").IsRequired();
            entity.Property(x => x.CreatedAt).HasColumnName("created_at").IsRequired();
            entity.Property(x => x.UserId).HasColumnName("user_id").IsRequired();
            entity.Property(x => x.Name).HasColumnName("name").IsRequired();
            entity.Property(x => x.TokenHash).HasColumnName("token_hash").IsRequired();
            entity.Property(x => x.LastUsedAt).HasColumnName("last_used_at");
            entity.Property(x => x.RevokedAt).HasColumnName("revoked_at");
            entity.HasIndex(x => new { x.TenantId, x.TokenHash }).IsUnique().HasDatabaseName("uq_device_credentials_tenant_token_hash");
            entity.HasIndex(x => new { x.TenantId, x.UserId, x.RevokedAt }).HasDatabaseName("idx_device_credentials_user_active");
        });
        modelBuilder.Entity<UserMfa>(entity =>
        {
            entity.ToTable("user_mfa");
            entity.HasKey(x => new { x.TenantId, x.UserId });
            entity.Property(x => x.TenantId).HasColumnName("tenant_id");
            entity.Property(x => x.UserId).HasColumnName("user_id");
            entity.Property(x => x.TotpSecretEncrypted).HasColumnName("totp_secret_encrypted").IsRequired();
            entity.Property(x => x.EnabledAt).HasColumnName("enabled_at");
            entity.Property(x => x.LastUsedStep).HasColumnName("last_used_step").HasDefaultValue(-1L);
        });
        modelBuilder.Entity<UserMfaRecoveryCode>(entity =>
        {
            entity.ToTable("user_mfa_recovery_codes");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Id).HasColumnName("id");
            entity.Property(x => x.TenantId).HasColumnName("tenant_id").IsRequired();
            entity.Property(x => x.UserId).HasColumnName("user_id").IsRequired();
            entity.Property(x => x.CodeHash).HasColumnName("code_hash").IsRequired();
            entity.Property(x => x.UsedAt).HasColumnName("used_at");
            entity.HasIndex(x => x.TenantId).HasDatabaseName("idx_user_mfa_recovery_codes_tenant_id");
            entity.HasIndex(x => new { x.TenantId, x.UserId, x.UsedAt }).HasDatabaseName("idx_user_mfa_recovery_codes_user_used");
        });
        modelBuilder.Entity<UserCredential>(entity =>
        {
            entity.Property(e => e.UserId).HasColumnName("user_id");
            entity.Property(e => e.PasswordHash).HasColumnName("password_hash").IsRequired();
            entity.Property(e => e.Algorithm).HasColumnName("algorithm").IsRequired();
            entity.Property(e => e.MustChangePassword).HasColumnName("must_change_password");
        });
        ConfigureTenantScoped<UserIdentity>(modelBuilder, "user_identities");
        ConfigureTenantScoped<IdentityProvider>(modelBuilder, "identity_providers");
        ConfigureTenantScoped<IdentityProviderGroup>(modelBuilder, "identity_provider_groups");
        ConfigureTenantScoped<Role>(modelBuilder, "roles");
        modelBuilder.Entity<Role>(entity =>
        {
            entity.Property(e => e.Code).HasColumnName("code");
            entity.Property(e => e.Name).HasColumnName("name");
        });

        ConfigureTenantScoped<Permission>(modelBuilder, "permissions");
        modelBuilder.Entity<Permission>(entity =>
        {
            entity.Property(e => e.Code).HasColumnName("code");
            entity.Property(e => e.Name).HasColumnName("name");
        });
        ConfigureTenantScoped<RolePermission>(modelBuilder, "role_permissions");
        modelBuilder.Entity<RolePermission>(entity =>
        {
            entity.Property(e => e.RoleId).HasColumnName("role_id");
            entity.Property(e => e.PermissionId).HasColumnName("permission_id");
        });
        ConfigureTenantScoped<Membership>(modelBuilder, "memberships");
        modelBuilder.Entity<Membership>(entity =>
        {
            entity.Property(e => e.UserId).HasColumnName("user_id");
            entity.Property(e => e.RoleId).HasColumnName("role_id");
        });
        ConfigureTenantScoped<Session>(modelBuilder, "sessions");
        modelBuilder.Entity<Session>(entity =>
        {
            entity.Property(x => x.UserId).HasColumnName("user_id");
            entity.Property(x => x.AccessTokenHash).HasColumnName("access_token_hash").IsRequired();
            entity.Property(x => x.ExpiresAt).HasColumnName("expires_at");
            entity.Property(x => x.LastSeenAt).HasColumnName("last_seen_at");
            entity.Property(x => x.RevokedAt).HasColumnName("revoked_at");
            entity.Property(x => x.ClientHash).HasColumnName("client_hash");
            entity.HasIndex(x => x.AccessTokenHash).IsUnique();
        });
        ConfigureTenantScoped<RefreshToken>(modelBuilder, "refresh_tokens");
        modelBuilder.Entity<RefreshToken>(entity =>
        {
            entity.Property(x => x.SessionId).HasColumnName("session_id");
            entity.Property(x => x.UserId).HasColumnName("user_id");
            entity.Property(x => x.TokenHash).HasColumnName("token_hash").IsRequired();
            entity.Property(x => x.ExpiresAt).HasColumnName("expires_at");
            entity.Property(x => x.UsedAt).HasColumnName("used_at");
            entity.Property(x => x.RevokedAt).HasColumnName("revoked_at");
            entity.HasIndex(x => x.TokenHash).IsUnique();
        });
        ConfigureTenantScoped<ApplicationPassword>(modelBuilder, "application_passwords");
        ConfigureTenantScoped<ApiKey>(modelBuilder, "api_keys");
        ConfigureTenantScoped<Invitation>(modelBuilder, "invitations");

        ConfigureTenantScoped<Mailbox>(modelBuilder, "mailboxes");
        modelBuilder.Entity<Mailbox>(entity =>
        {
            entity.Property(e => e.DomainId).HasColumnName("domain_id");
            entity.Property(e => e.Address).HasColumnName("address").IsRequired();
            entity.Property(e => e.Name).HasColumnName("name").IsRequired();
            entity.Property(e => e.Kind).HasColumnName("kind").IsRequired();
            entity.Property(e => e.Organization).HasColumnName("organization");
            entity.Property(e => e.Department).HasColumnName("department");
            entity.Property(e => e.Phone).HasColumnName("phone");
            entity.Property(e => e.QuotaBytes).HasColumnName("quota_bytes");
            entity.Property(e => e.UsedBytes).HasColumnName("used_bytes");
            entity.Property(e => e.IsActive).HasColumnName("is_active");
        });

        ConfigureTenantScoped<MailboxDelegate>(modelBuilder, "mailbox_delegates");
        modelBuilder.Entity<MailboxDelegate>(entity =>
        {
            entity.Property(e => e.MailboxId).HasColumnName("mailbox_id");
            entity.Property(e => e.UserId).HasColumnName("user_id");
            entity.Property(e => e.AccessLevel).HasColumnName("access_level").IsRequired();
            entity.Property(e => e.CanSendAs).HasColumnName("can_send_as").HasDefaultValue(false).IsRequired();
            entity.Property(e => e.CanSendOnBehalf).HasColumnName("can_send_on_behalf").HasDefaultValue(false).IsRequired();

            entity.HasIndex(e => new { e.MailboxId, e.UserId })
                .IsUnique()
                .HasDatabaseName("uq_mailbox_delegates_mailbox_id_user_id");
        });

        ConfigureTenantScoped<Folder>(modelBuilder, "folders");
        modelBuilder.Entity<Folder>(entity =>
        {
            entity.Property(e => e.MailboxId).HasColumnName("mailbox_id");
            entity.Property(e => e.Name).HasColumnName("name").IsRequired();
            entity.Property(e => e.Role).HasColumnName("role").IsRequired();
            entity.Property(e => e.Origin).HasColumnName("origin");
            entity.Property(e => e.ParentId).HasColumnName("parent_id");
            entity.Property(e => e.UidNext).HasColumnName("uid_next");
            entity.Property(e => e.UidValidity).HasColumnName("uid_validity").HasDefaultValueSql("nextval('imap_uid_validity_seq')").ValueGeneratedOnAdd();

            entity
                .HasOne<Folder>()
                .WithMany()
                .HasForeignKey(f => f.ParentId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        ConfigureTenantScoped<ImapFolderSubscription>(modelBuilder, "imap_folder_subscriptions");
        modelBuilder.Entity<ImapFolderSubscription>(entity =>
        {
            entity.Property(e => e.UserId).HasColumnName("user_id");
            entity.Property(e => e.FolderId).HasColumnName("folder_id");
            entity.Property(e => e.Subscribed).HasColumnName("subscribed").HasDefaultValue(true);
            entity.HasIndex(e => new { e.TenantId, e.UserId, e.FolderId })
                .IsUnique()
                .HasDatabaseName("uq_imap_folder_subscriptions_user_folder");
        });

        ConfigureTenantScoped<Message>(modelBuilder, "messages");
        modelBuilder.Entity<Message>(entity =>
        {
            entity.ToTable("messages", table => table.HasCheckConstraint("ck_messages_uid_positive", "uid > 0"));
            entity.Property(e => e.MailboxId).HasColumnName("mailbox_id");
            entity.Property(e => e.FolderId).HasColumnName("folder_id");
            entity.Property(e => e.Sender).HasColumnName("sender").IsRequired();
            entity.Property(e => e.Recipient).HasColumnName("recipient").IsRequired();
            entity.Property(e => e.Subject).HasColumnName("subject").IsRequired();
            entity.Property(e => e.Date).HasColumnName("date");
            entity.Property(e => e.ContentHash).HasColumnName("content_hash").IsRequired();
            entity.Property(e => e.StoragePath).HasColumnName("storage_path").IsRequired();
            entity.Property(e => e.SizeBytes).HasColumnName("size_bytes");
            entity.Property(e => e.Flags).HasColumnName("flags");
            entity.Property(e => e.Uid).HasColumnName("uid");
            entity.Property(e => e.IsRead).HasColumnName("is_read");
            entity.Property(e => e.IsRecent).HasColumnName("is_recent").HasDefaultValue(true);
            entity.Property(e => e.BodyText).HasColumnName("body_text");
            entity.Property(e => e.BodyHtml).HasColumnName("body_html");
            entity.Property(e => e.RawHeaders).HasColumnName("raw_headers");
            entity.HasIndex(e => new { e.FolderId, e.Uid }).IsUnique().HasDatabaseName("uq_messages_folder_id_uid");
        });

        ConfigureTenantScoped<MessageRecipient>(modelBuilder, "message_recipients");
        modelBuilder.Entity<MessageRecipient>(entity =>
        {
            entity.Property(e => e.MessageId).HasColumnName("message_id");
            entity.Property(e => e.Type).HasColumnName("type");
            entity.Property(e => e.Address).HasColumnName("address");
        });

        ConfigureTenantScoped<MessageFlag>(modelBuilder, "message_flags");
        modelBuilder.Entity<MessageFlag>(entity =>
        {
            entity.Property(e => e.MessageId).HasColumnName("message_id");
            entity.Property(e => e.Flag).HasColumnName("flag");
        });

        ConfigureTenantScoped<FlagAlertConfiguration>(modelBuilder, "flag_alert_configurations");
        modelBuilder.Entity<FlagAlertConfiguration>(entity =>
        {
            entity.Property(e => e.MailboxId).HasColumnName("mailbox_id");
            entity.Property(e => e.Flag).HasColumnName("flag");
            entity.Property(e => e.AlertConfigurationJson).HasColumnName("alert_configuration_json");
        });

        ConfigureTenantScoped<MailSignature>(modelBuilder, "mail_signatures");
        modelBuilder.Entity<MailSignature>(entity =>
        {
            entity.Property(e => e.UserId).HasColumnName("user_id");
            entity.Property(e => e.Name).HasColumnName("name").IsRequired();
            entity.Property(e => e.ContentText).HasColumnName("content_text").IsRequired();
            entity.Property(e => e.ContentHtml).HasColumnName("content_html");
            entity.Property(e => e.IsDefault).HasColumnName("is_default");

            entity.HasIndex(e => new { e.TenantId, e.UserId, e.Name })
                .IsUnique()
                .HasDatabaseName("uq_mail_signatures_tenant_id_user_id_name");
        });

        ConfigureTenantScoped<Contact>(modelBuilder, "contacts");
        modelBuilder.Entity<Contact>(entity =>
        {
            entity.Property(e => e.UserId).HasColumnName("user_id");
            entity.Property(e => e.Name).HasColumnName("name").IsRequired();
            entity.Property(e => e.Email).HasColumnName("email").IsRequired();
            entity.Property(e => e.Organization).HasColumnName("organization");
            entity.Property(e => e.Department).HasColumnName("department");
            entity.Property(e => e.Phone).HasColumnName("phone");

            entity.HasIndex(e => new { e.TenantId, e.UserId })
                .HasDatabaseName("idx_contacts_tenant_id_user_id");
            entity.HasIndex(e => new { e.TenantId, e.UserId, e.Email })
                .IsUnique()
                .HasDatabaseName("uq_contacts_tenant_id_user_id_email");
        });

        ConfigureTenantScoped<CalendarEvent>(modelBuilder, "calendar_events");
        modelBuilder.Entity<CalendarEvent>(entity =>
        {
            entity.Property(e => e.UserId).HasColumnName("user_id");
            entity.Property(e => e.Uid).HasColumnName("uid").IsRequired();
            entity.Property(e => e.Etag).HasColumnName("etag").IsRequired();
            entity.Property(e => e.IcalRaw).HasColumnName("ical_raw");
            entity.Property(e => e.RecurrenceId).HasColumnName("recurrence_id");
            entity.Property(e => e.ParentEventId).HasColumnName("parent_event_id");
            entity.Property(e => e.DeletedAt).HasColumnName("deleted_at");
            entity.HasOne(e => e.ParentEvent).WithMany().HasForeignKey(e => e.ParentEventId).OnDelete(DeleteBehavior.Restrict);
            entity.Property(e => e.Title).HasColumnName("title").IsRequired();
            entity.Property(e => e.StartTime).HasColumnName("start_time");
            entity.Property(e => e.EndTime).HasColumnName("end_time");
            entity.Property(e => e.Location).HasColumnName("location");
            entity.Property(e => e.Description).HasColumnName("description");
            entity.Property(e => e.Organizer).HasColumnName("organizer");
            entity.Property(e => e.Status).HasColumnName("status").IsRequired();
            entity.Property(e => e.Visibility).HasColumnName("visibility").IsRequired();
            entity.Property(e => e.ShowAs).HasColumnName("show_as").IsRequired();
            entity.Property(e => e.RecurrenceFrequency).HasColumnName("recurrence_frequency");
            entity.Property(e => e.RecurrenceInterval).HasColumnName("recurrence_interval").HasDefaultValue(1);
            entity.Property(e => e.RecurrenceUntil).HasColumnName("recurrence_until");
            entity.Property(e => e.Sequence).HasColumnName("sequence").HasDefaultValue(0).IsRequired();

            entity.HasIndex(e => new { e.TenantId, e.UserId, e.StartTime })
                .HasDatabaseName("idx_calendar_events_tenant_id_user_id_start_time");
            entity.HasIndex(e => new { e.TenantId, e.UserId, e.Uid }).IsUnique().HasDatabaseName("uq_calendar_events_tenant_user_uid");
            entity.HasIndex(e => new { e.TenantId, e.UserId, e.ParentEventId, e.RecurrenceId }).HasDatabaseName("idx_calendar_events_tenant_user_parent_recurrence");
            entity.HasIndex(e => new { e.TenantId, e.UserId, e.DeletedAt }).HasFilter("deleted_at IS NOT NULL").HasDatabaseName("idx_calendar_events_tenant_user_deleted");
        });

        modelBuilder.Entity<CalendarChange>(e => { e.ToTable("calendar_changes"); e.HasKey(x => x.Id); e.Property(x => x.Id).HasColumnName("id").ValueGeneratedOnAdd(); e.Property(x => x.TenantId).HasColumnName("tenant_id"); e.Property(x => x.OwnerUserId).HasColumnName("owner_user_id"); e.Property(x => x.Collection).HasColumnName("collection"); e.Property(x => x.Uid).HasColumnName("uid"); e.Property(x => x.ChangeType).HasColumnName("change_type"); e.Property(x => x.ChangedAt).HasColumnName("changed_at"); e.HasIndex(x => new { x.TenantId, x.OwnerUserId, x.Collection, x.Id }).HasDatabaseName("idx_calendar_changes_owner_collection_id"); e.HasIndex(x => x.ChangedAt).HasDatabaseName("idx_calendar_changes_changed_at"); });
        modelBuilder.Entity<CalendarCollectionSetting>(e => { e.ToTable("calendar_collection_settings"); e.HasKey(x => new { x.TenantId, x.UserId, x.Collection }); e.Property(x => x.TenantId).HasColumnName("tenant_id"); e.Property(x => x.UserId).HasColumnName("user_id"); e.Property(x => x.Collection).HasColumnName("collection"); e.Property(x => x.DisplayName).HasColumnName("display_name"); e.Property(x => x.Color).HasColumnName("color"); e.Property(x => x.UpdatedAt).HasColumnName("updated_at"); e.HasIndex(x => new { x.TenantId, x.UserId, x.Collection }).IsUnique().HasDatabaseName("uq_calendar_collection_settings_tenant_user_collection"); });

        ConfigureTenantScoped<CalendarEventAttendee>(modelBuilder, "calendar_event_attendees");
        modelBuilder.Entity<CalendarEventAttendee>(entity =>
        {
            entity.Property(e => e.EventId).HasColumnName("event_id");
            entity.Property(e => e.Email).HasColumnName("email").IsRequired();
            entity.Property(e => e.DisplayName).HasColumnName("display_name");
            entity.Property(e => e.Role).HasColumnName("role").IsRequired();
            entity.Property(e => e.IsExternal).HasColumnName("is_external");
            entity.Property(e => e.ResponseStatus).HasColumnName("response_status").IsRequired();
            entity.Property(e => e.RespondedAt).HasColumnName("responded_at");
            entity.Property(e => e.TokenHash).HasColumnName("token_hash");
            entity.Property(e => e.TokenExpiresAt).HasColumnName("token_expires_at");
            entity.Property(e => e.ProposedStartTime).HasColumnName("proposed_start_time");
            entity.Property(e => e.ProposedEndTime).HasColumnName("proposed_end_time");
            entity.Property(e => e.ProposalNote).HasColumnName("proposal_note");
            entity.Property(e => e.MirroredEventId).HasColumnName("mirrored_event_id");

            entity.HasIndex(e => new { e.TenantId, e.EventId })
                .HasDatabaseName("idx_calendar_event_attendees_tenant_id_event_id");
            entity.HasIndex(e => new { e.TenantId, e.Email })
                .HasDatabaseName("idx_calendar_event_attendees_tenant_id_email");
            entity.HasIndex(e => new { e.TenantId, e.EventId, e.Email })
                .IsUnique()
                .HasDatabaseName("uq_calendar_event_attendees_tenant_id_event_id_email");
            entity.HasIndex(e => e.TokenHash)
                .IsUnique()
                .HasFilter("token_hash IS NOT NULL")
                .HasDatabaseName("uq_calendar_event_attendees_token_hash");
        });

        ConfigureTenantScoped<CalendarSubscription>(modelBuilder, "calendar_subscriptions");
        modelBuilder.Entity<CalendarSubscription>(entity =>
        {
            entity.Property(e => e.UserId).HasColumnName("user_id");
            entity.Property(e => e.TargetUserId).HasColumnName("target_user_id");

            entity.HasIndex(e => new { e.TenantId, e.UserId })
                .HasDatabaseName("idx_calendar_subscriptions_tenant_id_user_id");
            entity.HasIndex(e => new { e.TenantId, e.UserId, e.TargetUserId })
                .IsUnique()
                .HasDatabaseName("uq_calendar_subscriptions_tenant_id_user_id_target_user_id");
        });

        ConfigureTenantScoped<Attachment>(modelBuilder, "attachments");
        modelBuilder.Entity<Attachment>(entity =>
        {
            entity.Property(e => e.MessageId).HasColumnName("message_id");
            entity.Property(e => e.FileName).HasColumnName("file_name").IsRequired();
            entity.Property(e => e.ContentType).HasColumnName("content_type").IsRequired();
            entity.Property(e => e.SizeBytes).HasColumnName("size_bytes");
            entity.Property(e => e.ContentHash).HasColumnName("content_hash").IsRequired();
            entity.Property(e => e.StoragePath).HasColumnName("storage_path").IsRequired();
        });

        ConfigureTenantScoped<Alias>(modelBuilder, "aliases");
        modelBuilder.Entity<Alias>(entity =>
        {
            entity.Property(e => e.Address).HasColumnName("address");
            entity.Property(e => e.TargetAddress).HasColumnName("target_address");
            entity.Property(e => e.MailboxId).HasColumnName("mailbox_id");
            entity.Property(e => e.DomainId).HasColumnName("domain_id");
            entity.Property(e => e.IsEnabled).HasColumnName("is_enabled").HasDefaultValue(true);
            entity.HasIndex(e => e.Address)
                .HasDatabaseName("ix_aliases_address_lower")
                .IsUnique()
                .HasFilter("is_enabled");
            entity.HasOne<Mailbox>().WithMany().HasForeignKey(e => e.MailboxId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<Miautrix.Mail.Domain.Domain>().WithMany().HasForeignKey(e => e.DomainId).OnDelete(DeleteBehavior.Restrict);
        });

        ConfigureTenantScoped<Group>(modelBuilder, "groups");
        modelBuilder.Entity<Group>(entity =>
        {
            entity.Property(e => e.Address).HasColumnName("address");
            entity.Property(e => e.Name).HasColumnName("name");
        });

        ConfigureTenantScoped<GroupMember>(modelBuilder, "group_members");
        modelBuilder.Entity<GroupMember>(entity =>
        {
            entity.Property(e => e.GroupId).HasColumnName("group_id");
            entity.Property(e => e.MemberAddress).HasColumnName("member_address");
        });

        ConfigureTenantScoped<SieveScript>(modelBuilder, "sieve_scripts");
        modelBuilder.Entity<SieveScript>(entity =>
        {
            entity.Property(e => e.MailboxId).HasColumnName("mailbox_id");
            entity.Property(e => e.Name).HasColumnName("name").IsRequired();
            entity.Property(e => e.Content).HasColumnName("content").IsRequired();
            entity.Property(e => e.IsActive).HasColumnName("is_active");
            entity.HasIndex(e => e.MailboxId)
                .IsUnique()
                .HasFilter("is_active = TRUE")
                .HasDatabaseName("uq_sieve_scripts_active_mailbox_id");
        });

        ConfigureTenantScoped<SieveVacationResponse>(modelBuilder, "sieve_vacation_responses");
        modelBuilder.Entity<SieveVacationResponse>(entity =>
        {
            entity.Property(e => e.MailboxId).HasColumnName("mailbox_id");
            entity.Property(e => e.SenderHash).HasColumnName("sender_hash").HasMaxLength(64).IsRequired();
            entity.Property(e => e.Handle).HasColumnName("handle").HasMaxLength(255).IsRequired();
            entity.Property(e => e.LastSentAt).HasColumnName("last_sent_at");
            entity.HasIndex(e => new { e.MailboxId, e.SenderHash, e.Handle })
                .IsUnique()
                .HasDatabaseName("uq_sieve_vacation_responses_mailbox_sender_handle");
        });

        ConfigureTenantScoped<MailFlowRule>(modelBuilder, "mail_flow_rules");
        modelBuilder.Entity<MailFlowRule>(entity =>
        {
            entity.Property(e => e.Name).HasColumnName("name").IsRequired();
            entity.Property(e => e.Description).HasColumnName("description");
            entity.Property(e => e.DomainId).HasColumnName("domain_id");
            entity.Property(e => e.Direction).HasColumnName("direction").HasDefaultValue("inbound");
            entity.Property(e => e.MatchMode).HasColumnName("match_mode").HasDefaultValue("all");
            entity.Property(e => e.SchemaVersion).HasColumnName("schema_version").HasDefaultValue(1);
            entity.Property(e => e.StopAfterMatch).HasColumnName("stop_after_match").HasDefaultValue(false);
            entity.Property(e => e.PendingReview).HasColumnName("pending_review").HasDefaultValue(false);
            entity.Property(e => e.UpdatedBy).HasColumnName("updated_by");
            entity.Property(e => e.LastFiredAt).HasColumnName("last_fired_at");
            entity.Property(e => e.FireCount).HasColumnName("fire_count").HasDefaultValue(0L);
            entity.Property(e => e.Priority).HasColumnName("priority");
            entity.Property(e => e.IsEnabled).HasColumnName("is_enabled");
            entity.Property(e => e.ConditionsJson).HasColumnName("conditions_json");
            entity.Property(e => e.ActionsJson).HasColumnName("actions_json");
            entity.HasOne<DomainEntity>().WithMany().HasForeignKey(e => e.DomainId).OnDelete(DeleteBehavior.Restrict);
            entity.HasIndex(e => e.DomainId).HasDatabaseName("idx_mail_flow_rules_domain_id");
            entity.HasIndex(e => new { e.TenantId, e.DomainId, e.Priority }).HasDatabaseName("idx_mail_flow_rules_tenant_domain_priority");
        });

        ConfigureTenantScoped<MailFlowRuleTrace>(modelBuilder, "mail_flow_rule_traces");
        modelBuilder.Entity<MailFlowRuleTrace>(entity =>
        {
            entity.Property(e => e.QueueItemId).HasColumnName("queue_item_id");
            entity.Property(e => e.RuleId).HasColumnName("rule_id");
            entity.Property(e => e.ActionsJson).HasColumnName("actions_json").IsRequired();
            entity.Property(e => e.FiredAt).HasColumnName("fired_at");
            entity.HasOne<MailFlowRule>().WithMany().HasForeignKey(e => e.RuleId).OnDelete(DeleteBehavior.Restrict);
            entity.HasIndex(e => e.RuleId).HasDatabaseName("idx_mail_flow_rule_traces_rule_id");
            entity.HasIndex(e => new { e.TenantId, e.QueueItemId }).HasDatabaseName("idx_mail_flow_rule_traces_tenant_queue_item");
            entity.HasIndex(e => new { e.TenantId, e.RuleId }).HasDatabaseName("idx_mail_flow_rule_traces_tenant_rule");
        });

        ConfigureTenantScoped<SmtpQueueItem>(modelBuilder, "smtp_queue");
        modelBuilder.Entity<SmtpQueueItem>(entity =>
        {
            entity.Property(e => e.SourceIp).HasColumnName("source_ip");
            entity.Property(e => e.Direction)
                .HasColumnName("direction")
                .HasConversion<string>()
                .HasMaxLength(8)
                .IsRequired();
            entity.HasIndex(e => new { e.TenantId, e.Direction, e.Status, e.NextAttemptAt })
                .HasDatabaseName("idx_smtp_queue_tenant_id_direction_status_next_attempt_at");
            entity.Property(e => e.Sender).HasColumnName("sender").IsRequired();
            entity.Property(e => e.TransportSenderOverride).HasColumnName("transport_sender_override");
            entity.Property(e => e.Recipient).HasColumnName("recipient").IsRequired();
            entity.Property(e => e.Subject).HasColumnName("subject");
            entity.Property(e => e.RawMessage).HasColumnName("raw_message").IsRequired();
            entity.Property(e => e.Status).HasColumnName("status").IsRequired();
            entity.Property(e => e.Attempts).HasColumnName("attempts");
            entity.Property(e => e.NextAttemptAt).HasColumnName("next_attempt_at");
            entity.Property(e => e.LastAttemptAt).HasColumnName("last_attempt_at");
            entity.Property(e => e.LastError).HasColumnName("last_error");
        });

        ConfigureTenantScoped<SmtpDeliveryAttempt>(modelBuilder, "smtp_delivery_attempts");
        modelBuilder.Entity<SmtpDeliveryAttempt>(entity =>
        {
            entity.Property(e => e.QueueItemId).HasColumnName("queue_item_id");
            entity.Property(e => e.AttemptNumber).HasColumnName("attempt_number");
            entity.Property(e => e.AttemptedAt).HasColumnName("attempted_at");
            entity.Property(e => e.Success).HasColumnName("success");
            entity.Property(e => e.ErrorMessage).HasColumnName("error_message");
            entity.Property(e => e.ResponseCode).HasColumnName("response_code");
            entity.Property(e => e.NextRetryDelaySeconds).HasColumnName("next_retry_delay_seconds");
        });

        ConfigureTenantScoped<SpamVerdict>(modelBuilder, "spam_verdicts");
        modelBuilder.Entity<SpamVerdict>(entity =>
        {
            entity.Property(e => e.Sender).HasColumnName("sender");
            entity.Property(e => e.Recipient).HasColumnName("recipient");
            entity.Property(e => e.Score).HasColumnName("score");
            entity.Property(e => e.Threshold).HasColumnName("threshold");
            entity.Property(e => e.IsSpam).HasColumnName("is_spam");
            entity.Property(e => e.ReasonsJson).HasColumnName("reasons_json");
            entity.Property(e => e.DnsblListed).HasColumnName("dnsbl_listed");
            entity.Property(e => e.Greylisted).HasColumnName("greylisted");
            entity.Property(e => e.SpfResult).HasColumnName("spf_result");
            entity.Property(e => e.DkimResult).HasColumnName("dkim_result");
            entity.Property(e => e.DmarcResult).HasColumnName("dmarc_result");
        });

        ConfigureTenantScoped<MalwareVerdict>(modelBuilder, "malware_verdicts");
        modelBuilder.Entity<MalwareVerdict>(entity =>
        {
            entity.Property(e => e.Sender).HasColumnName("sender");
            entity.Property(e => e.Recipient).HasColumnName("recipient");
            entity.Property(e => e.IsMalware).HasColumnName("is_malware");
            entity.Property(e => e.ThreatName).HasColumnName("threat_name");
            entity.Property(e => e.Engine).HasColumnName("engine");
        });

        ConfigureTenantScoped<QuarantineItem>(modelBuilder, "quarantine");
        modelBuilder.Entity<QuarantineItem>(entity =>
        {
            entity.Property(e => e.Sender).HasColumnName("sender").IsRequired();
            entity.Property(e => e.Recipient).HasColumnName("recipient").IsRequired();
            entity.Property(e => e.Subject).HasColumnName("subject");
            entity.Property(e => e.RawMessage).HasColumnName("raw_message").IsRequired();
            entity.Property(e => e.SpamScore).HasColumnName("spam_score");
            entity.Property(e => e.Threshold).HasColumnName("threshold");
            entity.Property(e => e.ReasonsJson).HasColumnName("reasons_json");
            entity.Property(e => e.Status).HasColumnName("status").IsRequired();
            entity.Property(e => e.QuarantinedAt).HasColumnName("quarantined_at");
            entity.Property(e => e.ReleasedAt).HasColumnName("released_at");
            entity.Property(e => e.TrainedAt).HasColumnName("trained_at");
            entity.Property(e => e.IsDelivered).HasColumnName("is_delivered");
        });

        modelBuilder.Entity<MailRejectionEvent>(entity =>
        {
            entity.ToTable("mail_rejection_events");
            entity.Property(e => e.OccurredAt).HasColumnName("occurred_at");
            entity.Property(e => e.Stage).HasColumnName("stage").IsRequired();
            entity.Property(e => e.Reason).HasColumnName("reason").IsRequired();
            entity.Property(e => e.ReplyCode).HasColumnName("reply_code");
            entity.Property(e => e.RemoteIp).HasColumnName("remote_ip");
            entity.Property(e => e.MailFrom).HasColumnName("mail_from");
            entity.Property(e => e.RcptTo).HasColumnName("rcpt_to");
            entity.Property(e => e.RuleId).HasColumnName("rule_id");
            entity.Property(e => e.RuleName).HasColumnName("rule_name");
            entity.HasIndex(e => new { e.TenantId, e.OccurredAt })
                .HasDatabaseName("idx_mail_rejection_events_tenant_occurred")
                .IsDescending(false, true);
        });

        ConfigureTenantScoped<DkimKey>(modelBuilder, "dkim_keys");
        modelBuilder.Entity<DkimKey>(entity =>
        {
            entity.Property(e => e.Selector).HasColumnName("selector");
            entity.Property(e => e.DomainName).HasColumnName("domain_name");
            entity.Property(e => e.PrivateKeyPem).HasColumnName("private_key_pem");
            entity.Property(e => e.PublicKeyPem).HasColumnName("public_key_pem");
        });
        ConfigureTenantScoped<DomainDnsSetting>(modelBuilder, "domain_dns_settings");

        ConfigureTenantScoped<SecurityEvent>(modelBuilder, "security_events");
        ConfigureTenantScoped<AuditLog>(modelBuilder, "audit_logs");
        modelBuilder.Entity<AuditLog>(entity =>
        {
            entity.Property(e => e.Action).HasColumnName("action").IsRequired();
            entity.Property(e => e.ActorId).HasColumnName("actor_id");
            entity.Property(e => e.TargetType).HasColumnName("target_type");
            entity.Property(e => e.TargetId).HasColumnName("target_id");
            entity.Property(e => e.DetailsJson).HasColumnName("details_json");
            entity.Property(e => e.IpAddress).HasColumnName("ip_address");
        });
        ConfigureTenantScoped<SystemEvent>(modelBuilder, "system_events");
        ConfigureTenantScoped<BackupJob>(modelBuilder, "backup_jobs");
        modelBuilder.Entity<BackupJob>(entity =>
        {
            entity.Property(e => e.Name).HasColumnName("name").IsRequired();
            entity.Property(e => e.Status).HasColumnName("status").IsRequired();
            entity.Property(e => e.ArchivePath).HasColumnName("archive_path");
            entity.Property(e => e.SizeBytes).HasColumnName("size_bytes");
            entity.Property(e => e.CompletedAt).HasColumnName("completed_at");
            entity.Property(e => e.ErrorMessage).HasColumnName("error_message");
        });
        ConfigureTenantScoped<BackupHistory>(modelBuilder, "backup_history");
        ConfigureTenantScoped<Setting>(modelBuilder, "settings");
        ConfigureTenantScoped<Job>(modelBuilder, "jobs");
        ConfigureTenantScoped<JobDeadLetter>(modelBuilder, "job_dead_letters");
        ConfigureTenantScoped<IdempotencyKey>(modelBuilder, "idempotency_keys");
        ConfigureTenantScoped<Deploy>(modelBuilder, "deploys");
        modelBuilder.Entity<Deploy>().HasIndex(e => e.TenantId)
            .HasDatabaseName("idx_license_events_tenant_id");

        modelBuilder.Entity<InstallationLicense>(entity =>
        {
            entity.ToTable("installation_licenses", table => table.HasCheckConstraint("ck_installation_licenses_singleton_key", "singleton_key = 1"));
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Id).HasColumnName("id");
            entity.Property(x => x.CreatedAt).HasColumnName("created_at");
            entity.Property(x => x.UpdatedAt).HasColumnName("updated_at");
            entity.Property(x => x.SingletonKey).HasColumnName("singleton_key").HasDefaultValue(1).IsRequired();
            entity.Property(x => x.LicenseKeyEncrypted).HasColumnName("license_key_encrypted");
            entity.Property(x => x.LicenseKeyHash).HasColumnName("license_key_hash");
            entity.Property(x => x.MaskedKey).HasColumnName("masked_key");
            entity.Property(x => x.ActivationId).HasColumnName("activation_id");
            entity.Property(x => x.InstallGuid).HasColumnName("install_guid");
            entity.Property(x => x.Edition).HasColumnName("edition").HasDefaultValue("Community").IsRequired();
            entity.Property(x => x.VersionId).HasColumnName("version_id");
            entity.Property(x => x.ProductId).HasColumnName("product_id");
            entity.Property(x => x.MaxUsers).HasColumnName("max_users");
            entity.Property(x => x.Status).HasColumnName("status").HasDefaultValue("Community").IsRequired();
            entity.Property(x => x.SubscriptionExpiryUtc).HasColumnName("subscription_expiry_utc");
            entity.Property(x => x.LastCheckinAt).HasColumnName("last_checkin_at");
            entity.Property(x => x.NextCheckinAt).HasColumnName("next_checkin_at");
            entity.Property(x => x.LastResultCode).HasColumnName("last_result_code");
            entity.Property(x => x.LicenseFile).HasColumnName("license_file");
            entity.HasIndex(x => x.SingletonKey).IsUnique().HasDatabaseName("uq_installation_licenses_singleton_key");
        });
        modelBuilder.Entity<InstallationLicenseEvent>(entity =>
        {
            entity.ToTable("installation_license_events");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Id).HasColumnName("id");
            entity.Property(x => x.CreatedAt).HasColumnName("created_at");
            entity.Property(x => x.UpdatedAt).HasColumnName("updated_at");
            entity.Property(x => x.OccurredAt).HasColumnName("occurred_at");
            entity.Property(x => x.Kind).HasColumnName("kind").IsRequired();
            entity.Property(x => x.ResultCode).HasColumnName("result_code");
            entity.Property(x => x.Message).HasColumnName("message").IsRequired();
            entity.HasIndex(x => x.OccurredAt).HasDatabaseName("idx_installation_license_events_occurred_at");
        });
    }

    private static void ConfigureTenantScoped<TEntity>(ModelBuilder modelBuilder, string table)
        where TEntity : TenantScopedEntityBase
    {
        modelBuilder.Entity<TEntity>(entity =>
        {
            entity.ToTable(table);
            entity.HasIndex(e => e.TenantId).HasDatabaseName($"idx_{table}_tenant_id");
        });
    }
}

public sealed class AppDbContextFactory : IDesignTimeDbContextFactory<AppDbContext>
{
    public AppDbContext CreateDbContext(string[] args)
    {
        var conn = Environment.GetEnvironmentVariable("MIAUTRIX_DB_CONNECTION");
        if (string.IsNullOrWhiteSpace(conn))
        {
            throw new InvalidOperationException("MIAUTRIX_DB_CONNECTION environment variable is required.");
        }

        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseNpgsql(conn, npgsqlOptions =>
            {
            })
            .Options;

        return new AppDbContext(options);
    }
}
