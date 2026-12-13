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
        const string twoUids = "BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:first\nDTSTART:20270101T000000Z\nDTEND:20270101T010000Z\nEND:VEVENT\nBEGIN:VEVENT\nUID:second\nDTSTART:20270102T000000Z\nDTEND:20270102T010000Z\nEND:VEVENT\nEND:VCALENDAR";
        var multiple = Assert.Throws<ICalendarMappingException>(() => mapper.Parse(twoUids, "first"));
        Assert.Equal(ICalendarMappingError.MultipleUids, multiple.Error);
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
        const string ical = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VTIMEZONE\r\nTZID:America/New_York\r\nBEGIN:STANDARD\r\nDTSTART:19701101T020000\r\nTZOFFSETFROM:-0400\r\nTZOFFSETTO:-0500\r\nRRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU\r\nEND:STANDARD\r\nBEGIN:DAYLIGHT\r\nDTSTART:19700308T020000\r\nTZOFFSETFROM:-0500\r\nTZOFFSETTO:-0400\r\nRRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU\r\nEND:DAYLIGHT\r\nEND:VTIMEZONE\r\nBEGIN:VEVENT\r\nUID:dst@example.test\r\nDTSTART;TZID=America/New_York:20270301T090000\r\nDTEND;TZID=America/New_York:20270301T100000\r\nRRULE:FREQ=WEEKLY;COUNT=4\r\nEXDATE;TZID=America/New_York:20270308T090000\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:dst@example.test\r\nRECURRENCE-ID;TZID=America/New_York:20270315T090000\r\nDTSTART;TZID=America/New_York:20270315T110000\r\nDTEND;TZID=America/New_York:20270315T120000\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n";
        var item = new IcalNetCalendarMapper().Parse(ical, "dst@example.test", Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid()).Series;
        var actual = new IcalNetCalendarMapper().ExpandAsync(item, ical, DateTimeOffset.Parse("2027-03-01T00:00:00Z"), DateTimeOffset.Parse("2027-04-01T00:00:00Z"));
        Assert.Equal(new[]
        {
            DateTimeOffset.Parse("2027-03-01T14:00:00Z"),
            DateTimeOffset.Parse("2027-03-15T15:00:00Z"),
            DateTimeOffset.Parse("2027-03-22T13:00:00Z")
        }, actual.Select(occurrence => occurrence.Start));
    }

    [Fact]
    public void Untouched_raw_round_trip_preserves_alarms_and_x_properties_byte_for_byte()
    {
        const string ical = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:raw@example.test\r\nDTSTART:20270104T140000Z\r\nDTEND:20270104T150000Z\r\nX-CUSTOM-PROP:keep me\r\nBEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER:-PT15M\r\nDESCRIPTION:Reminder\r\nEND:VALARM\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n";
        var mapper = new IcalNetCalendarMapper();
        var model = mapper.Parse(ical, "raw@example.test");
        Assert.Equal(ical, mapper.Serialize(model));
    }

    [Fact]
    public void All_day_and_floating_events_parse_and_remain_round_trippable()
    {
        const string allDay = "BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:date@example.test\nDTSTART;VALUE=DATE:20270104\nDTEND;VALUE=DATE:20270105\nEND:VEVENT\nEND:VCALENDAR";
        const string floating = "BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:floating@example.test\nDTSTART:20270104T090000\nDTEND:20270104T100000\nEND:VEVENT\nEND:VCALENDAR";
        var mapper = new IcalNetCalendarMapper();
        Assert.Equal(allDay, mapper.Serialize(mapper.Parse(allDay, "date@example.test")));
        Assert.Equal(floating, mapper.Serialize(mapper.Parse(floating, "floating@example.test")));
    }

    [Fact]
    public void Generated_calendar_has_product_id_timezone_and_folded_lines_and_reparses()
    {
        const string source = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VTIMEZONE\r\nTZID:America/New_York\r\nBEGIN:STANDARD\r\nDTSTART:19701101T020000\r\nTZOFFSETFROM:-0400\r\nTZOFFSETTO:-0500\r\nRRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU\r\nEND:STANDARD\r\nBEGIN:DAYLIGHT\r\nDTSTART:19700308T020000\r\nTZOFFSETFROM:-0500\r\nTZOFFSETTO:-0400\r\nRRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU\r\nEND:DAYLIGHT\r\nEND:VTIMEZONE\r\nBEGIN:VEVENT\r\nUID:timezone@example.test\r\nDTSTART;TZID=America/New_York:20270315T090000\r\nDTEND;TZID=America/New_York:20270315T100000\r\nSUMMARY:Long title that is intentionally made long enough to require line folding in a standards compliant serialized calendar resource\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n";
        var mapper = new IcalNetCalendarMapper();
        var model = mapper.Parse(source, "timezone@example.test");
        model.Series.IcalRaw = null;
        var generated = mapper.Serialize(model);
        Assert.Contains("PRODID:-//Miautrix//Mail Server v2.6//EN", generated, StringComparison.Ordinal);
        Assert.Contains("BEGIN:VTIMEZONE", generated, StringComparison.Ordinal);
        Assert.All(generated.Split("\r\n"), line => Assert.True(System.Text.Encoding.UTF8.GetByteCount(line) <= 75, $"Long line: {line}"));
        var reparsed = Ical.Net.Calendar.Load(generated);
        Assert.Single(reparsed!.Events);
    }

    [Fact]
    public void Recurrence_count_and_until_bound_occurrences()
    {
        var mapper = new IcalNetCalendarMapper();
        const string count = "BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:count@example.test\nDTSTART:20270104T140000Z\nDTEND:20270104T150000Z\nRRULE:FREQ=WEEKLY;COUNT=3\nEND:VEVENT\nEND:VCALENDAR";
        const string until = "BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:until@example.test\nDTSTART:20270104T140000Z\nDTEND:20270104T150000Z\nRRULE:FREQ=WEEKLY;UNTIL=20270118T140000Z\nEND:VEVENT\nEND:VCALENDAR";
        var rangeStart = DateTimeOffset.Parse("2027-01-01T00:00:00Z");
        var rangeEnd = DateTimeOffset.Parse("2027-02-01T00:00:00Z");
        var countModel = mapper.Parse(count, "count@example.test");
        var untilModel = mapper.Parse(until, "until@example.test");
        Assert.Equal(3, mapper.ExpandAsync(countModel, rangeStart, rangeEnd).Count);
        Assert.Equal(3, mapper.ExpandAsync(untilModel, rangeStart, rangeEnd).Count);
    }
}
