using System;
using System.Collections.Generic;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Threading.Tasks;
using Miautrix.Mail.Web;
using Miautrix.Mail.Protocols.Smtp;
using Miautrix.Mail.Application.Mail;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Miautrix.Mail.IntegrationTests.Calendar;

/// <summary>
/// Rooms and other service accounts book themselves: they accept immediately, hold no RSVP
/// token, receive no email, and keep a private busy mirror on the resource's calendar.
/// </summary>
[Trait("Category", "Calendar")]
public sealed class CalendarServiceAccountTests : IClassFixture<WebApplicationFactory<Miautrix.Mail.Web.Program>>
{
    private readonly WebApplicationFactory<Miautrix.Mail.Web.Program> _factory;

    public CalendarServiceAccountTests(WebApplicationFactory<Miautrix.Mail.Web.Program> factory)
    {
        _factory = factory;
    }

    [Fact]
    public async Task Directory_contacts_never_include_alias_addresses()
    {
        var tenantId = Guid.NewGuid();
        var user = CalendarTestHelpers.NewUser(email: $"owner-{Guid.NewGuid():N}@{tenantId:N}.test.local");
        await CalendarTestHelpers.SeedTenantAsync(tenantId, "member", [user]);
        try
        {
            var mailbox = await CalendarTestHelpers.SeedMailboxAsync(tenantId, user.Email);
            await using (var db = CalendarTestHelpers.CreateContext())
            {
                var domain = await db.Domains.SingleAsync(x => x.TenantId == tenantId);
                db.Aliases.Add(new Miautrix.Mail.Domain.Alias
                {
                    Id = Guid.NewGuid(), TenantId = tenantId, DomainId = domain.Id, MailboxId = mailbox,
                    Address = $"public-{Guid.NewGuid():N}@{domain.Name}", TargetAddress = user.Email, IsEnabled = true,
                    CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow
                });
                await db.SaveChangesAsync();
            }

            using var client = _factory.CreateClient();
            using var response = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Get, "/api/v1/contacts", tenantId, user.Id));
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            var body = await response.Content.ReadAsStringAsync();
            Assert.DoesNotContain("public-", body, StringComparison.OrdinalIgnoreCase);

            using var directoryResponse = await client.SendAsync(CalendarTestHelpers.Request(
                HttpMethod.Get, "/api/v1/calendar/directory", tenantId, user.Id));
            Assert.Equal(HttpStatusCode.OK, directoryResponse.StatusCode);
            var directory = await directoryResponse.Content.ReadAsStringAsync();
            Assert.DoesNotContain("public-", directory, StringComparison.OrdinalIgnoreCase);
        }
        finally { await CalendarTestHelpers.CleanupTenantAsync(tenantId); }
    }

    [Fact]
    public async Task Recipient_resolver_maps_an_enabled_alias_to_its_mailbox_and_rejects_a_disabled_alias()
    {
        var tenantId = Guid.NewGuid();
        var user = CalendarTestHelpers.NewUser();
        await CalendarTestHelpers.SeedTenantAsync(tenantId, "member", [user]);
        try
        {
            var mailboxId = await CalendarTestHelpers.SeedMailboxAsync(tenantId, user.Email);
            await using var db = CalendarTestHelpers.CreateContext();
            var domain = await db.Domains.SingleAsync(x => x.TenantId == tenantId);
            var aliasAddress = $"alias-{Guid.NewGuid():N}@{domain.Name}";
            var disabledAddress = $"disabled-{Guid.NewGuid():N}@{domain.Name}";
            db.Aliases.AddRange(
                new Miautrix.Mail.Domain.Alias { Id = Guid.NewGuid(), TenantId = tenantId, DomainId = domain.Id, MailboxId = mailboxId, Address = aliasAddress, TargetAddress = user.Email, IsEnabled = true },
                new Miautrix.Mail.Domain.Alias { Id = Guid.NewGuid(), TenantId = tenantId, DomainId = domain.Id, MailboxId = mailboxId, Address = disabledAddress, TargetAddress = user.Email, IsEnabled = false });
            await db.SaveChangesAsync();

            var resolver = new RecipientResolver(db);
            var resolved = await resolver.ResolveAsync(tenantId, aliasAddress);
            var disabled = await resolver.ResolveAsync(tenantId, disabledAddress);
            Assert.Equal(RecipientResolutionKind.Alias, resolved.Kind);
            Assert.Equal(mailboxId, resolved.MailboxId);
            Assert.Equal(RecipientResolutionKind.Unknown, disabled.Kind);

            var queue = new UnusedQueueManager();
            var inbound = new SmtpInboundHandler(new SmtpDomainValidator(db), queue, recipientResolver: resolver);
            var (unknownResponse, _) = await inbound.HandleRcptToAsync($"unknown-{Guid.NewGuid():N}@{domain.Name}");
            var (aliasResponse, _) = await inbound.HandleRcptToAsync(aliasAddress);
            Assert.Equal(550, unknownResponse.Code);
            Assert.Equal("5.1.1", unknownResponse.EnhancedCode);
            Assert.Equal(250, aliasResponse.Code);
            Assert.Equal(0, queue.Enqueued);
        }
        finally { await CalendarTestHelpers.CleanupTenantAsync(tenantId); }
    }

    private sealed class UnusedQueueManager : Miautrix.Mail.Queue.ISmtpQueueManager
    {
        public int Enqueued { get; private set; }
        public Task<Miautrix.Mail.Domain.SmtpQueueItem> EnqueueAsync(Guid tenantId, string sender, string recipient, string rawMessage, Miautrix.Mail.Domain.QueueDirection direction, string? subject = null, CancellationToken cancellationToken = default, string? sourceIp = null)
        {
            Enqueued++;
            throw new InvalidOperationException("RCPT validation must not enqueue mail.");
        }
        public Task<Miautrix.Mail.Domain.SmtpDeliveryAttempt> RecordDeliveryAttemptAsync(Guid queueItemId, bool success, string? errorMessage = null, int? responseCode = null, CancellationToken cancellationToken = default, bool permanentFailure = false) => throw new NotSupportedException();
    }

    [Fact]
    public async Task Inviting_a_room_auto_accepts_it_and_mirrors_it_without_a_token()
    {
        var tenantId = Guid.NewGuid();
        var organizer = CalendarTestHelpers.NewUser();
        var room = CalendarTestHelpers.NewUser(email: $"room-{Guid.NewGuid():N}@test.local", name: "Room 1", isService: true);

        await CalendarTestHelpers.SeedTenantAsync(tenantId, "user", new[] { organizer, room });

        try
        {
            var start = DateTimeOffset.UtcNow.AddDays(2);
            using var client = _factory.CreateClient();
            using var response = await client.SendAsync(CalendarTestHelpers.Request(
                HttpMethod.Post,
                "/api/v1/calendar/events",
                tenantId,
                organizer.Id,
                CalendarTestHelpers.EventRequest(
                    "Quarterly planning",
                    start,
                    start.AddHours(1),
                    location: room.Email,
                    invitees: new[] { CalendarTestHelpers.Invitee(room.Email, "Room 1") },
                    sendInvitations: true)));

            await CalendarTestHelpers.AssertStatusAsync(response, HttpStatusCode.Created);
            var created = await CalendarTestHelpers.ReadDataAsync(response);
            var eventId = Guid.Parse(created.GetProperty("id").GetString()!);

            var attendees = created.GetProperty("attendees");
            Assert.Equal(1, attendees.GetArrayLength());
            Assert.Equal("accepted", attendees[0].GetProperty("response_status").GetString());
            Assert.Equal(room.Email, attendees[0].GetProperty("email").GetString());

            await using var context = CalendarTestHelpers.CreateContext();
            var attendee = await context.CalendarEventAttendees
                .AsNoTracking()
                .FirstAsync(a => a.TenantId == tenantId && a.EventId == eventId);

            Assert.Equal("accepted", attendee.ResponseStatus);
            Assert.NotNull(attendee.RespondedAt);
            Assert.Null(attendee.TokenHash);
            Assert.Null(attendee.TokenExpiresAt);
            Assert.NotNull(attendee.MirroredEventId);

            var mirror = await context.CalendarEvents
                .AsNoTracking()
                .FirstAsync(e => e.TenantId == tenantId && e.Id == attendee.MirroredEventId!.Value);
            Assert.Equal(room.Id, mirror.UserId);
            Assert.Equal("Quarterly planning", mirror.Title);
            Assert.Equal("private", mirror.Visibility);
            Assert.Equal("busy", mirror.ShowAs);
            Assert.Equal("confirmed", mirror.Status);

            // A room is booked by the mirror, never by an email.
            var queued = await context.SmtpQueue.CountAsync(q => q.TenantId == tenantId);
            Assert.Equal(0, queued);
        }
        finally
        {
            await CalendarTestHelpers.CleanupTenantAsync(tenantId);
        }
    }

    [Fact]
    public async Task Updating_a_meeting_keeps_the_room_accepted_and_moves_the_mirror()
    {
        var tenantId = Guid.NewGuid();
        var organizer = CalendarTestHelpers.NewUser();
        var room = CalendarTestHelpers.NewUser(email: $"room-{Guid.NewGuid():N}@test.local", name: "Room 2", isService: true);

        await CalendarTestHelpers.SeedTenantAsync(tenantId, "user", new[] { organizer, room });

        try
        {
            var start = DateTimeOffset.UtcNow.AddDays(3);
            using var client = _factory.CreateClient();
            using var createResponse = await client.SendAsync(CalendarTestHelpers.Request(
                HttpMethod.Post,
                "/api/v1/calendar/events",
                tenantId,
                organizer.Id,
                CalendarTestHelpers.EventRequest(
                    "Design review",
                    start,
                    start.AddHours(1),
                    invitees: new[] { CalendarTestHelpers.Invitee(room.Email, "Room 2") },
                    sendInvitations: true)));

            await CalendarTestHelpers.AssertStatusAsync(createResponse, HttpStatusCode.Created);
            var created = await CalendarTestHelpers.ReadDataAsync(createResponse);
            var eventId = Guid.Parse(created.GetProperty("id").GetString()!);

            var movedStart = start.AddDays(1);
            using var updateResponse = await client.SendAsync(CalendarTestHelpers.Request(
                HttpMethod.Put,
                $"/api/v1/calendar/events/{eventId}",
                tenantId,
                organizer.Id,
                CalendarTestHelpers.EventRequest(
                    "Design review",
                    movedStart,
                    movedStart.AddHours(2),
                    invitees: new[] { CalendarTestHelpers.Invitee(room.Email, "Room 2") },
                    sendInvitations: true)));

            await CalendarTestHelpers.AssertStatusAsync(updateResponse, HttpStatusCode.OK);
            var updated = await CalendarTestHelpers.ReadDataAsync(updateResponse);
            Assert.Equal("accepted", updated.GetProperty("attendees")[0].GetProperty("response_status").GetString());

            await using var context = CalendarTestHelpers.CreateContext();
            var attendee = await context.CalendarEventAttendees
                .AsNoTracking()
                .FirstAsync(a => a.TenantId == tenantId && a.EventId == eventId);
            Assert.Equal("accepted", attendee.ResponseStatus);
            Assert.Null(attendee.TokenHash);

            var mirror = await context.CalendarEvents
                .AsNoTracking()
                .FirstAsync(e => e.TenantId == tenantId && e.Id == attendee.MirroredEventId!.Value);

            // timestamptz keeps microseconds, so compare with a tolerance rather than ticks.
            Assert.Equal(movedStart.ToUniversalTime(), mirror.StartTime, TimeSpan.FromMilliseconds(1));
            Assert.Equal(movedStart.AddHours(2).ToUniversalTime(), mirror.EndTime, TimeSpan.FromMilliseconds(1));
        }
        finally
        {
            await CalendarTestHelpers.CleanupTenantAsync(tenantId);
        }
    }

    [Fact]
    public async Task Inviting_a_shared_mailbox_is_rejected()
    {
        var tenantId = Guid.NewGuid();
        var organizer = CalendarTestHelpers.NewUser();
        var sharedAddress = $"team-{Guid.NewGuid():N}@test.local";

        await CalendarTestHelpers.SeedTenantAsync(tenantId, "user", new[] { organizer });
        await CalendarTestHelpers.SeedMailboxAsync(tenantId, sharedAddress, kind: "shared");

        try
        {
            var start = DateTimeOffset.UtcNow.AddDays(2);
            using var client = _factory.CreateClient();
            using var response = await client.SendAsync(CalendarTestHelpers.Request(
                HttpMethod.Post,
                "/api/v1/calendar/events",
                tenantId,
                organizer.Id,
                CalendarTestHelpers.EventRequest(
                    "Support handover",
                    start,
                    start.AddHours(1),
                    invitees: new[] { CalendarTestHelpers.Invitee(sharedAddress) })));

            await CalendarTestHelpers.AssertStatusAsync(response, HttpStatusCode.BadRequest);
        }
        finally
        {
            await CalendarTestHelpers.CleanupTenantAsync(tenantId);
        }
    }

    [Fact]
    public async Task Inviting_a_group_address_is_rejected()
    {
        var tenantId = Guid.NewGuid();
        var organizer = CalendarTestHelpers.NewUser();
        var groupAddress = $"all-{Guid.NewGuid():N}@test.local";

        await CalendarTestHelpers.SeedTenantAsync(tenantId, "user", new[] { organizer });
        await CalendarTestHelpers.SeedGroupAsync(tenantId, groupAddress);

        try
        {
            var start = DateTimeOffset.UtcNow.AddDays(2);
            using var client = _factory.CreateClient();
            using var response = await client.SendAsync(CalendarTestHelpers.Request(
                HttpMethod.Post,
                "/api/v1/calendar/events",
                tenantId,
                organizer.Id,
                CalendarTestHelpers.EventRequest(
                    "All hands",
                    start,
                    start.AddHours(1),
                    invitees: new[] { CalendarTestHelpers.Invitee(groupAddress) })));

            // A distribution list cannot answer an invitation, so accepting it would drop the meeting.
            await CalendarTestHelpers.AssertStatusAsync(response, HttpStatusCode.BadRequest);
        }
        finally
        {
            await CalendarTestHelpers.CleanupTenantAsync(tenantId);
        }
    }

    [Fact]
    public async Task The_resource_directory_lists_rooms_alongside_people()
    {
        var tenantId = Guid.NewGuid();
        var organizer = CalendarTestHelpers.NewUser();
        var colleague = CalendarTestHelpers.NewUser();
        var room = CalendarTestHelpers.NewUser(email: $"room-{Guid.NewGuid():N}@test.local", name: "Room 3", isService: true);

        await CalendarTestHelpers.SeedTenantAsync(tenantId, "user", new[] { organizer, colleague, room });

        try
        {
            using var client = _factory.CreateClient();
            using var response = await client.SendAsync(
                CalendarTestHelpers.Request(HttpMethod.Get, "/api/v1/calendar/directory", tenantId, organizer.Id));

            await CalendarTestHelpers.AssertStatusAsync(response, HttpStatusCode.OK);
            var data = await CalendarTestHelpers.ReadDataAsync(response);

            var entries = data.EnumerateArray().ToList();
            Assert.Contains(entries, e => e.GetProperty("email").GetString() == colleague.Email);
            var roomEntry = entries.Single(e => e.GetProperty("email").GetString() == room.Email);
            Assert.Equal("resource", roomEntry.GetProperty("kind").GetString());
            Assert.Equal(room.Id.ToString(), roomEntry.GetProperty("user_id").GetString());
        }
        finally
        {
            await CalendarTestHelpers.CleanupTenantAsync(tenantId);
        }
    }
}
