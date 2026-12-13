using Miautrix.Mail.Persistence;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Miautrix.Mail.IntegrationTests.Api;

public sealed class PermissionMigrationParityTests
{
    private static readonly string[] OwnerPermissions =
    [
        "mailbox.create", "mailbox.read", "mailbox.update", "mailbox.delete", "queue.retry",
        "queue.view", "queue.purge", "domain.add", "domain.delete", "domain.verify", "domain.view",
        "domain.manage", "user.invite", "user.manage", "user.view", "audit.read", "audit.view",
        "licence.manage", "license.manage", "rule.manage", "rule.view", "alias.view", "alias.manage",
        "sieve.edit", "antispam.manage", "backup.create", "backup.restore", "system.view",
        "system.configure", "quarantine.view", "quarantine.manage", "user.mfa.reset", "user.device.revoke"
    ];

    private static readonly string[] AdminPermissions =
    [
        "mailbox.read", "mailbox.update", "mailbox.create", "mailbox.delete", "user.view", "user.invite",
        "user.manage", "domain.view", "queue.view", "queue.retry", "audit.view", "quarantine.view",
        "quarantine.manage", "rule.view", "rule.manage", "alias.view", "alias.manage", "sieve.edit",
        "system.view", "user.mfa.reset", "user.device.revoke"
    ];

    [Fact]
    public async Task Migrations_backfill_owner_and_admin_permissions_without_running_the_seeder()
    {
        var source = Environment.GetEnvironmentVariable("MIAUTRIX_DB_CONNECTION")
            ?? throw new InvalidOperationException("MIAUTRIX_DB_CONNECTION is required.");
        var sourceBuilder = new NpgsqlConnectionStringBuilder(source);
        Assert.DoesNotContain("-pro", sourceBuilder.Database, StringComparison.OrdinalIgnoreCase);

        var databaseName = $"miautrix_test_permissions_{Guid.NewGuid():N}";
        var adminBuilder = new NpgsqlConnectionStringBuilder(source)
        {
            Database = "postgres",
            Pooling = false
        };
        await using (var admin = new NpgsqlConnection(adminBuilder.ConnectionString))
        {
            await admin.OpenAsync();
            await using var create = admin.CreateCommand();
            create.CommandText = $"CREATE DATABASE \"{databaseName}\"";
            await create.ExecuteNonQueryAsync();
        }

        try
        {
            var testBuilder = new NpgsqlConnectionStringBuilder(source)
            {
                Database = databaseName,
                Pooling = false
            };
            var options = new DbContextOptionsBuilder<AppDbContext>()
                .UseNpgsql(testBuilder.ConnectionString)
                .Options;
            await using var db = new AppDbContext(options);
            await db.Database.MigrateAsync("20260918021252_InitialCreate");

            var tenantId = Guid.NewGuid();
            var now = DateTimeOffset.UtcNow;
            await db.Database.ExecuteSqlInterpolatedAsync($"""
                INSERT INTO tenants (id, slug, created_at, updated_at)
                VALUES ({tenantId}, {"permission-parity"}, {now}, {now});
                INSERT INTO roles (id, tenant_id, created_at, updated_at)
                VALUES ({Guid.NewGuid()}, {tenantId}, {now}, {now}),
                       ({Guid.NewGuid()}, {tenantId}, {now}, {now}),
                       ({Guid.NewGuid()}, {tenantId}, {now}, {now}),
                       ({Guid.NewGuid()}, {tenantId}, {now}, {now});
                """);

            await db.Database.MigrateAsync("20260918030618_AddCatalogFields");
            await db.Database.ExecuteSqlInterpolatedAsync($"""
                UPDATE roles SET code = 'owner', name = 'Owner'
                WHERE tenant_id = {tenantId} AND id = (
                    SELECT id FROM roles WHERE tenant_id = {tenantId} ORDER BY id LIMIT 1);
                UPDATE roles SET code = 'admin', name = 'Admin'
                WHERE tenant_id = {tenantId} AND id = (
                    SELECT id FROM roles WHERE tenant_id = {tenantId} AND code IS NULL ORDER BY id OFFSET 0 LIMIT 1);
                UPDATE roles SET code = 'operator', name = 'Operator'
                WHERE tenant_id = {tenantId} AND id = (
                    SELECT id FROM roles WHERE tenant_id = {tenantId} AND code IS NULL ORDER BY id OFFSET 0 LIMIT 1);
                UPDATE roles SET code = 'member', name = 'Member'
                WHERE tenant_id = {tenantId} AND id = (
                    SELECT id FROM roles WHERE tenant_id = {tenantId} AND code IS NULL ORDER BY id OFFSET 0 LIMIT 1);
                """);

            await db.Database.MigrateAsync("20261128150000_V24_Aliases_Mailbox");
            Assert.False(await HasPermissionAsync(db, tenantId, "owner", "license.manage"));
            await db.Database.MigrateAsync();

            Assert.Subset(OwnerPermissions.ToHashSet(StringComparer.Ordinal),
                await GrantedPermissionsAsync(db, tenantId, "owner"));
            Assert.Subset(AdminPermissions.ToHashSet(StringComparer.Ordinal),
                await GrantedPermissionsAsync(db, tenantId, "admin"));
        }
        finally
        {
            await using var admin = new NpgsqlConnection(adminBuilder.ConnectionString);
            await admin.OpenAsync();
            await using var drop = admin.CreateCommand();
            drop.CommandText = $"DROP DATABASE IF EXISTS \"{databaseName}\" WITH (FORCE)";
            await drop.ExecuteNonQueryAsync();
        }
    }

    private static async Task<bool> HasPermissionAsync(AppDbContext db, Guid tenantId, string role, string code) =>
        (await GrantedPermissionsAsync(db, tenantId, role)).Contains(code);

    private static async Task<HashSet<string>> GrantedPermissionsAsync(AppDbContext db, Guid tenantId, string role) =>
        (await db.Database.SqlQuery<string>($"""
            SELECT p.code AS "Value"
              FROM role_permissions rp
              JOIN roles r ON r.id = rp.role_id AND r.tenant_id = rp.tenant_id
              JOIN permissions p ON p.id = rp.permission_id AND p.tenant_id = rp.tenant_id
             WHERE rp.tenant_id = {tenantId} AND r.code = {role}
            """).ToListAsync()).ToHashSet(StringComparer.Ordinal);
}
