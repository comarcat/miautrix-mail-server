using System.Net.Http.Headers;
using System.Text.Json;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.IntegrationTests.Calendar;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;

namespace Miautrix.Mail.IntegrationTests.Api;

public sealed class AdminReportsApiTests(WebApplicationFactory<Miautrix.Mail.Web.Program> factory)
    : IClassFixture<WebApplicationFactory<Miautrix.Mail.Web.Program>>
{
    [Fact]
    public async Task Reports_are_range_filtered_tenant_scoped_and_export_csv_columns()
    {
        var tenantId = Guid.NewGuid();
        var otherTenantId = Guid.NewGuid();
        var user = CalendarTestHelpers.NewUser();
        var otherUser = CalendarTestHelpers.NewUser();
        await CalendarTestHelpers.SeedTenantAsync(tenantId, "admin", [user], "audit.view", "system.view");
        await CalendarTestHelpers.SeedTenantAsync(otherTenantId, "admin", [otherUser], "audit.view", "system.view");
        await SeedIdentityDataAsync(tenantId);
        // Use one captured clock and keep the fixtures well inside their windows. Separate
        // UtcNow calls made the 7d boundary depend on setup duration and suite load.
        var fixtureNow = DateTimeOffset.UtcNow;
        await SeedReportDataAsync(tenantId, 3, fixtureNow.AddHours(-1));
        await SeedReportDataAsync(tenantId, 4, fixtureNow.AddDays(-6));
        await SeedReportDataAsync(otherTenantId, 9, fixtureNow.AddHours(-1));
        var session = TestSessionHelper.CreateSession(tenantId, user.Id);
        var otherSession = TestSessionHelper.CreateSession(otherTenantId, otherUser.Id);

        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session);
        using var versionResponse = await client.GetAsync("/api/v1/system/version");
        versionResponse.EnsureSuccessStatusCode();
        using var versionDocument = JsonDocument.Parse(await versionResponse.Content.ReadAsStringAsync());
        Assert.Equal("dev", versionDocument.RootElement.GetProperty("data").GetProperty("version").GetString());

        using var identityResponse = await client.GetAsync("/api/v1/admin/identity/status");
        identityResponse.EnsureSuccessStatusCode();
        using var identityDocument = JsonDocument.Parse(await identityResponse.Content.ReadAsStringAsync());
        var identity = identityDocument.RootElement.GetProperty("data");
        Assert.Equal(1, identity.GetProperty("local_accounts").GetInt32());
        Assert.Equal(1, identity.GetProperty("mfa_enforced_domains").GetInt32());
        Assert.Equal(JsonValueKind.Null, identity.GetProperty("users_with_mfa").ValueKind);
        Assert.Equal(1, identity.GetProperty("app_passwords").GetInt32());
        Assert.Equal("not_available", identity.GetProperty("external_providers").GetString());

        using var systemResponse = await client.GetAsync("/api/v1/system/info");
        systemResponse.EnsureSuccessStatusCode();
        using var systemDocument = JsonDocument.Parse(await systemResponse.Content.ReadAsStringAsync());
        var system = systemDocument.RootElement.GetProperty("data");
        Assert.Equal("dev", system.GetProperty("version").GetString());
        Assert.True(system.GetProperty("uptime_seconds").GetInt64() >= 0);
        Assert.False(system.TryGetProperty("active_workers", out _));
        Assert.True(system.TryGetProperty("cpu_cores", out _));

        using var response = await client.GetAsync("/api/v1/admin/reports/summary?range=7d");
        response.EnsureSuccessStatusCode();
        using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var totals = document.RootElement.GetProperty("data").GetProperty("totals");
        Assert.Equal(2, totals.GetProperty("inbound").GetInt32());
        Assert.Equal(6, totals.GetProperty("outbound").GetInt32());
        Assert.Equal(4, totals.GetProperty("delivered").GetInt32());
        Assert.Equal(2, totals.GetProperty("deferred").GetInt32());
        Assert.Equal(2, totals.GetProperty("bounced").GetInt32());
        Assert.Equal(2, totals.GetProperty("spam").GetInt32());
        Assert.Equal(2, totals.GetProperty("quarantined").GetInt32());

        using var recent = await client.GetAsync("/api/v1/admin/reports/summary?range=24h");
        using var recentDocument = JsonDocument.Parse(await recent.Content.ReadAsStringAsync());
        Assert.Equal(1, recentDocument.RootElement.GetProperty("data").GetProperty("totals").GetProperty("inbound").GetInt32());

        using var csvResponse = await client.GetAsync("/api/v1/admin/reports/export?range=7d&format=csv");
        var csv = await csvResponse.Content.ReadAsStringAsync();
        Assert.Equal("record_type,day,inbound,outbound,delivered,deferred,bounced,rejected,spam,quarantined", csv.Split("\r\n")[0]);

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", otherSession);
        using var otherResponse = await client.GetAsync("/api/v1/admin/reports/summary?range=7d");
        using var otherDocument = JsonDocument.Parse(await otherResponse.Content.ReadAsStringAsync());
        Assert.Equal(1, otherDocument.RootElement.GetProperty("data").GetProperty("totals").GetProperty("inbound").GetInt32());
    }

    private static async Task SeedReportDataAsync(Guid tenantId, int marker, DateTimeOffset createdAt)
    {
        await using var db = CalendarTestHelpers.CreateContext();
        await InsertQueueItemAsync(db, tenantId, QueueDirection.Inbound, "Delivered", 1, createdAt);
        await InsertQueueItemAsync(db, tenantId, QueueDirection.Outbound, "Delivered", 1, createdAt);
        await InsertQueueItemAsync(db, tenantId, QueueDirection.Outbound, "Pending", 1, createdAt);
        await InsertQueueItemAsync(db, tenantId, QueueDirection.Outbound, "DeadLetter", 3, createdAt);
        db.SpamVerdicts.Add(new SpamVerdict
        {
            TenantId = tenantId,
            Sender = $"spam{marker}@test.local",
            Recipient = "user@test.local",
            IsSpam = true,
            CreatedAt = createdAt
        });
        db.Quarantine.Add(new QuarantineItem
        {
            TenantId = tenantId,
            Sender = $"spam{marker}@test.local",
            Recipient = "user@test.local",
            RawMessage = string.Empty,
            QuarantinedAt = createdAt,
            CreatedAt = createdAt
        });
        await db.SaveChangesAsync();
    }

    private static async Task SeedIdentityDataAsync(Guid tenantId)
    {
        await using var db = CalendarTestHelpers.CreateContext();
        var domain = await db.Domains.SingleAsync(item => item.TenantId == tenantId);
        domain.MfaEnforced = true;
        db.ApplicationPasswords.Add(new ApplicationPassword { TenantId = tenantId });
        await db.SaveChangesAsync();
    }

    private static Task<int> InsertQueueItemAsync(
        AppDbContext db, Guid tenantId, QueueDirection direction, string status, int attempts, DateTimeOffset createdAt)
    {
        // Keep the pending report fixture out of any background sender's due window so the
        // test result depends only on its seeded CreatedAt values.
        var nextAttemptAt = status == "Pending" ? DateTimeOffset.UtcNow.AddDays(30) : createdAt;
        return db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO smtp_queue (id, tenant_id, created_at, updated_at, direction, sender, recipient, raw_message,
                status, attempts, next_attempt_at, last_attempt_at)
            VALUES ({Guid.NewGuid()}, {tenantId}, {createdAt}, {createdAt}, {direction.ToString()}, 'sender@test.local',
                'recipient@test.local', '', {status}, {attempts}, {nextAttemptAt}, {createdAt})
            """);
    }
}
