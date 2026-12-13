using System.Security.Cryptography;
using System.Text;
using Miautrix.Mail.Application.Auth;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Identity;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Security;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;

namespace Miautrix.Mail.IntegrationTests.Auth;

public sealed class DeviceCredentialServiceTests(IsolatedPostgresFixture postgres) : IClassFixture<IsolatedPostgresFixture>
{
    [Fact]
    public async Task Creates_hashed_one_time_token_updates_usage_and_revokes_credentials()
    {
        await using var db = IsolatedPostgresFixture.CreateContext(postgres.PrimaryConnectionString);
        var tenantId = Guid.NewGuid(); var userId = Guid.NewGuid();
        db.Tenants.Add(new Tenant { Id = tenantId, Slug = $"device-{tenantId:N}" });
        db.Users.Add(new User { Id = userId, TenantId = tenantId, Email = $"{userId:N}@devices.test", Name = "Device User" });
        db.Memberships.Add(new Membership { TenantId = tenantId, UserId = userId });
        await db.SaveChangesAsync();

        var service = new DeviceCredentialService(db, new TestAuthorization());
        var created = await service.CreateAsync(tenantId, userId, "Phone");
        Assert.StartsWith($"mdv_{created.Id:N}_", created.PlaintextToken);
        var row = await db.DeviceCredentials.SingleAsync(x => x.Id == created.Id);
        var secret = created.PlaintextToken.Split('_', 3)[2];
        Assert.NotEqual(created.PlaintextToken, row.TokenHash);
        Assert.Equal(Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(secret))), row.TokenHash);
        Assert.True(await service.VerifyAsync(tenantId, userId, created.PlaintextToken));
        var events = new InMemorySecurityEventSink();
        var validator = new CredentialValidator(db, new Argon2idPasswordHasher(), events, new CredentialLockoutPolicy(new LockoutOptions()), service, new InMemoryCredentialAttemptLimiter());
        foreach (var protocol in Enum.GetValues<CredentialProtocol>())
        {
            var result = await validator.ValidateAsync($"{userId:N}@devices.test", created.PlaintextToken, protocol, "127.0.0.1");
            Assert.Equal(CredentialReason.AcceptedDeviceToken, result.Reason);
        }
        Assert.NotNull(await db.DeviceCredentials.Where(x => x.Id == created.Id).Select(x => x.LastUsedAt).SingleAsync());
        Assert.Single(await service.ListAsync(tenantId, userId));
        Assert.True(await service.RevokeAsync(tenantId, userId, created.Id));
        Assert.False(await service.VerifyAsync(tenantId, userId, created.PlaintextToken));

        var second = await service.CreateAsync(tenantId, userId, "Tablet");
        await service.RevokeAllAsync(tenantId, userId);
        Assert.False(await service.VerifyAsync(tenantId, userId, second.PlaintextToken));
    }

    [Fact]
    public async Task Administrator_revoke_is_audited_and_hides_cross_tenant_users()
    {
        await using var db = IsolatedPostgresFixture.CreateContext(postgres.PrimaryConnectionString);
        var tenantId = Guid.NewGuid(); var otherTenant = Guid.NewGuid(); var actorId = Guid.NewGuid(); var targetId = Guid.NewGuid(); var otherUserId = Guid.NewGuid();
        db.Tenants.AddRange(new Tenant { Id = tenantId, Slug = $"admin-{tenantId:N}" }, new Tenant { Id = otherTenant, Slug = $"other-{otherTenant:N}" });
        db.Users.AddRange(new User { Id = actorId, TenantId = tenantId, Email = $"{actorId:N}@devices.test" }, new User { Id = targetId, TenantId = tenantId, Email = $"{targetId:N}@devices.test" }, new User { Id = otherUserId, TenantId = otherTenant, Email = $"{otherUserId:N}@other.test" });
        await db.SaveChangesAsync();
        var service = new DeviceCredentialService(db, new TestAuthorization());
        await service.CreateAsync(tenantId, targetId, "Laptop");
        Assert.True(await service.AdminRevokeAsync(tenantId, actorId, targetId));
        Assert.Contains(await db.AuditLogs.Where(x => x.TenantId == tenantId).ToListAsync(), x => x.Action == "user.device.revoke" && x.TargetId == targetId);
        Assert.False(await service.AdminRevokeAsync(tenantId, actorId, Guid.NewGuid()));
        Assert.False(await service.AdminRevokeAsync(tenantId, actorId, otherUserId));
    }

    [Fact]
    public async Task Password_change_revokes_all_device_credentials()
    {
        await using var db = IsolatedPostgresFixture.CreateContext(postgres.PrimaryConnectionString);
        var tenantId = Guid.NewGuid(); var userId = Guid.NewGuid();
        var hasher = new Argon2idPasswordHasher();
        db.Tenants.Add(new Tenant { Id = tenantId, Slug = $"password-{tenantId:N}" });
        db.Users.Add(new User { Id = userId, TenantId = tenantId, Email = $"{userId:N}@devices.test" });
        db.UserCredentials.Add(new UserCredential { TenantId = tenantId, UserId = userId, PasswordHash = hasher.HashPassword("old-password") });
        await db.SaveChangesAsync();
        var devices = new DeviceCredentialService(db, new TestAuthorization());
        var created = await devices.CreateAsync(tenantId, userId, "Phone");
        var auth = new AuthService(db, hasher, new TotpService(), new SessionManager(), new InMemorySecurityEventSink(), DataProtectionProvider.Create("device-test"), deviceCredentials: devices);

        var changed = await auth.ChangePasswordAsync(tenantId, userId, "old-password", "new-password-value");

        Assert.True(changed.Success);
        Assert.False(await devices.VerifyAsync(tenantId, userId, created.PlaintextToken));
    }

    private sealed class TestAuthorization : ITenantAuthorizationHelper
    {
        public void AssertActiveTenantMembership(Guid tenantId, Guid userId) { }
        public void AssertTenantOwnerOrAdmin(Guid tenantId, Guid userId) { }
        public Contact AuthorizePersonalContact(Guid tenantId, Guid userId, Contact? contact) => throw new NotImplementedException();
        public TResource AuthorizeAccess<TResource>(Guid currentTenantId, Guid currentUserId, TResource? resource, string requiredPermissionCode) where TResource : TenantScopedEntityBase
            => resource is not null && resource.TenantId == currentTenantId ? resource : throw new ResourceNotFoundException();
        public void AssertPermission(Guid tenantId, Guid userId, string permissionCode) { }
        public void AssertMailboxAccess(Guid tenantId, Guid userId, Mailbox? mailbox, bool requireWrite) => throw new NotImplementedException();
        public void ValidateOwnerDemotion(Guid tenantId, Guid targetUserId) { }
    }
}
