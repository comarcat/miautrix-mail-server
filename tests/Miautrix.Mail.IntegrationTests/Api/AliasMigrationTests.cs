using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Miautrix.Mail.Domain;
using Miautrix.Mail.IntegrationTests.Calendar;
using Miautrix.Mail.Persistence;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Miautrix.Mail.IntegrationTests.Api;

[Trait("Category", "Aliases")]
public sealed class AliasMigrationTests
{
    [Fact]
    public async Task Legacy_duplicates_are_resolved_deterministically_without_deleting_rows_and_migration_is_repeatable()
    {
        const string migrationId = "20261128150000_V24_Aliases_Mailbox";
        await using var db = CalendarTestHelpers.CreateContext();
        if ((await db.Database.GetAppliedMigrationsAsync()).Contains(migrationId))
        {
            return;
        }

        var firstTenantId = Guid.NewGuid();
        var secondTenantId = Guid.NewGuid();
        var firstDomainId = Guid.NewGuid();
        var secondDomainId = Guid.NewGuid();
        var firstMailboxId = Guid.NewGuid();
        var secondMailboxId = Guid.NewGuid();
        var thirdMailboxId = Guid.NewGuid();
        var now = DateTimeOffset.UtcNow;
        var firstTarget = $"first-{Guid.NewGuid():N}@x";
        var secondTarget = $"second-{Guid.NewGuid():N}@x";
        var thirdTarget = $"third-{Guid.NewGuid():N}@x";
        var earliestAliasId = Guid.NewGuid();
        var sameTenantDuplicateId = Guid.NewGuid();
        var otherTenantDuplicateId = Guid.NewGuid();
        var unmatchedAliasId = Guid.NewGuid();

        db.Tenants.AddRange(
            new Tenant { Id = firstTenantId, Slug = $"alias-migration-{Guid.NewGuid():N}", CreatedAt = now, UpdatedAt = now },
            new Tenant { Id = secondTenantId, Slug = $"alias-migration-{Guid.NewGuid():N}", CreatedAt = now, UpdatedAt = now });
        db.Domains.AddRange(
            new Miautrix.Mail.Domain.Domain
            {
                Id = firstDomainId,
                TenantId = firstTenantId,
                Name = "x",
                IsVerified = true,
                CreatedAt = now,
                UpdatedAt = now
            },
            new Miautrix.Mail.Domain.Domain
            {
                Id = secondDomainId,
                TenantId = secondTenantId,
                Name = "x",
                IsVerified = true,
                CreatedAt = now,
                UpdatedAt = now
            });
        db.Mailboxes.AddRange(
            LegacyMailbox(firstMailboxId, firstTenantId, firstDomainId, firstTarget, now),
            LegacyMailbox(secondMailboxId, firstTenantId, firstDomainId, secondTarget, now),
            LegacyMailbox(thirdMailboxId, secondTenantId, secondDomainId, thirdTarget, now));
        await db.SaveChangesAsync();

        await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO aliases (id, tenant_id, created_at, updated_at, address, target_address)
            VALUES ({earliestAliasId}, {firstTenantId}, {now.AddDays(-2)}, {now}, {"Sales@x"}, {firstTarget}),
                   ({sameTenantDuplicateId}, {firstTenantId}, {now.AddDays(-1)}, {now}, {"sales@x"}, {secondTarget}),
                   ({otherTenantDuplicateId}, {secondTenantId}, {now}, {now}, {"sAlEs@x"}, {thirdTarget}),
                   ({unmatchedAliasId}, {firstTenantId}, {now}, {now}, {"missing@x"}, {"absent@x"})
            """);

        await db.Database.MigrateAsync();
        await db.Database.MigrateAsync();

        var duplicateRows = await ReadDuplicateRowsAsync(db, "sales@x");
        Assert.Equal(3, duplicateRows.Count);
        Assert.Single(duplicateRows, row => row.IsEnabled);
        Assert.Contains(duplicateRows, row => row.Id == earliestAliasId && row.IsEnabled);
        Assert.Contains(duplicateRows, row => row.Id == sameTenantDuplicateId && !row.IsEnabled);
        Assert.Contains(duplicateRows, row => row.Id == otherTenantDuplicateId && !row.IsEnabled);
        Assert.Equal(4, await CountAliasesAsync(db, earliestAliasId, sameTenantDuplicateId, otherTenantDuplicateId, unmatchedAliasId));

        var unmatched = await ReadAliasAsync(db, unmatchedAliasId);
        Assert.Null(unmatched.MailboxId);
        Assert.False(unmatched.IsEnabled);
    }

    private static Mailbox LegacyMailbox(Guid id, Guid tenantId, Guid domainId, string address, DateTimeOffset now) => new()
    {
        Id = id,
        TenantId = tenantId,
        DomainId = domainId,
        Address = address,
        Name = "Migration target",
        IsActive = true,
        CreatedAt = now,
        UpdatedAt = now
    };

    private static async Task<List<AliasState>> ReadDuplicateRowsAsync(AppDbContext db, string address)
    {
        return await db.Database.SqlQuery<AliasState>($"""
            SELECT id AS "Id", mailbox_id AS "MailboxId", is_enabled AS "IsEnabled"
              FROM aliases
             WHERE lower(address) = lower({address})
            """).ToListAsync();
    }

    private static async Task<AliasState> ReadAliasAsync(AppDbContext db, Guid id) =>
        await db.Database.SqlQuery<AliasState>($"""
            SELECT id AS "Id", mailbox_id AS "MailboxId", is_enabled AS "IsEnabled"
              FROM aliases
             WHERE id = {id}
            """).SingleAsync();

    private static async Task<int> CountAliasesAsync(AppDbContext db, params Guid[] ids) =>
        await db.Database.SqlQuery<int>($"""
            SELECT count(*) AS "Value" FROM aliases WHERE id = ANY({ids})
            """).SingleAsync();

    private sealed record AliasState(Guid Id, Guid? MailboxId, bool IsEnabled);
}
