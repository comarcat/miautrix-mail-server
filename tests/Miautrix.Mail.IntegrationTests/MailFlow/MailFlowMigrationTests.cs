using Miautrix.Mail.Domain;
using Miautrix.Mail.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql;
using System.Text.Json;

namespace Miautrix.Mail.IntegrationTests.MailFlow;

public sealed class MailFlowMigrationTests
{
    [Fact]
    public async Task Migration_converts_legacy_rules_and_disables_quarantine_block_rules()
    {
        var maintenance = Environment.GetEnvironmentVariable("MIAUTRIX_TEST_SERVER_CONNECTION")
            ?? throw new InvalidOperationException("MIAUTRIX_TEST_SERVER_CONNECTION is required for throwaway migration tests.");
        var maintenanceBuilder = new NpgsqlConnectionStringBuilder(maintenance);
        var maintenanceDatabase = maintenanceBuilder.Database ?? string.Empty;
        if (!maintenanceDatabase.Equals("postgres", StringComparison.OrdinalIgnoreCase) || maintenanceDatabase.Contains("-pro", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Migration tests require the non-production postgres maintenance database.");

        var database = "miautrix_test_mailflow_" + Guid.NewGuid().ToString("N");
        await using (var connection = new NpgsqlConnection(maintenance))
        {
            await connection.OpenAsync();
            await using var create = connection.CreateCommand();
            create.CommandText = $"CREATE DATABASE \"{database}\"";
            await create.ExecuteNonQueryAsync();
        }

        try
        {
            var databaseBuilder = new NpgsqlConnectionStringBuilder(maintenance) { Database = database };
            var options = new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(databaseBuilder.ConnectionString).Options;
            await using var db = new AppDbContext(options);
            await db.Database.MigrateAsync();
            var migrator = db.GetService<IMigrator>();
            await migrator.MigrateAsync("20261125162110_V22_ApiAuth_Sessions");

            var tenant = new Tenant { Slug = "mailflow-migration-" + Guid.NewGuid().ToString("N") };
            db.Tenants.Add(tenant);
            await db.SaveChangesAsync();

            var ordinary = Guid.NewGuid();
            var block = Guid.NewGuid();
            await db.Database.ExecuteSqlInterpolatedAsync($$"""
                INSERT INTO mail_flow_rules (id, tenant_id, name, priority, is_enabled, conditions_json, actions_json, created_at, updated_at)
                VALUES ({{ordinary}}, {{tenant.Id}}, {{"Legacy domain condition"}}, {{1}}, {{true}},
                    {{"[{\"Field\":\"Sender\",\"Operator\":\"EndsWith\",\"Value\":\"@example.org\"}]"}},
                    {{"[{\"ActionType\":\"Quarantine\",\"Parameter\":null}]"}}, now(), now()),
                       ({{block}}, {{tenant.Id}}, {{"Block sender domain: example.org"}}, {{2}}, {{true}},
                    {{"[{\"Field\":\"Sender\",\"Operator\":\"EndsWith\",\"Value\":\"@example.org\"}]"}},
                    {{"[{\"ActionType\":\"Reject\",\"Parameter\":\"Blocked\"}]"}}, now(), now());
                """);

            await migrator.MigrateAsync();
            var migrated = await db.MailFlowRules.AsNoTracking().Where(rule => rule.TenantId == tenant.Id).ToDictionaryAsync(rule => rule.Id);
            var convertedCondition = JsonDocument.Parse(migrated[ordinary].ConditionsJson).RootElement[0];
            Assert.Equal("sender_domain", convertedCondition.GetProperty("field").GetString());
            Assert.Equal("equals", convertedCondition.GetProperty("operator").GetString());
            Assert.Equal("example.org", convertedCondition.GetProperty("value").GetString());
            Assert.True(migrated[ordinary].IsEnabled);
            Assert.Equal(1, migrated[ordinary].SchemaVersion);
            Assert.False(migrated[block].IsEnabled);
            Assert.True(migrated[block].PendingReview);
            Assert.Equal(1, migrated[block].SchemaVersion);
        }
        finally
        {
            NpgsqlConnection.ClearAllPools();
            await using var connection = new NpgsqlConnection(maintenance);
            await connection.OpenAsync();
            await using var drop = connection.CreateCommand();
            drop.CommandText = $"DROP DATABASE IF EXISTS \"{database}\" WITH (FORCE)";
            await drop.ExecuteNonQueryAsync();
        }
    }
}
