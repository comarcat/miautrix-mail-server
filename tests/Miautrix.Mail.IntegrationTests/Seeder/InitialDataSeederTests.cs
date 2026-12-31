using Miautrix.Mail.Cli.Commands;
using Miautrix.Mail.Domain;
using Miautrix.Mail.IntegrationTests.Mail;
using Miautrix.Mail.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Miautrix.Mail.IntegrationTests.Seeder;

public sealed class InitialDataSeederTests(UidPostgresFixture fixture) : IClassFixture<UidPostgresFixture>
{
    [Fact]
    public async Task Unset_seed_domain_returns_success_and_reconciles_roles()
    {
        await using var db = await CreateDatabaseAsync();

        var result = await Miautrix.Mail.Seeder.Program.RunSeedingAsync(db, null);

        Assert.Equal(0, result);
        Assert.Equal("default", await db.Tenants.Select(tenant => tenant.Slug).SingleAsync());
        Assert.Equal(4, await db.Roles.CountAsync());
        Assert.NotEmpty(await db.Permissions.ToListAsync());
        Assert.Empty(await db.Domains.ToListAsync());
    }

    [Fact]
    public async Task Existing_domain_and_users_are_unchanged_when_seeder_receives_another_domain()
    {
        await using var db = await CreateDatabaseAsync();
        var tenant = new Tenant { Slug = "default" };
        var domain = new Miautrix.Mail.Domain.Domain { TenantId = tenant.Id, Name = "existing.test", IsVerified = true, IsPrimary = true };
        var user = new User { TenantId = tenant.Id, Email = "keep@existing.test", Name = "Keep this user" };
        db.AddRange(tenant, domain, user);
        await db.SaveChangesAsync();
        var originalDomainId = domain.Id;
        var originalUserId = user.Id;

        Assert.Equal(0, await Miautrix.Mail.Seeder.Program.RunSeedingAsync(db, "different.test"));

        Assert.Equal(new[] { "existing.test" }, await db.Domains.Where(row => row.TenantId == tenant.Id).Select(row => row.Name).ToArrayAsync());
        Assert.Equal(originalDomainId, (await db.Domains.SingleAsync(row => row.TenantId == tenant.Id)).Id);
        Assert.True((await db.Domains.SingleAsync(row => row.TenantId == tenant.Id)).IsVerified);
        Assert.Equal(originalUserId, (await db.Users.SingleAsync(row => row.TenantId == tenant.Id)).Id);
        Assert.Equal("Keep this user", (await db.Users.SingleAsync(row => row.TenantId == tenant.Id)).Name);
        Assert.Equal(4, await db.Roles.CountAsync(row => row.TenantId == tenant.Id));
    }

    [Fact]
    public async Task Bootstrap_guard_detects_owner_credential_for_a_different_email()
    {
        await using var db = await CreateDatabaseAsync();
        var tenant = new Tenant { Slug = "default" };
        var owner = new Role { TenantId = tenant.Id, Code = "owner", Name = "Owner" };
        var admin = new Role { TenantId = tenant.Id, Code = "admin", Name = "Admin" };
        var user = new User { TenantId = tenant.Id, Email = "existing@tenant.test", Name = "Existing owner" };
        db.AddRange(tenant, owner, admin, user);
        await db.SaveChangesAsync();
        db.Memberships.Add(new Membership { TenantId = tenant.Id, UserId = user.Id, RoleId = owner.Id });
        db.UserCredentials.Add(new UserCredential { TenantId = tenant.Id, UserId = user.Id, PasswordHash = "existing-hash" });
        await db.SaveChangesAsync();

        Assert.True(await BootstrapAdminCommand.HasOwnerOrAdminCredentialAsync(db));
    }

    private async Task<AppDbContext> CreateDatabaseAsync()
    {
        var connection = await fixture.CreateDatabaseAsync();
        var db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(connection).Options);
        await db.Database.MigrateAsync();
        return db;
    }
}
