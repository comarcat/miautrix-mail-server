using System.Net;
using System.Text.Json;
using Miautrix.Mail.Application.Mail;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Security;
using Miautrix.Mail.Web;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Miautrix.Mail.IntegrationTests.Calendar;

public sealed class CalendarChangeAndSettingsTests : IClassFixture<WebApplicationFactory<Miautrix.Mail.Web.Program>>
{
    private readonly WebApplicationFactory<Miautrix.Mail.Web.Program> _factory;
    public CalendarChangeAndSettingsTests(WebApplicationFactory<Miautrix.Mail.Web.Program> factory) => _factory = factory;

    [Fact]
    public async Task Create_update_delete_write_one_change_each_and_refresh_etag()
    {
        var tenantId = Guid.NewGuid(); var owner = CalendarTestHelpers.NewUser();
        await CalendarTestHelpers.SeedTenantAsync(tenantId, "member", new[] { owner });
        try
        {
            await CalendarTestHelpers.SeedMailboxAsync(tenantId, owner.Email);
            using var client = _factory.CreateClient();
            var start = DateTimeOffset.UtcNow.AddDays(4);
            using var create = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Post, "/api/v1/calendar/events", tenantId, owner.Id, CalendarTestHelpers.EventRequest("Change log", start, start.AddHours(1), sendInvitations: false)));
            Assert.Equal(HttpStatusCode.Created, create.StatusCode);
            using var created = JsonDocument.Parse(await create.Content.ReadAsStringAsync());
            var eventId = created.RootElement.GetProperty("data").GetProperty("id").GetGuid();
            var etagBefore = await ReadEtagAsync(tenantId, eventId);
            Assert.Equal(1, await CountChangesAsync(tenantId, owner.Id, eventId));

            using var update = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Put, $"/api/v1/calendar/events/{eventId}", tenantId, owner.Id, CalendarTestHelpers.EventRequest("Changed", start.AddHours(1), start.AddHours(2), sendInvitations: false)));
            Assert.Equal(HttpStatusCode.OK, update.StatusCode);
            Assert.NotEqual(etagBefore, await ReadEtagAsync(tenantId, eventId));
            Assert.Equal(2, await CountChangesAsync(tenantId, owner.Id, eventId));

            using var delete = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Delete, $"/api/v1/calendar/events/{eventId}", tenantId, owner.Id));
            Assert.True(delete.IsSuccessStatusCode);
            await using var db = CalendarTestHelpers.CreateContext();
            var row = await db.CalendarEvents.IgnoreQueryFilters().SingleAsync(e => e.TenantId == tenantId && e.Id == eventId);
            Assert.NotNull(row.DeletedAt);
            Assert.Equal(3, await db.CalendarChanges.CountAsync(c => c.TenantId == tenantId && c.OwnerUserId == owner.Id && c.Uid == row.Uid));
            Assert.Equal("delete", await db.CalendarChanges.Where(c => c.TenantId == tenantId && c.OwnerUserId == owner.Id && c.Uid == row.Uid).OrderByDescending(c => c.Id).Select(c => c.ChangeType).FirstAsync());
        }
        finally { await CalendarTestHelpers.CleanupTenantAsync(tenantId); }
    }

    [Fact]
    public async Task Collection_settings_have_defaults_upsert_and_hide_other_users_and_read_only_delegate()
    {
        var tenantId = Guid.NewGuid(); var owner = CalendarTestHelpers.NewUser(); var other = CalendarTestHelpers.NewUser();
        await CalendarTestHelpers.SeedTenantAsync(tenantId, "member", new[] { owner, other });
        try
        {
            var ownerMailbox = await CalendarTestHelpers.SeedMailboxAsync(tenantId, owner.Email);
            await CalendarTestHelpers.SeedMailboxAsync(tenantId, other.Email);
            await using (var db = CalendarTestHelpers.CreateContext())
            {
                db.MailboxDelegates.Add(new MailboxDelegate { Id = Guid.NewGuid(), TenantId = tenantId, MailboxId = ownerMailbox, UserId = other.Id, AccessLevel = "read", CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow });
                await db.SaveChangesAsync();
            }
            using var scope = _factory.Services.CreateScope();
            var service = scope.ServiceProvider.GetRequiredService<ICalendarService>();
            var defaults = await service.GetCollectionSettingsAsync(tenantId, owner.Id, owner.Id, "default");
            Assert.Equal("Calendario", defaults.DisplayName); Assert.Equal("#3A78C2", defaults.Color);
            var saved = await service.UpsertCollectionSettingsAsync(tenantId, owner.Id, owner.Id, "default", "My Calendar", "#112233");
            Assert.Equal("My Calendar", saved.DisplayName); Assert.Equal("#112233", saved.Color);
            await Assert.ThrowsAsync<ResourceNotFoundException>(() => service.GetCollectionSettingsAsync(tenantId, other.Id, owner.Id, "default"));
            await Assert.ThrowsAsync<ResourceNotFoundException>(() => service.UpsertCollectionSettingsAsync(tenantId, other.Id, owner.Id, "default", "Nope", "#000000"));
        }
        finally { await CalendarTestHelpers.CleanupTenantAsync(tenantId); }
    }

    private static async Task<string> ReadEtagAsync(Guid tenantId, Guid eventId)
    {
        await using var db = CalendarTestHelpers.CreateContext();
        return await db.CalendarEvents.Where(e => e.TenantId == tenantId && e.Id == eventId).Select(e => e.Etag).SingleAsync();
    }
    private static async Task<int> CountChangesAsync(Guid tenantId, Guid ownerId, Guid eventId)
    {
        await using var db = CalendarTestHelpers.CreateContext();
        var uid = await db.CalendarEvents.Where(e => e.TenantId == tenantId && e.Id == eventId).IgnoreQueryFilters().Select(e => e.Uid).SingleAsync();
        return await db.CalendarChanges.CountAsync(c => c.TenantId == tenantId && c.OwnerUserId == ownerId && c.Uid == uid);
    }
}
