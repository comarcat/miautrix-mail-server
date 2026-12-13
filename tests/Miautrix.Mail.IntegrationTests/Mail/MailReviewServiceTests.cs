using Miautrix.Mail.Application.Admin;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Infrastructure.Mail;
using Miautrix.Mail.Identity;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Queue;
using Miautrix.Mail.Security;
using Miautrix.Mail.Web.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace Miautrix.Mail.IntegrationTests.Mail;

public sealed class MailReviewServiceTests(IsolatedPostgresFixture fixture)
    : IClassFixture<IsolatedPostgresFixture>
{
    [Fact]
    public async Task Release_is_once_retry_resets_once_and_export_has_contract_columns()
    {
        var tenantId = Guid.NewGuid();
        var actorId = Guid.NewGuid();
        await using var db = IsolatedPostgresFixture.CreateContext(fixture.PrimaryConnectionString);
        db.Tenants.Add(new Tenant { Id = tenantId, Slug = tenantId.ToString("N") });
        var held = new QuarantineItem
        {
            TenantId = tenantId,
            Sender = "sender@outside.test",
            Recipient = "user@host.test",
            Subject = "held",
            RawMessage = "From: sender@outside.test\r\nSubject: held\r\n\r\nbody",
            Status = "Quarantined"
        };
        var bounce = new SmtpQueueItem
        {
            TenantId = tenantId,
            Direction = QueueDirection.Outbound,
            Sender = "me@host.test",
            Recipient = "remote@outside.test",
            RawMessage = "raw",
            Status = "DeadLetter",
            Attempts = 5,
            LastError = "550 rejected"
        };
        db.Quarantine.Add(held);
        db.SmtpQueue.Add(bounce);
        db.MailRejectionEvents.Add(new MailRejectionEvent
        {
            TenantId = tenantId,
            Stage = "data",
            Reason = "rule",
            ReplyCode = 550,
            MailFrom = "sender@outside.test",
            RcptTo = "user@host.test",
            RuleName = "block"
        });
        await db.SaveChangesAsync();
        var service = CreateService(db, true);

        await service.ReleaseAsync(tenantId, actorId, held.Id, CancellationToken.None);
        Assert.Equal(1, await db.SmtpQueue.CountAsync(item => item.Direction == QueueDirection.Inbound &&
            item.TenantId == tenantId && item.Recipient == held.Recipient));
        await Assert.ThrowsAsync<MailReviewConflictException>(() =>
            service.ReleaseAsync(tenantId, actorId, held.Id, CancellationToken.None));

        await service.RetryBounceAsync(tenantId, actorId, bounce.Id, CancellationToken.None);
        await db.Entry(bounce).ReloadAsync();
        Assert.Equal("Pending", (await db.SmtpQueue.FindAsync(bounce.Id))!.Status);
        Assert.Equal(0, (await db.SmtpQueue.FindAsync(bounce.Id))!.Attempts);
        await Assert.ThrowsAsync<MailReviewConflictException>(() =>
            service.RetryBounceAsync(tenantId, actorId, bounce.Id, CancellationToken.None));

        var csv = await service.ExportRejectionsCsvAsync(tenantId, actorId, null, null,
            null, null, CancellationToken.None);
        Assert.StartsWith("occurred_at,stage,reason,reply_code,remote_ip,mail_from,rcpt_to,rule_name\r\n", csv);
        Assert.Contains("sender@outside.test", csv);
        Assert.Contains("mail_review.released", await db.AuditLogs.Select(row => row.Action).ToListAsync());
        Assert.Contains("mail_review.bounce_retried", await db.AuditLogs.Select(row => row.Action).ToListAsync());
        Assert.Contains("mail_review.rejections_exported", await db.AuditLogs.Select(row => row.Action).ToListAsync());
    }

    [Fact]
    public async Task Member_permission_denial_is_not_found_and_audited()
    {
        var tenantId = Guid.NewGuid();
        var actorId = Guid.NewGuid();
        await using var db = IsolatedPostgresFixture.CreateContext(fixture.PrimaryConnectionString);
        db.Tenants.Add(new Tenant { Id = tenantId, Slug = tenantId.ToString("N") });
        await db.SaveChangesAsync();
        var service = CreateService(db, false);
        await Assert.ThrowsAsync<ResourceNotFoundException>(() => service.ListHeldAsync(
            tenantId, actorId, null, null, null, null, 1, 50, CancellationToken.None));
        Assert.Contains("mail_review.opened", await db.AuditLogs.Select(row => row.Action).ToListAsync());
    }

    [Fact]
    public async Task Rejection_block_creates_disabled_review_rule_and_duplicate_returns_existing()
    {
        var tenantId = Guid.NewGuid(); var actorId = Guid.NewGuid();
        await using var db = IsolatedPostgresFixture.CreateContext(fixture.PrimaryConnectionString);
        db.Tenants.Add(new Tenant { Id = tenantId, Slug = tenantId.ToString("N") });
        var rejection = new MailRejectionEvent { TenantId = tenantId, MailFrom = "sender@external.test" };
        db.MailRejectionEvents.Add(rejection); await db.SaveChangesAsync();
        var service = CreateService(db, true);

        var created = await service.BlockRejectedSenderDomainAsync(tenantId, actorId, rejection.Id, CancellationToken.None);
        Assert.True(created!.Created);
        Assert.False(created.Rule.IsEnabled);
        Assert.True(created.Rule.PendingReview);
        Assert.Contains("external.test", created.Rule.Name);
        var duplicate = await service.BlockRejectedSenderDomainAsync(tenantId, actorId, rejection.Id, CancellationToken.None);
        Assert.False(duplicate!.Created);
        Assert.Equal(created.Rule.Id, duplicate.Rule.Id);
        Assert.Contains("mail_flow_rule.create", await db.AuditLogs.Select(row => row.Action).ToListAsync());
        Assert.Contains("mail_review.sender_domain_blocked", await db.AuditLogs.Select(row => row.Action).ToListAsync());
    }

    [Fact]
    public async Task Rejection_block_refuses_hosted_domain_and_cross_tenant_and_denied_permission()
    {
        var tenantId = Guid.NewGuid(); var otherTenant = Guid.NewGuid(); var actorId = Guid.NewGuid();
        await using var db = IsolatedPostgresFixture.CreateContext(fixture.PrimaryConnectionString);
        db.Tenants.AddRange(new Tenant { Id = tenantId, Slug = tenantId.ToString("N") },
            new Tenant { Id = otherTenant, Slug = otherTenant.ToString("N") });
        var hosted = new Miautrix.Mail.Domain.Domain { TenantId = tenantId, Name = "hosted.test" };
        var ownedRejection = new MailRejectionEvent { TenantId = tenantId, MailFrom = "sender@sub.hosted.test" };
        var foreignRejection = new MailRejectionEvent { TenantId = otherTenant, MailFrom = "sender@external.test" };
        db.Domains.Add(hosted); db.MailRejectionEvents.AddRange(ownedRejection, foreignRejection);
        await db.SaveChangesAsync();
        var service = CreateService(db, true);
        await Assert.ThrowsAsync<HostedSenderDomainException>(() => service.BlockRejectedSenderDomainAsync(
            tenantId, actorId, ownedRejection.Id, CancellationToken.None));
        Assert.Null(await service.BlockRejectedSenderDomainAsync(tenantId, actorId, foreignRejection.Id, CancellationToken.None));
        await Assert.ThrowsAsync<ResourceNotFoundException>(() => CreateService(db, false)
            .BlockRejectedSenderDomainAsync(tenantId, actorId, ownedRejection.Id, CancellationToken.None));
        Assert.Empty(await db.MailFlowRules.ToListAsync());
        Assert.Contains("mail_review.sender_domain_blocked", await db.AuditLogs.Where(row => row.TenantId == tenantId)
            .Select(row => row.Action).ToListAsync());
    }

    [Fact]
    public async Task Cross_tenant_held_item_is_not_found_and_audited()
    {
        var tenantId = Guid.NewGuid();
        var foreignTenantId = Guid.NewGuid();
        var actorId = Guid.NewGuid();
        var heldId = Guid.NewGuid();
        await using var db = IsolatedPostgresFixture.CreateContext(fixture.PrimaryConnectionString);
        db.Tenants.AddRange(
            new Tenant { Id = tenantId, Slug = tenantId.ToString("N") },
            new Tenant { Id = foreignTenantId, Slug = foreignTenantId.ToString("N") });
        db.Quarantine.Add(new QuarantineItem
        {
            Id = heldId,
            TenantId = foreignTenantId,
            Sender = "sender@outside.test",
            Recipient = "user@host.test",
            RawMessage = "Subject: hidden\r\n\r\nbody"
        });
        await db.SaveChangesAsync();
        var service = CreateService(db, true);

        Assert.Null(await service.GetHeldAsync(tenantId, actorId, heldId, CancellationToken.None));
        await Assert.ThrowsAsync<ResourceNotFoundException>(() =>
            service.ReleaseAsync(tenantId, actorId, heldId, CancellationToken.None));
        Assert.Equal(2, await db.AuditLogs.CountAsync(row => row.TenantId == tenantId));
    }

    [Fact]
    public async Task Rejection_retention_deletes_only_rows_older_than_ninety_days()
    {
        var tenantId = Guid.NewGuid();
        await using var db = IsolatedPostgresFixture.CreateContext(fixture.PrimaryConnectionString);
        db.Tenants.Add(new Tenant { Id = tenantId, Slug = tenantId.ToString("N") });
        var now = DateTimeOffset.UtcNow;
        db.MailRejectionEvents.AddRange(
            new MailRejectionEvent { TenantId = tenantId, OccurredAt = now.AddDays(-91) },
            new MailRejectionEvent { TenantId = tenantId, OccurredAt = now.AddDays(-89) });
        await db.SaveChangesAsync();
        Assert.Equal(1, await MailRejectionRetentionService.DeleteExpiredAsync(db, now.AddDays(-90)));
        Assert.Single(await db.MailRejectionEvents.Where(row => row.TenantId == tenantId).ToListAsync());
        var stats = new RejectionStats(db);
        Assert.Equal(1, await stats.CountAsync(tenantId, now.AddDays(-90), now.AddDays(1)));
    }

    private static MailReviewService CreateService(AppDbContext db, bool allowed)
    {
        var sink = new InMemorySecurityEventSink();
        var repository = new TestPermissionRepository(allowed);
        return new MailReviewService(db, new TenantAuthorizationHelper(repository, sink),
            new TestQueue(db), new MimeKitMimeMessageParser());
    }

    private sealed class TestPermissionRepository(bool allowed) : IPermissionRepository
    {
        public bool IsActiveTenantMember(Guid tenantId, Guid userId) => true;
        public bool IsTenantOwnerOrAdmin(Guid tenantId, Guid userId) => true;
        public bool HasPermission(Guid tenantId, Guid userId, string permissionCode) => allowed;
        public int GetTenantOwnerCount(Guid tenantId) => 1;
        public bool IsUserTenantOwner(Guid tenantId, Guid userId) => allowed;
        public bool IsMailboxOwner(Guid tenantId, Guid userId, Guid mailboxId) => false;
        public string? GetMailboxDelegateAccess(Guid tenantId, Guid userId, Guid mailboxId) => null;
        public string GetMailboxEffectiveAccess(Guid tenantId, Guid userId, Mailbox mailbox) => "none";
    }

    private sealed class TestQueue(AppDbContext db) : ISmtpQueueManager
    {
        public async Task<SmtpQueueItem> EnqueueAsync(Guid tenantId, string sender,
            string recipient, string rawMessage, QueueDirection direction, string? subject = null,
            CancellationToken cancellationToken = default, string? sourceIp = null)
        {
            var item = new SmtpQueueItem
            {
                TenantId = tenantId,
                Sender = sender,
                Recipient = recipient,
                RawMessage = rawMessage,
                Direction = direction,
                Subject = subject,
                Status = "Pending",
                NextAttemptAt = DateTimeOffset.UtcNow
            };
            db.SmtpQueue.Add(item);
            await db.SaveChangesAsync(cancellationToken);
            return item;
        }

        public Task<SmtpDeliveryAttempt> RecordDeliveryAttemptAsync(Guid queueItemId,
            bool success, string? errorMessage = null, int? responseCode = null,
            CancellationToken cancellationToken = default, bool permanentFailure = false) =>
            throw new NotSupportedException();
    }
}
