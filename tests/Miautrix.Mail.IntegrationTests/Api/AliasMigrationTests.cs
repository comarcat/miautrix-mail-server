using System;
using System.Data.Common;
using System.Threading.Tasks;
using Miautrix.Mail.Domain;
using Miautrix.Mail.IntegrationTests.Calendar;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Miautrix.Mail.IntegrationTests.Api;

[Trait("Category", "Aliases")]
public sealed class AliasMigrationTests
{
    [Fact]
    public async Task Legacy_alias_targets_are_backfilled_and_unmatched_rows_are_disabled()
    {
        const string migrationId = "20261128150000_V24_Aliases_Mailbox";
        await using var db = CalendarTestHelpers.CreateContext();
        if ((await db.Database.GetAppliedMigrationsAsync()).Contains(migrationId))
        {
            return;
        }

        var tenantId = Guid.NewGuid();
        var domainId = Guid.NewGuid();
        var mailboxId = Guid.NewGuid();
        var now = DateTimeOffset.UtcNow;
        var target = $"target-{Guid.NewGuid():N}@aliases-migration.test";
        var matchingAliasId = Guid.NewGuid();
        var unmatchedAliasId = Guid.NewGuid();
        db.Tenants.Add(new Tenant { Id = tenantId, Slug = $"alias-migration-{Guid.NewGuid():N}", CreatedAt = now, UpdatedAt = now });
        db.Domains.Add(new Miautrix.Mail.Domain.Domain
        {
            Id = domainId,
            TenantId = tenantId,
            Name = "aliases-migration.test",
            IsVerified = true,
            CreatedAt = now,
            UpdatedAt = now
        });
        db.Mailboxes.Add(new Mailbox
        {
            Id = mailboxId,
            TenantId = tenantId,
            DomainId = domainId,
            Address = target,
            Name = "Backfill target",
            IsActive = true,
            CreatedAt = now,
            UpdatedAt = now
        });
        await db.SaveChangesAsync();

        await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO aliases (id, tenant_id, created_at, updated_at, address, target_address)
            VALUES ({matchingAliasId}, {tenantId}, {now}, {now}, {"matched@aliases-migration.test"}, {target}),
                   ({unmatchedAliasId}, {tenantId}, {now}, {now}, {"missing@aliases-migration.test"}, {"absent@aliases-migration.test"})
            """);

        await db.Database.MigrateAsync();
        await using var command = db.Database.GetDbConnection().CreateCommand();
        command.CommandText = "SELECT mailbox_id, is_enabled FROM aliases WHERE id = @id";
        var parameter = command.CreateParameter();
        parameter.ParameterName = "id";
        parameter.Value = matchingAliasId;
        command.Parameters.Add(parameter);
        if (command.Connection!.State != System.Data.ConnectionState.Open)
        {
            await command.Connection.OpenAsync();
        }
        await using var matched = await command.ExecuteReaderAsync();
        Assert.True(await matched.ReadAsync());
        Assert.Equal(mailboxId, matched.GetGuid(0));
        Assert.True(matched.GetBoolean(1));
        await matched.DisposeAsync();

        parameter.Value = unmatchedAliasId;
        await using var unmatched = await command.ExecuteReaderAsync();
        Assert.True(await unmatched.ReadAsync());
        Assert.True(unmatched.IsDBNull(0));
        Assert.False(unmatched.GetBoolean(1));
    }
}
