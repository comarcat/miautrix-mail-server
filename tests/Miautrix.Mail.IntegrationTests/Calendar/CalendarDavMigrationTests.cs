using Miautrix.Mail.Application.Mail;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Persistence.Migrations;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql;

namespace Miautrix.Mail.IntegrationTests.Calendar;

public sealed class CalendarDavMigrationTests
{
    [Fact]
    public async Task Migration_applies_on_empty_database()
    {
        var (maintenance, database) = await CreateDatabaseAsync();
        try
        {
            await using var db = Context(maintenance, database);
            await db.Database.MigrateAsync();
            Assert.Contains("20261213025927_V26_CalendarDavExpand", await db.Database.GetAppliedMigrationsAsync());
            Assert.True(await db.Database.CanConnectAsync());
        }
        finally { await DropAsync(maintenance, database); }
    }

    [Fact]
    public async Task Migration_backfills_current_uid_and_etag_and_is_idempotent()
    {
        var (maintenance, database) = await CreateDatabaseAsync();
        try
        {
            await using var db = Context(maintenance, database);
            var migrator = db.GetService<IMigrator>();
            await migrator.MigrateAsync("20261129120000_V25_Folders_Origin");
            var tenant = new Tenant { Slug = "dav-" + Guid.NewGuid().ToString("N") };
            var userId = Guid.NewGuid();
            var eventId = Guid.NewGuid();
            var mirrorUserId = Guid.NewGuid();
            var mirrorId = Guid.NewGuid();
            var attendeeId = Guid.NewGuid();
            await db.Tenants.AddAsync(tenant);
            await db.SaveChangesAsync();
            await db.Database.ExecuteSqlInterpolatedAsync($"INSERT INTO calendar_events(id,tenant_id,user_id,title,start_time,end_time,status,visibility,show_as,recurrence_interval,sequence,created_at,updated_at) VALUES ({eventId},{tenant.Id},{userId},'Existing',now(),now()+interval '1 hour','confirmed','private','busy',1,0,now(),now())");
            await db.Database.ExecuteSqlInterpolatedAsync($"INSERT INTO calendar_events(id,tenant_id,user_id,title,start_time,end_time,status,visibility,show_as,recurrence_interval,sequence,created_at,updated_at) VALUES ({mirrorId},{tenant.Id},{mirrorUserId},'Mirror',now(),now()+interval '1 hour','confirmed','private','busy',1,0,now(),now())");
            await db.Database.ExecuteSqlInterpolatedAsync($"INSERT INTO calendar_event_attendees(id,tenant_id,event_id,email,role,is_external,response_status,created_at,updated_at,mirrored_event_id) VALUES ({attendeeId},{tenant.Id},{eventId},'mirror@example.test','required',false,'accepted',now(),now(),{mirrorId})");
            await migrator.MigrateAsync();
            var result = await db.CalendarEvents.IgnoreQueryFilters().SingleAsync(x => x.Id == eventId);
            Assert.Equal(CalendarIcalBuilder.BuildUid(eventId), result.Uid);
            Assert.False(string.IsNullOrWhiteSpace(result.Etag));
            var mirror = await db.CalendarEvents.IgnoreQueryFilters().SingleAsync(x => x.Id == mirrorId);
            Assert.Equal(result.Uid, mirror.Uid);
            var originalEtag = result.Etag;

            // Simulate an insert from v2.5.2, whose EF model does not send the V26 columns.
            var rollbackEventId = Guid.NewGuid();
            await db.Database.ExecuteSqlInterpolatedAsync($"""
                INSERT INTO calendar_events(id, tenant_id, user_id, title, start_time, end_time, status, visibility,
                    show_as, recurrence_interval, sequence, created_at, updated_at)
                VALUES ({rollbackEventId}, {tenant.Id}, {Guid.NewGuid()}, 'Rollback insert', now(), now()+interval '1 hour',
                    'confirmed', 'private', 'busy', 1, 0, now(), now())
                """);
            var rollbackEvent = await db.CalendarEvents.IgnoreQueryFilters().SingleAsync(x => x.Id == rollbackEventId);
            Assert.Equal(CalendarIcalBuilder.BuildUid(rollbackEventId), rollbackEvent.Uid);
            Assert.False(string.IsNullOrWhiteSpace(rollbackEvent.Etag));

            await db.Database.ExecuteSqlRawAsync(V26_CalendarDavExpand.UpSql);
            db.ChangeTracker.Clear();
            var afterRerun = await db.CalendarEvents.IgnoreQueryFilters().SingleAsync(x => x.Id == eventId);
            Assert.Equal(originalEtag, afterRerun.Etag);
            Assert.Equal(CalendarIcalBuilder.BuildUid(eventId), afterRerun.Uid);
            Assert.Equal(afterRerun.Uid, (await db.CalendarEvents.IgnoreQueryFilters().SingleAsync(x => x.Id == mirrorId)).Uid);
            var rollbackEventAfterRerun = await db.CalendarEvents.IgnoreQueryFilters().SingleAsync(x => x.Id == rollbackEventId);
            Assert.Equal(CalendarIcalBuilder.BuildUid(rollbackEventId), rollbackEventAfterRerun.Uid);
            Assert.False(string.IsNullOrWhiteSpace(rollbackEventAfterRerun.Etag));
            Assert.Equal(1, await db.CalendarEvents.IgnoreQueryFilters().CountAsync(x => x.Id == eventId));
        }
        finally { await DropAsync(maintenance, database); }
    }

    private static async Task<(string Maintenance, string Database)> CreateDatabaseAsync()
    {
        var maintenance = Environment.GetEnvironmentVariable("MIAUTRIX_TEST_SERVER_CONNECTION") ?? throw new InvalidOperationException("MIAUTRIX_TEST_SERVER_CONNECTION is required.");
        if (!string.Equals(new NpgsqlConnectionStringBuilder(maintenance).Database, "postgres", StringComparison.OrdinalIgnoreCase)) throw new InvalidOperationException("Migration tests require the postgres maintenance database.");
        var database = "miautrix_v26c1_" + DateTime.UtcNow.ToString("yyyyMMddHHmm") + Guid.NewGuid().ToString("N")[..4];
        await using var conn = new NpgsqlConnection(maintenance); await conn.OpenAsync();
        await using var command = conn.CreateCommand(); command.CommandText = $"CREATE DATABASE \"{database}\""; await command.ExecuteNonQueryAsync();
        return (maintenance, database);
    }
    private static AppDbContext Context(string maintenance, string database) => new(new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(new NpgsqlConnectionStringBuilder(maintenance) { Database = database }.ConnectionString).Options);
    private static async Task DropAsync(string maintenance, string database)
    {
        NpgsqlConnection.ClearAllPools(); await using var conn = new NpgsqlConnection(maintenance); await conn.OpenAsync(); await using var command = conn.CreateCommand(); command.CommandText = $"DROP DATABASE IF EXISTS \"{database}\" WITH (FORCE)"; await command.ExecuteNonQueryAsync();
    }
}
