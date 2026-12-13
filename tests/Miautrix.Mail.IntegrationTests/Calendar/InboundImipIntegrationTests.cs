using Miautrix.Mail.Domain;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Web;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;

namespace Miautrix.Mail.IntegrationTests.Calendar;

[Trait("Category", "Calendar")]
public sealed class InboundImipIntegrationTests : IClassFixture<WebApplicationFactory<Miautrix.Mail.Web.Program>>
{
    private readonly WebApplicationFactory<Miautrix.Mail.Web.Program> _factory;
    public InboundImipIntegrationTests(WebApplicationFactory<Miautrix.Mail.Web.Program> factory) => _factory = factory;

    [Fact]
    public async Task Authenticated_reply_updates_attendee_and_audits_it()
    {
        var (tenant, organizer, eventId, attendee) = await SeedAsync();
        try
        {
            using var scope = _factory.Services.CreateScope();
            var service = scope.ServiceProvider.GetRequiredService<Miautrix.Mail.Application.Mail.ICalendarService>();
            Assert.True(await service.ApplyInboundImipAsync(tenant, organizer.Id, organizer.Email, attendee.Email, "uid-reply", "REPLY", "ACCEPTED", null, null));
            await using var db = CalendarTestHelpers.CreateContext();
            var saved = await db.CalendarEventAttendees.AsNoTracking().SingleAsync(x => x.TenantId == tenant && x.EventId == eventId);
            Assert.Equal("accepted", saved.ResponseStatus);
            Assert.NotNull(saved.RespondedAt);
            Assert.Contains(await db.AuditLogs.AsNoTracking().Where(x => x.TenantId == tenant).Select(x => x.Action).ToListAsync(), x => x == "calendar.imip.reply");
        }
        finally { await CalendarTestHelpers.CleanupTenantAsync(tenant); }
    }

    [Fact]
    public async Task Counter_sets_proposal_fields_and_unknown_uid_or_non_attendee_are_ignored()
    {
        var (tenant, organizer, eventId, attendee) = await SeedAsync();
        try
        {
            using var scope = _factory.Services.CreateScope();
            var service = scope.ServiceProvider.GetRequiredService<Miautrix.Mail.Application.Mail.ICalendarService>();
            var start = DateTimeOffset.UtcNow.AddDays(3);
            Assert.True(await service.ApplyInboundImipAsync(tenant, organizer.Id, organizer.Email, attendee.Email, "uid-reply", "COUNTER", null, start, start.AddHours(1)));
            Assert.False(await service.ApplyInboundImipAsync(tenant, organizer.Id, organizer.Email, attendee.Email, "unknown", "REPLY", "DECLINED", null, null));
            Assert.False(await service.ApplyInboundImipAsync(tenant, organizer.Id, organizer.Email, "other@example.test", "uid-reply", "REPLY", "DECLINED", null, null));
            await using var db = CalendarTestHelpers.CreateContext();
            var saved = await db.CalendarEventAttendees.AsNoTracking().SingleAsync(x => x.TenantId == tenant && x.EventId == eventId);
            Assert.Equal("reschedule_proposed", saved.ResponseStatus);
            Assert.True(Math.Abs((start.ToUniversalTime() - saved.ProposedStartTime!.Value).TotalMilliseconds) < 1);
            Assert.True(Math.Abs((start.AddHours(1).ToUniversalTime() - saved.ProposedEndTime!.Value).TotalMilliseconds) < 1);
            Assert.Contains(await db.AuditLogs.AsNoTracking().Where(x => x.TenantId == tenant).Select(x => x.Action).ToListAsync(), x => x == "calendar.imip.counter");
        }
        finally { await CalendarTestHelpers.CleanupTenantAsync(tenant); }
    }

    [Fact]
    public void Authentication_gate_rejects_failed_dmarc_and_accepts_aligned_authentication_only()
    {
        Assert.False(Miautrix.Mail.Worker.InboundImipAuthenticationGate.IsAuthenticated("Authentication-Results: mx.test; dmarc=fail header.from=attendee.test", "mx.test", "a@attendee.test"));
        Assert.False(Miautrix.Mail.Worker.InboundImipAuthenticationGate.IsAuthenticated("Authentication-Results: attacker.test; dmarc=pass", "mx.test", "a@attendee.test"));
        Assert.False(Miautrix.Mail.Worker.InboundImipAuthenticationGate.IsAuthenticated("Authentication-Results: mx.test; spf=pass smtp.mailfrom=other.test", "mx.test", "a@attendee.test"));
        Assert.True(Miautrix.Mail.Worker.InboundImipAuthenticationGate.IsAuthenticated("Authentication-Results: mx.test; dmarc=pass header.from=attendee.test", "mx.test", "a@attendee.test"));
        Assert.True(Miautrix.Mail.Worker.InboundImipAuthenticationGate.IsAuthenticated("Authentication-Results: mx.test; dkim=pass header.d=attendee.test", "mx.test", "a@attendee.test"));
    }

    [Fact]
    public async Task Imip_exception_is_fail_open_for_delivery()
    {
        await Miautrix.Mail.Worker.InboundQueueDispatcher.RunImipFailOpenAsync(
            () => Task.FromException(new InvalidOperationException("untrusted calendar content")),
            NullLogger<Miautrix.Mail.Worker.InboundQueueDispatcher>.Instance,
            Guid.NewGuid());
    }

    [Fact]
    public void Ical_mapper_reads_reply_and_counter_properties()
    {
        var mapper = new Miautrix.Mail.Worker.InboundImipMapper();
        const string reply = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nMETHOD:REPLY\r\nBEGIN:VEVENT\r\nUID:uid-reply\r\nATTENDEE;PARTSTAT=TENTATIVE:mailto:attendee@example.test\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n";
        var parsed = mapper.Parse(reply, null);
        Assert.NotNull(parsed);
        Assert.Equal("REPLY", parsed.Method);
        Assert.Equal("uid-reply", parsed.Uid);
        Assert.Equal("attendee@example.test", parsed.Attendee);
        Assert.Equal("TENTATIVE", parsed.PartStat);
    }

    private static async Task<(Guid Tenant, CalendarUser Organizer, Guid EventId, CalendarUser Attendee)> SeedAsync()
    {
        var tenant = Guid.NewGuid();
        var organizer = CalendarTestHelpers.NewUser();
        var attendee = CalendarTestHelpers.NewUser(email: $"attendee-{Guid.NewGuid():N}@outside.test");
        await CalendarTestHelpers.SeedTenantAsync(tenant, "user", [organizer], "mailbox.write");
        await CalendarTestHelpers.SeedMailboxAsync(tenant, organizer.Email);
        var eventId = Guid.NewGuid();
        var now = DateTimeOffset.UtcNow;
        await using var db = CalendarTestHelpers.CreateContext();
        db.CalendarEvents.Add(new CalendarEvent
        {
            Id = eventId,
            TenantId = tenant,
            UserId = organizer.Id,
            Uid = "uid-reply",
            Etag = "\"test\"",
            Title = "Inbound iMIP",
            StartTime = now.AddDays(1),
            EndTime = now.AddDays(1).AddHours(1),
            Organizer = organizer.Email,
            CreatedAt = now,
            UpdatedAt = now
        });
        db.CalendarEventAttendees.Add(new CalendarEventAttendee
        {
            Id = Guid.NewGuid(),
            TenantId = tenant,
            EventId = eventId,
            Email = attendee.Email,
            IsExternal = true,
            ResponseStatus = "needs_action",
            CreatedAt = now,
            UpdatedAt = now
        });
        await db.SaveChangesAsync();
        return (tenant, organizer, eventId, attendee);
    }
}
