using Miautrix.Mail.Domain;
using Miautrix.Mail.Identity;
using Miautrix.Mail.Security;
using Xunit;

namespace Miautrix.Mail.SecurityTests.Isolation;

[Trait("Category", "Isolation")]
public class IsolationTests
{
    private class MockPermissionRepo : IPermissionRepository
    {
        public bool IsActiveTenantMember(Guid tenantId, Guid userId) => true;
        public bool IsTenantOwnerOrAdmin(Guid tenantId, Guid userId) => true;
        public bool HasPermission(Guid tenantId, Guid userId, string permissionCode)
        {
            return permissionCode != "forbidden.action";
        }

        public int GetTenantOwnerCount(Guid tenantId) => 1;

        public bool IsUserTenantOwner(Guid tenantId, Guid userId) => true;

        public bool IsMailboxOwner(Guid tenantId, Guid userId, Guid mailboxId) => false;

        public string? GetMailboxDelegateAccess(Guid tenantId, Guid userId, Guid mailboxId) => null;

        public string GetMailboxEffectiveAccess(Guid tenantId, Guid userId, Mailbox mailbox) => "write";
    }

    [Fact]
    public void When_user_in_tenant_A_requests_mailbox_belonging_to_tenant_B_returns_404_and_does_not_leak_existence()
    {
        // ARRANGE
        var eventSink = new InMemorySecurityEventSink();
        var repo = new MockPermissionRepo();
        var authHelper = new TenantAuthorizationHelper(repo, eventSink);

        var tenantA = Guid.NewGuid();
        var tenantB = Guid.NewGuid();
        var userInTenantA = Guid.NewGuid();

        var mailboxTenantB = new Mailbox
        {
            Id = Guid.NewGuid(),
            TenantId = tenantB
        };

        // ACT & ASSERT: Must throw ResourceNotFoundException (translates to 404 in API surface)
        var exception = Assert.Throws<ResourceNotFoundException>(() =>
        {
            authHelper.AuthorizeAccess(tenantA, userInTenantA, mailboxTenantB, "mailbox.read");
        });

        Assert.Equal("Resource not found.", exception.Message);

        // Verify security event logged for cross-tenant breach attempt
        var events = eventSink.GetEvents();
        Assert.Single(events);
        Assert.Equal(SecurityEventCodes.AuthPrivilegeEscalation, events[0].EventCode);
    }

    [Fact]
    public void When_user_in_tenant_A_requests_mailbox_belonging_to_tenant_A_succeeds()
    {
        // ARRANGE
        var eventSink = new InMemorySecurityEventSink();
        var repo = new MockPermissionRepo();
        var authHelper = new TenantAuthorizationHelper(repo, eventSink);

        var tenantA = Guid.NewGuid();
        var userInTenantA = Guid.NewGuid();

        var mailboxTenantA = new Mailbox
        {
            Id = Guid.NewGuid(),
            TenantId = tenantA
        };

        // ACT
        var authorizedMailbox = authHelper.AuthorizeAccess(tenantA, userInTenantA, mailboxTenantA, "mailbox.read");

        // ASSERT
        Assert.NotNull(authorizedMailbox);
        Assert.Equal(mailboxTenantA.Id, authorizedMailbox.Id);
    }

    [Fact]
    public void When_attempting_to_demote_last_tenant_owner_throws_exception()
    {
        // ARRANGE
        var eventSink = new InMemorySecurityEventSink();
        var repo = new MockPermissionRepo(); // configured with ownerCount = 1 and isOwner = true
        var authHelper = new TenantAuthorizationHelper(repo, eventSink);

        var tenantId = Guid.NewGuid();
        var lastOwnerUserId = Guid.NewGuid();

        // ACT & ASSERT: Cannot demote the last owner
        Assert.Throws<LastOwnerDemotionException>(() =>
        {
            authHelper.ValidateOwnerDemotion(tenantId, lastOwnerUserId);
        });

        var events = eventSink.GetEvents();
        Assert.Single(events);
        Assert.Equal(SecurityEventCodes.AuthPrivilegeEscalation, events[0].EventCode);
    }

    [Fact]
    public void Send_as_only_delegate_does_not_receive_imap_read_or_write_access()
    {
        var tenantId = Guid.NewGuid();
        var userId = Guid.NewGuid();
        var mailbox = new Mailbox { Id = Guid.NewGuid(), TenantId = tenantId, Kind = "shared" };
        var repo = new DelegatePermissionRepo("send");
        var auth = new TenantAuthorizationHelper(repo, new InMemorySecurityEventSink());

        Assert.Throws<ResourceNotFoundException>(() => auth.AssertMailboxAccess(tenantId, userId, mailbox, requireWrite: false));
        Assert.Throws<ResourceNotFoundException>(() => auth.AssertMailboxAccess(tenantId, userId, mailbox, requireWrite: true));

        var readOnlyAuth = new TenantAuthorizationHelper(new DelegatePermissionRepo("read"), new InMemorySecurityEventSink());
        readOnlyAuth.AssertMailboxAccess(tenantId, userId, mailbox, requireWrite: false);
        Assert.Throws<ResourceNotFoundException>(() => readOnlyAuth.AssertMailboxAccess(tenantId, userId, mailbox, requireWrite: true));

        var writeAuth = new TenantAuthorizationHelper(new DelegatePermissionRepo("write"), new InMemorySecurityEventSink());
        writeAuth.AssertMailboxAccess(tenantId, userId, mailbox, requireWrite: false);
        writeAuth.AssertMailboxAccess(tenantId, userId, mailbox, requireWrite: true);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void Tenant_mailbox_permissions_do_not_grant_mail_content_access(bool requireWrite)
    {
        var tenantId = Guid.NewGuid();
        var userId = Guid.NewGuid();
        var mailbox = new Mailbox { Id = Guid.NewGuid(), TenantId = tenantId, Kind = "user" };
        var eventSink = new InMemorySecurityEventSink();
        var auth = new TenantAuthorizationHelper(new RoleOnlyPermissionRepo(), eventSink);

        Assert.Throws<ResourceNotFoundException>(() => auth.AssertMailboxAccess(tenantId, userId, mailbox, requireWrite));
        Assert.Single(eventSink.GetEvents());
    }

    private sealed class RoleOnlyPermissionRepo : IPermissionRepository
    {
        public bool IsActiveTenantMember(Guid tenantId, Guid userId) => true;
        public bool IsTenantOwnerOrAdmin(Guid tenantId, Guid userId) => true;
        public bool HasPermission(Guid tenantId, Guid userId, string permissionCode) => true;
        public int GetTenantOwnerCount(Guid tenantId) => 1;
        public bool IsUserTenantOwner(Guid tenantId, Guid userId) => true;
        public bool IsMailboxOwner(Guid tenantId, Guid userId, Guid mailboxId) => false;
        public string? GetMailboxDelegateAccess(Guid tenantId, Guid userId, Guid mailboxId) => null;
        public string GetMailboxEffectiveAccess(Guid tenantId, Guid userId, Mailbox mailbox) => "none";
    }

    private sealed class DelegatePermissionRepo(string? access) : IPermissionRepository
    {
        public bool IsActiveTenantMember(Guid tenantId, Guid userId) => true;
        public bool IsTenantOwnerOrAdmin(Guid tenantId, Guid userId) => false;
        public bool HasPermission(Guid tenantId, Guid userId, string permissionCode) => false;
        public int GetTenantOwnerCount(Guid tenantId) => 0;
        public bool IsUserTenantOwner(Guid tenantId, Guid userId) => false;
        public bool IsMailboxOwner(Guid tenantId, Guid userId, Guid mailboxId) => false;
        public string? GetMailboxDelegateAccess(Guid tenantId, Guid userId, Guid mailboxId) => access;
        public string GetMailboxEffectiveAccess(Guid tenantId, Guid userId, Mailbox mailbox) => access ?? "none";
    }
}
