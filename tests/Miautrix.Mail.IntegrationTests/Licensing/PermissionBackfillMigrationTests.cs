using Miautrix.Mail.Domain;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Persistence.Migrations;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql;

namespace Miautrix.Mail.IntegrationTests.Licensing;

/// <summary>
/// Existing tenants were seeded before v2.4, so they lack the v2.4 permissions unless a
/// migration adds them. Without it the Licensing and Aliases screens answer 404 after deploy.
/// </summary>
public sealed class PermissionBackfillMigrationTests
{
    [Fact]
    public async Task Migration_grants_license_and_alias_permissions_to_existing_tenants_idempotently()
    {
        var maintenance = Environment.GetEnvironmentVariable("MIAUTRIX_TEST_SERVER_CONNECTION")
            ?? throw new InvalidOperationException("MIAUTRIX_TEST_SERVER_CONNECTION is required for throwaway migration tests.");
        var maintenanceDatabase = new NpgsqlConnectionStringBuilder(maintenance).Database ?? string.Empty;
        if (!maintenanceDatabase.Equals("postgres", StringComparison.OrdinalIgnoreCase)
            || maintenanceDatabase.Contains("-pro", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Migration tests require the non-production postgres maintenance database.");

        var database = "miautrix_test_permbackfill_" + Guid.NewGuid().ToString("N");
        await ExecuteMaintenanceAsync(maintenance, $"CREATE DATABASE \"{database}\"");

        try
        {
            var connectionString = new NpgsqlConnectionStringBuilder(maintenance) { Database = database }.ConnectionString;
            var options = new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(connectionString).Options;
            await using var db = new AppDbContext(options);
            var migrator = db.GetService<IMigrator>();
            await migrator.MigrateAsync("20261128183839_V24_Licensing_Tables");

            var tenant = new Tenant { Slug = "perm-backfill-" + Guid.NewGuid().ToString("N") };
            db.Tenants.Add(tenant);
            foreach (var code in new[] { "owner", "admin", "operator", "member" })
            {
                db.Roles.Add(new Role { TenantId = tenant.Id, Code = code, Name = code });
            }

            await db.SaveChangesAsync();

            await migrator.MigrateAsync();

            var ownerGrants = await GrantsAsync(db, tenant.Id, "owner");
            Assert.Contains("alias.manage", ownerGrants);
            Assert.Contains("alias.view", ownerGrants);
            Assert.Contains("license.manage", ownerGrants);
            var adminGrants = await GrantsAsync(db, tenant.Id, "admin");
            Assert.Contains("alias.manage", adminGrants);
            Assert.Contains("alias.view", adminGrants);
            Assert.Empty(await GrantsAsync(db, tenant.Id, "operator"));
            Assert.Empty(await GrantsAsync(db, tenant.Id, "member"));

            var permissionCount = await db.Permissions.CountAsync(p => p.TenantId == tenant.Id);
            var grantCount = await db.RolePermissions.CountAsync(rp => rp.TenantId == tenant.Id);
            await db.Database.ExecuteSqlRawAsync(V24_Permissions_LicenseAlias.UpSql);
            Assert.Equal(permissionCount, await db.Permissions.CountAsync(p => p.TenantId == tenant.Id));
            Assert.Equal(grantCount, await db.RolePermissions.CountAsync(rp => rp.TenantId == tenant.Id));
        }
        finally
        {
            NpgsqlConnection.ClearAllPools();
            await ExecuteMaintenanceAsync(maintenance, $"DROP DATABASE IF EXISTS \"{database}\" WITH (FORCE)");
        }
    }

    private static async Task<List<string>> GrantsAsync(AppDbContext db, Guid tenantId, string roleCode)
    {
        var grants = await (
            from rp in db.RolePermissions.AsNoTracking()
            join r in db.Roles.AsNoTracking() on rp.RoleId equals r.Id
            join p in db.Permissions.AsNoTracking() on rp.PermissionId equals p.Id
            where rp.TenantId == tenantId && r.Code == roleCode
            select p.Code).ToListAsync();
        grants.Sort(StringComparer.Ordinal);
        return grants;
    }

    private static async Task ExecuteMaintenanceAsync(string maintenance, string sql)
    {
        await using var connection = new NpgsqlConnection(maintenance);
        await connection.OpenAsync();
        await using var command = connection.CreateCommand();
        command.CommandText = sql;
        await command.ExecuteNonQueryAsync();
    }
}
