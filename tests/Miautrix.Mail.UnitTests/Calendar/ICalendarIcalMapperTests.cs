using Miautrix.Mail.Application.Mail;
using Xunit;

namespace Miautrix.Mail.UnitTests.Calendar;

[Trait("Category", "Calendar")]
public sealed class ICalendarIcalMapperTests
{
    private const string Resource = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:meeting@example.test\r\nDTSTART:20270104T140000Z\r\nDTEND:20270104T150000Z\r\nSUMMARY:Weekly\r\nRRULE:FREQ=WEEKLY;INTERVAL=1\r\nATTENDEE;CN=Guest;ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED:mailto:guest@example.test\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n";

    [Fact]
    public void Parse_maps_event_attendees_and_preserves_untouched_client_text()
    {
        var mapper = new IcalNetCalendarMapper();
        var mapped = mapper.Parse(Resource, "meeting@example.test", Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());
        Assert.Equal("Weekly", mapped.Series.Title);
        Assert.Equal("guest@example.test", Assert.Single(mapped.Attendees).Email);
        Assert.Equal(Resource, mapper.Serialize(mapped.Series, mapped.Attendees));
    }

    [Fact]
    public void Invalid_components_and_uid_mismatch_return_typed_errors()
    {
        var mapper = new IcalNetCalendarMapper();
        var todo = Assert.Throws<ICalendarMappingException>(() => mapper.Parse("BEGIN:VCALENDAR\nBEGIN:VTODO\nEND:VTODO\nEND:VCALENDAR", "x", Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid()));
        Assert.Equal(ICalendarMappingError.UnsupportedComponent, todo.Error);
        var mismatch = Assert.Throws<ICalendarMappingException>(() => mapper.Parse(Resource, "other@example.test", Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid()));
        Assert.Equal(ICalendarMappingError.UidMismatch, mismatch.Error);
    }

    [Fact]
    public void Resource_limit_is_enforced_before_parsing()
    {
        var error = Assert.Throws<ICalendarMappingException>(() => new IcalNetCalendarMapper().Parse(new string('x', 1024 * 1024 + 1), "x", Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid()));
        Assert.Equal(ICalendarMappingError.TooLarge, error.Error);
    }

    [Fact]
    public void Expansion_applies_exdate_and_moved_recurrence_override()
    {
        const string ical = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:dst@example.test\r\nDTSTART;TZID=America/New_York:20270301T090000\r\nDTEND;TZID=America/New_York:20270301T100000\r\nRRULE:FREQ=WEEKLY;COUNT=4\r\nEXDATE;TZID=America/New_York:20270308T090000\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:dst@example.test\r\nRECURRENCE-ID;TZID=America/New_York:20270315T090000\r\nDTSTART;TZID=America/New_York:20270315T110000\r\nDTEND;TZID=America/New_York:20270315T120000\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n";
        var item = new IcalNetCalendarMapper().Parse(ical, "dst@example.test", Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid()).Series;
        var actual = new IcalNetCalendarMapper().ExpandAsync(item, ical, DateTimeOffset.Parse("2027-03-01T00:00:00Z"), DateTimeOffset.Parse("2027-04-01T00:00:00Z"));
        Assert.Equal(3, actual.Count);
        Assert.Contains(actual, occurrence => occurrence.Start == DateTimeOffset.Parse("2027-03-15T15:00:00Z"));
        Assert.DoesNotContain(actual, occurrence => occurrence.Start == DateTimeOffset.Parse("2027-03-08T14:00:00Z"));
    }
}
