using Miautrix.Mail.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Miautrix.Mail.IntegrationTests.Api;

public sealed class LegacyLicenseMigrationTests
{
    [Fact]
    public async Task Legacy_license_drop_is_repeatable_and_keeps_v24_installation_licensing_tables()
    {
        var connectionString = Environment.GetEnvironmentVariable("MIAUTRIX_DB_CONNECTION")
            ?? throw new InvalidOperationException("MIAUTRIX_DB_CONNECTION is required.");
        var options = new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(connectionString).Options;
        await using var db = new AppDbContext(options);
        await using var transaction = await db.Database.BeginTransactionAsync();

        const string dropSql = """
            DROP TABLE IF EXISTS license_activations;
            DROP TABLE IF EXISTS license_entitlements;
            DROP TABLE IF EXISTS license_usage;
            DROP TABLE IF EXISTS license_events;
            DROP TABLE IF EXISTS licenses;
            """;
        await db.Database.ExecuteSqlRawAsync(dropSql);
        await db.Database.ExecuteSqlRawAsync(dropSql);

        var installationTablesRemain = await db.Database.SqlQuery<bool>($"""
            SELECT to_regclass('installation_licenses') IS NOT NULL
               AND to_regclass('installation_license_events') IS NOT NULL AS "Value"
            """).SingleAsync();

        Assert.True(installationTablesRemain);
        Assert.Contains("20261129100000_V25_Contract_LegacyLicenses",
            await db.Database.GetAppliedMigrationsAsync());
        await transaction.RollbackAsync();
    }
}
