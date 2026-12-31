using Miautrix.Mail.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Miautrix.Mail.UnitTests.Seeder;

public sealed class InitialDataSeederTests
{
    [Fact]
    public void Seeder_has_no_published_default_domain_or_admin_identity()
    {
        var root = FindRepositoryRoot();
        var source = File.ReadAllText(Path.Combine(root, "src/Miautrix.Mail.Seeder/Program.cs"));

        Assert.DoesNotContain("miautrix.org", source, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("admin@", source, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Initial_seed_creates_configured_domain_and_roles_only_and_is_idempotent()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase($"seeder-{Guid.NewGuid():N}")
            .Options;
        await using var db = new AppDbContext(options);

        await Miautrix.Mail.Seeder.Program.SeedInitialDataAsync(db, "Example.Test.");

        Assert.Equal("example.test", await db.Domains.Select(domain => domain.Name).SingleAsync());
        Assert.Equal(4, await db.Roles.CountAsync());
        Assert.Empty(await db.Users.ToListAsync());
        Assert.Empty(await db.Mailboxes.ToListAsync());
        Assert.Empty(await db.Memberships.ToListAsync());
        Assert.Empty(await db.Folders.ToListAsync());

        var domain = await db.Domains.SingleAsync();
        domain.IsVerified = true;
        domain.SpfRecord = "operator-managed SPF";
        domain.UpdatedAt = DateTimeOffset.Parse("2025-01-01T00:00:00Z");
        await db.SaveChangesAsync();
        var domainId = domain.Id;
        var updatedAt = domain.UpdatedAt;
        var permissionCount = await db.Permissions.CountAsync();
        var rolePermissionCount = await db.RolePermissions.CountAsync();

        await Miautrix.Mail.Seeder.Program.SeedInitialDataAsync(db, "example.test");

        var after = await db.Domains.SingleAsync();
        Assert.Equal(domainId, after.Id);
        Assert.True(after.IsVerified);
        Assert.Equal("operator-managed SPF", after.SpfRecord);
        Assert.Equal(updatedAt, after.UpdatedAt);
        Assert.Equal(permissionCount, await db.Permissions.CountAsync());
        Assert.Equal(4, await db.Roles.CountAsync());
        Assert.Equal(rolePermissionCount, await db.RolePermissions.CountAsync());
        Assert.Empty(await db.Users.ToListAsync());
        Assert.Empty(await db.Mailboxes.ToListAsync());
    }

    [Theory]
    [InlineData("")]
    [InlineData("example")]
    [InlineData("bad_domain.test")]
    [InlineData("-bad.example")]
    public void Seed_domain_rejects_invalid_dns_names(string domain)
    {
        Assert.Throws<ArgumentException>(() => Miautrix.Mail.Seeder.Program.NormalizeDomainName(domain));
    }

    private static string FindRepositoryRoot()
    {
        var current = new DirectoryInfo(AppContext.BaseDirectory);
        while (current is not null && !File.Exists(Path.Combine(current.FullName, "Miautrix.Mail.sln")))
            current = current.Parent;
        return current?.FullName ?? throw new DirectoryNotFoundException("Repository root was not found.");
    }
}
