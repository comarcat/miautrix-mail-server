using System.Net;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Identity;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Web;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Miautrix.Mail.IntegrationTests.Calendar;

[Trait("Category", "Calendar")]
public sealed class CalendarWriteAuthorizationTests : IClassFixture<WebApplicationFactory<Miautrix.Mail.Web.Program>>
{
    private readonly WebApplicationFactory<Miautrix.Mail.Web.Program> _factory;

    public CalendarWriteAuthorizationTests(WebApplicationFactory<Miautrix.Mail.Web.Program> factory) => _factory = factory;

    [Fact]
    public async Task Plain_member_mailbox_owner_can_read_and_perform_calendar_writes()
    {
        var tenantId = Guid.NewGuid();
        var owner = CalendarTestHelpers.NewUser();
        var colleague = CalendarTestHelpers.NewUser();
        await CalendarTestHelpers.SeedTenantAsync(tenantId, "member", new[] { owner, colleague });

        try
        {
            await CalendarTestHelpers.SeedMailboxAsync(tenantId, owner.Email);
            using var client = _factory.CreateClient();
            var start = DateTimeOffset.UtcNow.AddDays(4);
            using var create = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Post, "/api/v1/calendar/events", tenantId, owner.Id,
                CalendarTestHelpers.EventRequest("Authz meeting", start, start.AddHours(1), sendInvitations: false)));
            await CalendarTestHelpers.AssertStatusAsync(create, HttpStatusCode.Created);
            using var createdJson = JsonDocument.Parse(await create.Content.ReadAsStringAsync());
            var eventId = createdJson.RootElement.GetProperty("data").GetProperty("id").GetGuid();

            using var list = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Get, "/api/v1/calendar/events", tenantId, owner.Id));
            await CalendarTestHelpers.AssertStatusAsync(list, HttpStatusCode.OK);
            using var directory = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Get, "/api/v1/calendar/directory", tenantId, owner.Id));
            await CalendarTestHelpers.AssertStatusAsync(directory, HttpStatusCode.OK);
            using var availability = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Get,
                $"/api/v1/calendar/availability?from={Uri.EscapeDataString(start.AddDays(-1).ToString("O"))}&to={Uri.EscapeDataString(start.AddDays(2).ToString("O"))}", tenantId, owner.Id));
            await CalendarTestHelpers.AssertStatusAsync(availability, HttpStatusCode.OK);
            using var compare = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Post, "/api/v1/calendar/availability/compare", tenantId, owner.Id,
                new { start_time = start, end_time = start.AddHours(1), participant_ids = new[] { owner.Id } }));
            await CalendarTestHelpers.AssertStatusAsync(compare, HttpStatusCode.OK);
            using var subscriptions = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Get, "/api/v1/calendar/subscriptions", tenantId, owner.Id));
            await CalendarTestHelpers.AssertStatusAsync(subscriptions, HttpStatusCode.OK);
            using var attendees = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Get, $"/api/v1/calendar/events/{eventId}/attendees", tenantId, owner.Id));
            await CalendarTestHelpers.AssertStatusAsync(attendees, HttpStatusCode.OK);

            using var update = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Put, $"/api/v1/calendar/events/{eventId}", tenantId, owner.Id,
                CalendarTestHelpers.EventRequest("Updated meeting", start.AddHours(1), start.AddHours(2), sendInvitations: false)));
            await CalendarTestHelpers.AssertStatusAsync(update, HttpStatusCode.OK);
            using var addSubscription = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Post, "/api/v1/calendar/subscriptions", tenantId, owner.Id, new { user_id = colleague.Id }));
            await CalendarTestHelpers.AssertStatusAsync(addSubscription, HttpStatusCode.NoContent);
            using var removeSubscription = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Delete, $"/api/v1/calendar/subscriptions/{colleague.Id}", tenantId, owner.Id));
            await CalendarTestHelpers.AssertStatusAsync(removeSubscription, HttpStatusCode.NoContent);
            using var resend = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Post, $"/api/v1/calendar/events/{eventId}/invitations", tenantId, owner.Id));
            await CalendarTestHelpers.AssertStatusAsync(resend, HttpStatusCode.NoContent);

            var attendeeA = Guid.NewGuid();
            var attendeeB = Guid.NewGuid();
            await SeedProposalAsync(tenantId, eventId, attendeeA, "proposal-a@example.test");
            await SeedProposalAsync(tenantId, eventId, attendeeB, "proposal-b@example.test");
            using var decline = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Post,
                $"/api/v1/calendar/events/{eventId}/attendees/{attendeeB}/decline-proposal", tenantId, owner.Id));
            await CalendarTestHelpers.AssertStatusAsync(decline, HttpStatusCode.OK);
            using var accept = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Post,
                $"/api/v1/calendar/events/{eventId}/attendees/{attendeeA}/accept-proposal", tenantId, owner.Id));
            await CalendarTestHelpers.AssertStatusAsync(accept, HttpStatusCode.OK);

            var rsvpEventId = Guid.NewGuid();
            await SeedRsvpEventAsync(tenantId, rsvpEventId, colleague.Id, owner.Email);
            using var rsvp = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Post, $"/api/v1/calendar/events/{rsvpEventId}/rsvp", tenantId, owner.Id,
                new { response = "accept" }));
            await CalendarTestHelpers.AssertStatusAsync(rsvp, HttpStatusCode.OK);

            using var delete = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Delete, $"/api/v1/calendar/events/{eventId}", tenantId, owner.Id));
            await CalendarTestHelpers.AssertStatusAsync(delete, HttpStatusCode.NoContent);

            var otherTenantId = Guid.NewGuid();
            using var crossTenant = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Get, "/api/v1/calendar/events", otherTenantId, owner.Id));
            Assert.Equal(HttpStatusCode.NotFound, crossTenant.StatusCode);
            Assert.Contains(_factory.Services.GetRequiredService<ISecurityEventSink>().GetEvents(), e =>
                e.TenantId == otherTenantId && e.UserId == owner.Id && e.EventCode == SecurityEventCodes.AuthLoginFailed);
        }
        finally
        {
            await CalendarTestHelpers.CleanupTenantAsync(tenantId);
        }
    }

    [Fact]
    public async Task Read_only_shared_delegate_is_denied_write_by_the_authorization_helper_and_denial_is_recorded()
    {
        var tenantId = Guid.NewGuid();
        var delegateUser = CalendarTestHelpers.NewUser();
        await CalendarTestHelpers.SeedTenantAsync(tenantId, "member", new[] { delegateUser });

        try
        {
            var sharedMailboxId = await CalendarTestHelpers.SeedMailboxAsync(tenantId, $"shared-{Guid.NewGuid():N}@test.local", "shared");
            await using (var db = CalendarTestHelpers.CreateContext())
            {
                var now = DateTimeOffset.UtcNow;
                db.MailboxDelegates.Add(new MailboxDelegate
                {
                    Id = Guid.NewGuid(),
                    TenantId = tenantId,
                    MailboxId = sharedMailboxId,
                    UserId = delegateUser.Id,
                    AccessLevel = "read",
                    CreatedAt = now,
                    UpdatedAt = now
                });
                await db.SaveChangesAsync();
            }

            await using var context = CalendarTestHelpers.CreateContext();
            var mailbox = await context.Mailboxes.SingleAsync(m => m.TenantId == tenantId && m.Id == sharedMailboxId);
            var auth = new Miautrix.Mail.Security.TenantAuthorizationHelper(
                new EfPermissionRepository(context),
                _factory.Services.GetRequiredService<ISecurityEventSink>());
            auth.AssertMailboxAccess(tenantId, delegateUser.Id, mailbox, requireWrite: false);
            Assert.Throws<Miautrix.Mail.Security.ResourceNotFoundException>(
                () => auth.AssertMailboxAccess(tenantId, delegateUser.Id, mailbox, requireWrite: true));

            Assert.Contains(_factory.Services.GetRequiredService<ISecurityEventSink>().GetEvents(), e =>
                e.TenantId == tenantId && e.UserId == delegateUser.Id && e.EventCode == SecurityEventCodes.AuthLoginFailed);

            await using (var db = CalendarTestHelpers.CreateContext())
            {
                var grant = await db.MailboxDelegates.SingleAsync(d => d.TenantId == tenantId && d.MailboxId == sharedMailboxId && d.UserId == delegateUser.Id);
                grant.AccessLevel = "write";
                await db.SaveChangesAsync();
            }
            auth.AssertMailboxAccess(tenantId, delegateUser.Id, mailbox, requireWrite: true);
        }
        finally
        {
            await CalendarTestHelpers.CleanupTenantAsync(tenantId);
        }
    }

    [Fact]
    public async Task Public_token_rsvp_still_works_without_session_authorization()
    {
        var tenantId = Guid.NewGuid();
        var owner = CalendarTestHelpers.NewUser();
        await CalendarTestHelpers.SeedTenantAsync(tenantId, "member", new[] { owner });

        try
        {
            await CalendarTestHelpers.SeedMailboxAsync(tenantId, owner.Email);
            using var factory = _factory.WithPublicBaseUrl();
            using var client = factory.CreateClient();
            var start = DateTimeOffset.UtcNow.AddDays(7);
            using var create = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Post, "/api/v1/calendar/events", tenantId, owner.Id,
                CalendarTestHelpers.EventRequest("Public RSVP", start, start.AddHours(1),
                    invitees: new[] { CalendarTestHelpers.Invitee("public-guest@example.test") }, sendInvitations: true)));
            await CalendarTestHelpers.AssertStatusAsync(create, HttpStatusCode.Created);

            string rawMessage;
            await using (var db = CalendarTestHelpers.CreateContext())
            {
                rawMessage = await db.SmtpQueue.Where(q => q.TenantId == tenantId && q.Recipient == "public-guest@example.test")
                    .Select(q => q.RawMessage).SingleAsync();
            }
            var decoded = CalendarTestHelpers.ExtractDecodedPart(rawMessage, "Content-Type: text/plain");
            var match = Regex.Match(decoded, @"/api/v1/public/calendar/invitations/([a-fA-F0-9]{64})\?response=accept");
            Assert.True(match.Success, "Invitation did not contain the expected public RSVP token.");

            using var response = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/public/calendar/invitations/{match.Groups[1].Value}/respond")
            {
                Content = new StringContent("{\"response\":\"accept\"}", Encoding.UTF8, "application/json")
            };
            using var rsvp = await client.SendAsync(response);
            await CalendarTestHelpers.AssertStatusAsync(rsvp, HttpStatusCode.OK);
        }
        finally
        {
            await CalendarTestHelpers.CleanupTenantAsync(tenantId);
        }
    }

    private static async Task SeedProposalAsync(Guid tenantId, Guid eventId, Guid attendeeId, string email)
    {
        await using var db = CalendarTestHelpers.CreateContext();
        var now = DateTimeOffset.UtcNow;
        db.CalendarEventAttendees.Add(new CalendarEventAttendee
        {
            Id = attendeeId,
            TenantId = tenantId,
            EventId = eventId,
            Email = email,
            Role = "required",
            IsExternal = true,
            ResponseStatus = "reschedule_proposed",
            ProposedStartTime = now.AddDays(5),
            ProposedEndTime = now.AddDays(5).AddHours(1),
            CreatedAt = now,
            UpdatedAt = now
        });
        await db.SaveChangesAsync();
    }

    private static async Task SeedRsvpEventAsync(Guid tenantId, Guid eventId, Guid organizerId, string email)
    {
        await using var db = CalendarTestHelpers.CreateContext();
        var now = DateTimeOffset.UtcNow;
        db.CalendarEvents.Add(new CalendarEvent
        {
            Id = eventId,
            TenantId = tenantId,
            UserId = organizerId,
            Title = "RSVP",
            StartTime = now.AddDays(2),
            EndTime = now.AddDays(2).AddHours(1),
            CreatedAt = now,
            UpdatedAt = now
        });
        db.CalendarEventAttendees.Add(new CalendarEventAttendee
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            EventId = eventId,
            Email = email,
            Role = "required",
            IsExternal = false,
            CreatedAt = now,
            UpdatedAt = now
        });
        await db.SaveChangesAsync();
    }
}
