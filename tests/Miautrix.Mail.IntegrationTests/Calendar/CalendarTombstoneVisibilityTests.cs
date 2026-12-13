using System.Net;
using System.Text.Json;
using Miautrix.Mail.Application.Mail;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Identity;
using Miautrix.Mail.Web;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Miautrix.Mail.IntegrationTests.Calendar;

public sealed class CalendarTombstoneVisibilityTests : IClassFixture<WebApplicationFactory<Miautrix.Mail.Web.Program>>
{
    private readonly WebApplicationFactory<Miautrix.Mail.Web.Program> _factory;
    public CalendarTombstoneVisibilityTests(WebApplicationFactory<Miautrix.Mail.Web.Program> factory) => _factory = factory;

    [Fact]
    public async Task Tombstoned_event_is_hidden_from_every_webmail_read_path()
    {
        var tenantId = Guid.NewGuid();
        var owner = CalendarTestHelpers.NewUser();
        await CalendarTestHelpers.SeedTenantAsync(tenantId, "member", new[] { owner });
        var eventId = await CalendarTestHelpers.SeedEventAsync(tenantId, owner.Id, "Gone", DateTimeOffset.UtcNow.AddDays(2), DateTimeOffset.UtcNow.AddDays(2).AddHours(1));
        var attendeeId = Guid.NewGuid();
        var token = Guid.NewGuid().ToString("N") + Guid.NewGuid().ToString("N");
        using var scope = _factory.Services.CreateScope();
        var sessions = scope.ServiceProvider.GetRequiredService<ISessionManager>();
        await using (var db = CalendarTestHelpers.CreateContext())
        {
            db.CalendarEventAttendees.Add(new CalendarEventAttendee
            {
                Id = attendeeId,
                TenantId = tenantId,
                EventId = eventId,
                Email = "guest@example.test",
                IsExternal = true,
                TokenHash = sessions.HashToken(token),
                TokenExpiresAt = DateTimeOffset.UtcNow.AddDays(1),
                ProposedStartTime = DateTimeOffset.UtcNow.AddDays(3),
                ProposedEndTime = DateTimeOffset.UtcNow.AddDays(3).AddHours(1)
            });
            await db.SaveChangesAsync();
            await db.CalendarEvents.Where(e => e.TenantId == tenantId && e.Id == eventId).ExecuteUpdateAsync(s => s.SetProperty(e => e.DeletedAt, DateTimeOffset.UtcNow));
        }

        try
        {
            using var client = _factory.CreateClient();
            var from = DateTimeOffset.UtcNow.AddDays(1);
            var to = DateTimeOffset.UtcNow.AddDays(4);
            using var list = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Get, $"/api/v1/calendar/events?from={Uri.EscapeDataString(from.ToString("O"))}&to={Uri.EscapeDataString(to.ToString("O"))}", tenantId, owner.Id));
            Assert.Equal(HttpStatusCode.OK, list.StatusCode);
            using var listJson = JsonDocument.Parse(await list.Content.ReadAsStringAsync());
            Assert.Empty(listJson.RootElement.GetProperty("data").EnumerateArray());

            using var availability = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Get, $"/api/v1/calendar/availability?from={Uri.EscapeDataString(from.ToString("O"))}&to={Uri.EscapeDataString(to.ToString("O"))}", tenantId, owner.Id));
            Assert.Equal(HttpStatusCode.OK, availability.StatusCode);
            using var availabilityJson = JsonDocument.Parse(await availability.Content.ReadAsStringAsync());
            Assert.Empty(availabilityJson.RootElement.GetProperty("data")[0].GetProperty("busy").EnumerateArray());

            using var compare = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Post, "/api/v1/calendar/availability/compare", tenantId, owner.Id, new { start_time = from, end_time = to, participant_ids = new[] { owner.Id } }));
            Assert.Equal(HttpStatusCode.OK, compare.StatusCode);
            using var compareJson = JsonDocument.Parse(await compare.Content.ReadAsStringAsync());
            Assert.Empty(compareJson.RootElement.GetProperty("data").GetProperty("participants")[0].GetProperty("busy").EnumerateArray());

            using var attendees = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Get, $"/api/v1/calendar/events/{eventId}/attendees", tenantId, owner.Id));
            Assert.Equal(HttpStatusCode.NotFound, attendees.StatusCode);
            using var proposal = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Post, $"/api/v1/calendar/events/{eventId}/attendees/{attendeeId}/accept-proposal", tenantId, owner.Id));
            Assert.Equal(HttpStatusCode.NotFound, proposal.StatusCode);
            using var rsvp = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Post, $"/api/v1/calendar/events/{eventId}/rsvp", tenantId, owner.Id, new { response = "accept" }));
            Assert.Equal(HttpStatusCode.NotFound, rsvp.StatusCode);

            var calendar = scope.ServiceProvider.GetRequiredService<ICalendarService>();
            Assert.Null(await calendar.GetInvitationByTokenAsync(token));
            Assert.Null(await calendar.ResolveRescheduleProposalAsync(token, "accept"));
            Assert.Null(await calendar.RespondToInvitationAsync(token, new CalendarRsvpRequest("accept", null, null, null)));
        }
        finally { await CalendarTestHelpers.CleanupTenantAsync(tenantId); }
    }
}
