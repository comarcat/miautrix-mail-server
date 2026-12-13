using Ical.Net;
using Ical.Net.CalendarComponents;
using Ical.Net.DataTypes;
using Ical.Net.Serialization;
using Miautrix.Mail.Domain;
using DomainCalendarEvent = Miautrix.Mail.Domain.CalendarEvent;

namespace Miautrix.Mail.Application.Mail;

public enum ICalendarMappingError { TooLarge, Malformed, UnsupportedComponent, MultipleUids, UidMismatch, MissingEvent }

public sealed class ICalendarMappingException(ICalendarMappingError error, string message, Exception? inner = null)
    : Exception(message, inner)
{
    public ICalendarMappingError Error { get; } = error;
}

public sealed record ICalendarMappedResource(DomainCalendarEvent Series, IReadOnlyList<DomainCalendarEvent> Exceptions,
    IReadOnlyList<CalendarEventAttendee> Attendees, string ClientText, bool ExternallyEdited, string? TimeZoneId = null);
public sealed record ICalendarOccurrence(DateTimeOffset Start, DateTimeOffset End, string Uid);

public interface ICalendarIcalMapper
{
    ICalendarMappedResource Parse(string clientText, string expectedUid);
    ICalendarMappedResource Parse(string clientText, string filenameUid, Guid tenantId, Guid userId, Guid eventId);
    string Serialize(ICalendarMappedResource model);
    string Serialize(DomainCalendarEvent calendarEvent, IReadOnlyList<CalendarEventAttendee> attendees);
    IReadOnlyList<ICalendarOccurrence> ExpandAsync(ICalendarMappedResource model, DateTimeOffset rangeStart, DateTimeOffset rangeEnd);
    IReadOnlyList<ICalendarOccurrence> ExpandAsync(DomainCalendarEvent calendarEvent, string clientText, DateTimeOffset rangeStart, DateTimeOffset rangeEnd);
}

/// <summary>RFC 5545 mapping for CalDAV resources. Client text is retained until a semantic edit.</summary>
public sealed class IcalNetCalendarMapper : ICalendarIcalMapper
{
    private const int MaxBytes = 1024 * 1024;

    public ICalendarMappedResource Parse(string clientText, string expectedUid) =>
        Parse(clientText, expectedUid, Guid.Empty, Guid.Empty, Guid.NewGuid());

    public ICalendarMappedResource Parse(string clientText, string filenameUid, Guid tenantId, Guid userId, Guid eventId)
    {
        ArgumentNullException.ThrowIfNull(clientText);
        if (System.Text.Encoding.UTF8.GetByteCount(clientText) > MaxBytes)
            throw new ICalendarMappingException(ICalendarMappingError.TooLarge, "Calendar resource exceeds 1 MiB.");
        if (clientText.Contains("BEGIN:VTODO", StringComparison.OrdinalIgnoreCase) || clientText.Contains("BEGIN:VJOURNAL", StringComparison.OrdinalIgnoreCase))
            throw new ICalendarMappingException(ICalendarMappingError.UnsupportedComponent, "Only VEVENT resources are supported.");
        try
        {
            var calendar = Calendar.Load(clientText) ?? throw new FormatException("Empty calendar.");
            var events = calendar.Events.ToList();
            if (events.Count == 0) throw new ICalendarMappingException(ICalendarMappingError.MissingEvent, "Calendar contains no VEVENT.");
            var uids = events.Select(e => e.Uid).Where(u => !string.IsNullOrWhiteSpace(u)).Distinct(StringComparer.Ordinal).ToList();
            if (uids.Count != 1) throw new ICalendarMappingException(ICalendarMappingError.MultipleUids, "Calendar resource must contain one UID.");
            if (!string.Equals(uids[0], filenameUid, StringComparison.Ordinal))
                throw new ICalendarMappingException(ICalendarMappingError.UidMismatch, "VEVENT UID does not match the resource name.");
            var master = events.FirstOrDefault(e => e.RecurrenceIdentifier is null) ?? events[0];
            var entity = Map(master, tenantId, userId, eventId, filenameUid, clientText);
            var exceptions = events.Where(e => e != master).Select((e, i) =>
            {
                var row = Map(e, tenantId, userId, Guid.NewGuid(), filenameUid, clientText);
                row.ParentEventId = eventId;
                row.RecurrenceId = e.RecurrenceIdentifier is null ? null : ToOffset(e.RecurrenceIdentifier.StartTime);
                return row;
            }).ToList();
            var attendees = master.Attendees.Select(a => new CalendarEventAttendee
            {
                Id = Guid.NewGuid(),
                TenantId = tenantId,
                EventId = eventId,
                Email = a.Value?.ToString().Replace("mailto:", "", StringComparison.OrdinalIgnoreCase) ?? string.Empty,
                DisplayName = a.CommonName,
                Role = a.Role?.ToString().ToLowerInvariant() ?? "required",
                ResponseStatus = a.ParticipationStatus?.ToString().ToLowerInvariant() ?? "needs_action"
            }).ToList();
            return new ICalendarMappedResource(entity, exceptions, attendees, clientText,
                master.RecurrenceRule is { Frequency: not FrequencyType.Daily and not FrequencyType.Weekly and not FrequencyType.Monthly } || events.Count > 1,
                master.DtStart?.TzId);
        }
        catch (ICalendarMappingException) { throw; }
        catch (Exception ex) { throw new ICalendarMappingException(ICalendarMappingError.Malformed, "Invalid iCalendar resource.", ex); }
    }

    public string Serialize(DomainCalendarEvent item, IReadOnlyList<CalendarEventAttendee> attendees)
        => Serialize(item, attendees, null);

    private static string Serialize(DomainCalendarEvent item, IReadOnlyList<CalendarEventAttendee> attendees, string? timeZoneId)
    {
        if (!string.IsNullOrEmpty(item.IcalRaw)) return item.IcalRaw;
        var calendar = new Calendar();
        calendar.ProductId = "-//Miautrix//Mail Server v2.6//EN";
        var e = new Ical.Net.CalendarComponents.CalendarEvent
        {
            Uid = item.Uid,
            Summary = item.Title,
            Description = item.Description,
            Location = item.Location,
            DtStart = timeZoneId is null ? new CalDateTime(item.StartTime.UtcDateTime, true) : new CalDateTime(TimeZoneInfo.ConvertTime(item.StartTime, TimeZoneInfo.FindSystemTimeZoneById(timeZoneId)).DateTime, timeZoneId),
            DtEnd = timeZoneId is null ? new CalDateTime(item.EndTime.UtcDateTime, true) : new CalDateTime(TimeZoneInfo.ConvertTime(item.EndTime, TimeZoneInfo.FindSystemTimeZoneById(timeZoneId)).DateTime, timeZoneId),
            Status = item.Status.Equals("cancelled", StringComparison.OrdinalIgnoreCase) ? "CANCELLED" : item.Status.ToUpperInvariant(),
            Transparency = item.ShowAs.Equals("free", StringComparison.OrdinalIgnoreCase) ? "TRANSPARENT" : "OPAQUE",
            Sequence = item.Sequence
        };
        if (timeZoneId is not null) calendar.TimeZones.Add(Ical.Net.CalendarComponents.VTimeZone.FromDateTimeZone(timeZoneId));
        if (!string.IsNullOrWhiteSpace(item.Organizer)) e.Organizer = new Organizer("mailto:" + item.Organizer);
        foreach (var a in attendees)
        {
            var attendee = new Ical.Net.DataTypes.Attendee { Value = new Uri("mailto:" + a.Email), CommonName = a.DisplayName };
            e.Attendees.Add(attendee);
        }
        if (item.RecurrenceFrequency is not null)
        {
            var frequency = item.RecurrenceFrequency.ToLowerInvariant() switch
            {
                "daily" => FrequencyType.Daily,
                "weekly" => FrequencyType.Weekly,
                "monthly" => FrequencyType.Monthly,
                _ => (FrequencyType?)null
            };
            if (frequency.HasValue)
            {
                var rule = new RecurrencePattern(frequency.Value, Math.Max(item.RecurrenceInterval, 1));
                if (item.RecurrenceUntil.HasValue) rule.Until = new CalDateTime(item.RecurrenceUntil.Value.UtcDateTime, true);
                e.RecurrenceRule = rule;
            }
        }
        calendar.Events.Add(e);
        return FoldLines(new CalendarSerializer().SerializeToString(calendar)!);
    }

    public string Serialize(ICalendarMappedResource model)
    {
        ArgumentNullException.ThrowIfNull(model);
        if (!string.IsNullOrEmpty(model.Series.IcalRaw)) return model.Series.IcalRaw;
        return Serialize(model.Series, model.Attendees, model.TimeZoneId);
    }

    public IReadOnlyList<ICalendarOccurrence> ExpandAsync(ICalendarMappedResource model, DateTimeOffset rangeStart, DateTimeOffset rangeEnd)
    {
        ArgumentNullException.ThrowIfNull(model);
        return ExpandAsync(model.Series, model.Series.IcalRaw ?? Serialize(model), rangeStart, rangeEnd);
    }

    public IReadOnlyList<ICalendarOccurrence> ExpandAsync(DomainCalendarEvent item, string clientText, DateTimeOffset rangeStart, DateTimeOffset rangeEnd)
    {
        if (rangeEnd <= rangeStart) return Array.Empty<ICalendarOccurrence>();
        var parsed = Calendar.Load(clientText)!;
        var result = new List<ICalendarOccurrence>();
        var duration = item.EndTime - item.StartTime;
        foreach (var master in parsed.Events.Where(e => e.RecurrenceIdentifier is null))
        {
            foreach (var occurrence in master.GetOccurrences(new CalDateTime(rangeStart.UtcDateTime, true), new Ical.Net.Evaluation.EvaluationOptions()))
            {
                var current = ToOffset(occurrence.Period.StartTime);
                if (current >= rangeEnd) break;
                if (current >= rangeStart && !IsExcluded(clientText, current))
                {
                    var end = occurrence.Period.EndTime is null ? current + duration : ToOffset(occurrence.Period.EndTime);
                    result.Add(new ICalendarOccurrence(current, end, item.Uid));
                }
                if (result.Count > 10000) break;
            }
        }
        foreach (var exception in parsed.Events.Where(e => e.RecurrenceIdentifier is not null))
        {
            var originalStart = ToOffset(exception.RecurrenceIdentifier!.StartTime);
            result.RemoveAll(o => o.Start == originalStart);
            var movedStart = ToOffset(exception.DtStart!);
            if (movedStart >= rangeStart && movedStart < rangeEnd) result.Add(new ICalendarOccurrence(movedStart, ToOffset(exception.DtEnd!), item.Uid));
        }
        return result.OrderBy(x => x.Start).ToArray();
    }

    private static DomainCalendarEvent Map(Ical.Net.CalendarComponents.CalendarEvent e, Guid tenantId, Guid userId, Guid id, string uid, string raw) => new()
    {
        Id = id,
        TenantId = tenantId,
        UserId = userId,
        Uid = uid,
        IcalRaw = raw,
        Title = e.Summary ?? string.Empty,
        Description = e.Description,
        Location = e.Location,
        StartTime = ToOffset(e.DtStart!),
        EndTime = ToOffset(e.DtEnd!),
        Organizer = e.Organizer?.Value?.ToString().Replace("mailto:", "", StringComparison.OrdinalIgnoreCase),
        Status = e.Status?.ToLowerInvariant() ?? "confirmed",
        ShowAs = e.Transparency == "TRANSPARENT" ? "free" : "busy",
        Sequence = e.Sequence,
        RecurrenceFrequency = e.RecurrenceRule?.Frequency switch
        {
            FrequencyType.Daily => "daily",
            FrequencyType.Weekly => "weekly",
            FrequencyType.Monthly => "monthly",
            _ => null
        },
        RecurrenceInterval = e.RecurrenceRule?.Interval ?? 1,
        RecurrenceUntil = e.RecurrenceRule?.Until is null ? null : ToOffset(e.RecurrenceRule.Until)
    };

    private static DateTimeOffset ToOffset(CalDateTime value) => new(DateTime.SpecifyKind(value.AsUtc, DateTimeKind.Utc));

    private static string FoldLines(string text)
    {
        var output = new System.Text.StringBuilder(text.Length + 32);
        foreach (var line in text.Split("\r\n", StringSplitOptions.None))
        {
            var bytes = 0;
            foreach (var rune in line.EnumerateRunes())
            {
                var runeBytes = rune.Utf8SequenceLength;
                if (bytes + runeBytes > 75)
                {
                    output.Append("\r\n ");
                    bytes = 1;
                }
                output.Append(rune.ToString());
                bytes += runeBytes;
            }
            output.Append("\r\n");
        }
        return output.ToString();
    }

    private static bool IsExcluded(string text, DateTimeOffset start)
    {
        var stamp = start.UtcDateTime.ToString("yyyyMMdd'T'HHmmss'Z'", System.Globalization.CultureInfo.InvariantCulture);
        return text.Replace("\r\n ", string.Empty, StringComparison.Ordinal).Replace("\n ", string.Empty, StringComparison.Ordinal)
            .Split('\n').Where(line => line.StartsWith("EXDATE", StringComparison.OrdinalIgnoreCase))
            .SelectMany(line => line[(line.IndexOf(':') + 1)..].TrimEnd('\r').Split(','))
            .Any(value => string.Equals(value.Trim(), stamp, StringComparison.OrdinalIgnoreCase));
    }
}

