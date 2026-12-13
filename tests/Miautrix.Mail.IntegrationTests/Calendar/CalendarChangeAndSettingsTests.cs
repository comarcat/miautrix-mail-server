using System.Net;
using System.Text.Json;
using Miautrix.Mail.Application.Mail;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Identity;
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

    [Fact]
    public async Task Attendee_add_update_and_remove_each_bump_etag_once()
    {
        var tenantId = Guid.NewGuid(); var owner = CalendarTestHelpers.NewUser(); var guest = CalendarTestHelpers.NewUser();
        await CalendarTestHelpers.SeedTenantAsync(tenantId, "member", new[] { owner, guest });
        try
        {
            await CalendarTestHelpers.SeedMailboxAsync(tenantId, owner.Email);
            var eventId = await CalendarTestHelpers.SeedEventAsync(tenantId, owner.Id, "Attendee changes", DateTimeOffset.UtcNow.AddDays(3), DateTimeOffset.UtcNow.AddDays(3).AddHours(1));
            var initialCount = await CountChangesAsync(tenantId, owner.Id, eventId);
            var etag = await ReadEtagAsync(tenantId, eventId);
            var attendee = new CalendarEventAttendee { TenantId = tenantId, EventId = eventId, Email = guest.Email, IsExternal = true };
            await using (var db = CalendarTestHelpers.CreateContext())
            {
                db.CalendarEventAttendees.Add(attendee);
                await db.SaveChangesAsync();
            }
            var count = await CountChangesAsync(tenantId, owner.Id, eventId);
            Assert.Equal(initialCount + 1, count);
            Assert.NotEqual(etag, await ReadEtagAsync(tenantId, eventId));

            etag = await ReadEtagAsync(tenantId, eventId);
            await using (var db = CalendarTestHelpers.CreateContext())
            {
                var row = await db.CalendarEventAttendees.SingleAsync(a => a.TenantId == tenantId && a.EventId == eventId && a.Email == guest.Email);
                row.ResponseStatus = "accepted";
                await db.SaveChangesAsync();
            }
            Assert.Equal(count + 1, await CountChangesAsync(tenantId, owner.Id, eventId));
            Assert.NotEqual(etag, await ReadEtagAsync(tenantId, eventId));

            count = await CountChangesAsync(tenantId, owner.Id, eventId);
            etag = await ReadEtagAsync(tenantId, eventId);
            await using (var db = CalendarTestHelpers.CreateContext())
            {
                var row = await db.CalendarEventAttendees.SingleAsync(a => a.TenantId == tenantId && a.EventId == eventId && a.Email == guest.Email);
                db.CalendarEventAttendees.Remove(row);
                await db.SaveChangesAsync();
            }
            Assert.Equal(count + 1, await CountChangesAsync(tenantId, owner.Id, eventId));
            Assert.NotEqual(etag, await ReadEtagAsync(tenantId, eventId));

            await using (var db = CalendarTestHelpers.CreateContext())
            {
                db.CalendarEventAttendees.Add(new CalendarEventAttendee { TenantId = tenantId, EventId = eventId, Email = "resend@outside.test", IsExternal = true });
                await db.SaveChangesAsync();
            }
            count = await CountChangesAsync(tenantId, owner.Id, eventId);
            etag = await ReadEtagAsync(tenantId, eventId);
            using var invitationFactory = _factory.WithPublicBaseUrl();
            using var scope = invitationFactory.Services.CreateScope();
            Assert.True(await scope.ServiceProvider.GetRequiredService<ICalendarService>().ResendInvitationsAsync(tenantId, owner.Id, eventId));
            Assert.Equal(count + 1, await CountChangesAsync(tenantId, owner.Id, eventId));
            Assert.NotEqual(etag, await ReadEtagAsync(tenantId, eventId));
        }
        finally { await CalendarTestHelpers.CleanupTenantAsync(tenantId); }
    }

    [Fact]
    public async Task Token_rsvp_proposal_and_mirror_changes_log_once_with_shared_uid_and_mirror_tombstone()
    {
        var tenantId = Guid.NewGuid(); var organizer = CalendarTestHelpers.NewUser(); var attendee = CalendarTestHelpers.NewUser();
        await CalendarTestHelpers.SeedTenantAsync(tenantId, "member", new[] { organizer, attendee });
        try
        {
            await CalendarTestHelpers.SeedMailboxAsync(tenantId, organizer.Email);
            await CalendarTestHelpers.SeedMailboxAsync(tenantId, attendee.Email);
            var eventId = await CalendarTestHelpers.SeedEventAsync(tenantId, organizer.Id, "Shared UID", DateTimeOffset.UtcNow.AddDays(5), DateTimeOffset.UtcNow.AddDays(5).AddHours(1));
            var token = Guid.NewGuid().ToString("N") + Guid.NewGuid().ToString("N");
            var attendeeId = Guid.NewGuid();
            using var scope = _factory.Services.CreateScope();
            var sessions = scope.ServiceProvider.GetRequiredService<ISessionManager>();
            var service = scope.ServiceProvider.GetRequiredService<ICalendarService>();
            await using (var db = CalendarTestHelpers.CreateContext())
            {
                db.CalendarEventAttendees.Add(new CalendarEventAttendee
                {
                    Id = attendeeId, TenantId = tenantId, EventId = eventId, Email = attendee.Email, IsExternal = false,
                    TokenHash = sessions.HashToken(token), TokenExpiresAt = DateTimeOffset.UtcNow.AddDays(1)
                });
                await db.SaveChangesAsync();
            }

            var beforeEtag = await ReadEtagAsync(tenantId, eventId);
            var beforeCount = await CountChangesAsync(tenantId, organizer.Id, eventId);
            Assert.NotNull(await service.RespondToInvitationAsync(token, new CalendarRsvpRequest("accept")));
            Assert.Equal(beforeCount + 1, await CountChangesAsync(tenantId, organizer.Id, eventId));
            Assert.NotEqual(beforeEtag, await ReadEtagAsync(tenantId, eventId));

            await using var verifyMirror = CalendarTestHelpers.CreateContext();
            var source = await verifyMirror.CalendarEvents.SingleAsync(e => e.TenantId == tenantId && e.Id == eventId);
            var mirrorId = await verifyMirror.CalendarEventAttendees.Where(a => a.TenantId == tenantId && a.Id == attendeeId).Select(a => a.MirroredEventId).SingleAsync();
            Assert.NotNull(mirrorId);
            var mirror = await verifyMirror.CalendarEvents.SingleAsync(e => e.Id == mirrorId);
            Assert.Equal(source.Uid, mirror.Uid);
            Assert.Equal(1, await verifyMirror.CalendarChanges.CountAsync(c => c.TenantId == tenantId && c.OwnerUserId == attendee.Id && c.Uid == source.Uid && c.ChangeType == "upsert"));

            var mirrorEtag = mirror.Etag;
            Assert.NotNull(await service.RespondToInvitationAsync(token, new CalendarRsvpRequest("accept")));
            Assert.Equal(2, await verifyMirror.CalendarChanges.CountAsync(c => c.TenantId == tenantId && c.OwnerUserId == attendee.Id && c.Uid == source.Uid && c.ChangeType == "upsert"));
            await verifyMirror.Entry(mirror).ReloadAsync();
            Assert.NotEqual(mirrorEtag, mirror.Etag);

            beforeEtag = await ReadEtagAsync(tenantId, eventId);
            beforeCount = await CountChangesAsync(tenantId, organizer.Id, eventId);
            Assert.NotNull(await service.RespondToInvitationAsync(token, new CalendarRsvpRequest("decline")));
            Assert.Equal(beforeCount + 1, await CountChangesAsync(tenantId, organizer.Id, eventId));
            Assert.NotEqual(beforeEtag, await ReadEtagAsync(tenantId, eventId));
            await using (var db = CalendarTestHelpers.CreateContext())
            {
                var tombstonedMirror = await db.CalendarEvents.IgnoreQueryFilters().SingleAsync(e => e.TenantId == tenantId && e.Id == mirrorId);
                Assert.NotNull(tombstonedMirror.DeletedAt);
                Assert.Equal(1, await db.CalendarChanges.CountAsync(c => c.TenantId == tenantId && c.OwnerUserId == attendee.Id && c.Uid == source.Uid && c.ChangeType == "delete"));
            }

            var proposalStart = DateTimeOffset.UtcNow.AddDays(7);
            beforeEtag = await ReadEtagAsync(tenantId, eventId);
            beforeCount = await CountChangesAsync(tenantId, organizer.Id, eventId);
            Assert.NotNull(await service.RespondToInvitationAsync(token, new CalendarRsvpRequest("reschedule", proposalStart, proposalStart.AddHours(1), "Please move it")));
            Assert.Equal(beforeCount + 1, await CountChangesAsync(tenantId, organizer.Id, eventId));
            Assert.NotEqual(beforeEtag, await ReadEtagAsync(tenantId, eventId));
            beforeEtag = await ReadEtagAsync(tenantId, eventId);
            beforeCount = await CountChangesAsync(tenantId, organizer.Id, eventId);
            Assert.NotNull(await service.ResolveRescheduleProposalAsync(token, "accept"));
            Assert.Equal(beforeCount + 1, await CountChangesAsync(tenantId, organizer.Id, eventId));
            Assert.NotEqual(beforeEtag, await ReadEtagAsync(tenantId, eventId));

            var apiEventId = await CalendarTestHelpers.SeedEventAsync(tenantId, organizer.Id, "API RSVP", DateTimeOffset.UtcNow.AddDays(9), DateTimeOffset.UtcNow.AddDays(9).AddHours(1));
            await using (var db = CalendarTestHelpers.CreateContext())
            {
                db.CalendarEventAttendees.Add(new CalendarEventAttendee { TenantId = tenantId, EventId = apiEventId, Email = attendee.Email, IsExternal = false });
                await db.SaveChangesAsync();
            }
            beforeEtag = await ReadEtagAsync(tenantId, apiEventId);
            beforeCount = await CountChangesAsync(tenantId, organizer.Id, apiEventId);
            Assert.NotNull(await service.RespondToEventAsync(tenantId, attendee.Id, apiEventId, new CalendarRsvpRequest("accept")));
            Assert.Equal(beforeCount + 1, await CountChangesAsync(tenantId, organizer.Id, apiEventId));
            Assert.NotEqual(beforeEtag, await ReadEtagAsync(tenantId, apiEventId));
            await using (var db = CalendarTestHelpers.CreateContext())
            {
                var uid = await db.CalendarEvents.Where(e => e.TenantId == tenantId && e.Id == apiEventId).Select(e => e.Uid).SingleAsync();
                var attendeeMirrorId = await db.CalendarEventAttendees.Where(a => a.TenantId == tenantId && a.EventId == apiEventId).Select(a => a.MirroredEventId).SingleAsync();
                var attendeeMirror = await db.CalendarEvents.SingleAsync(e => e.TenantId == tenantId && e.UserId == attendee.Id && e.Id == attendeeMirrorId);
                Assert.Equal(uid, attendeeMirror.Uid);
            }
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
