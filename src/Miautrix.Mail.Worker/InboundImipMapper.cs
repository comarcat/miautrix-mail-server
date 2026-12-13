using System.Globalization;
using System.Text;
using Ical.Net;

namespace Miautrix.Mail.Worker;

internal sealed record InboundImipComponent(string Method, string Uid, string? Attendee, string? PartStat, DateTimeOffset? Start, DateTimeOffset? End);

internal interface IInboundImipMapper
{
    InboundImipComponent? Parse(string calendarText, string? methodParameter);
}

/// <summary>Minimal REPLY/COUNTER mapper. C4 can replace this implementation with its full mapper.</summary>
internal sealed class InboundImipMapper : IInboundImipMapper
{
    public InboundImipComponent? Parse(string calendarText, string? methodParameter)
    {
        if (string.IsNullOrWhiteSpace(calendarText)) return null;
        _ = Ical.Net.Calendar.Load(calendarText); // Reject malformed iCalendar through the selected iCalendar library.
        var lines = Unfold(calendarText).Split('\n', StringSplitOptions.RemoveEmptyEntries);
        var method = Value(lines, "METHOD") ?? methodParameter;
        var uid = Value(lines, "UID");
        var attendeeLine = lines.FirstOrDefault(line => line.StartsWith("ATTENDEE", StringComparison.OrdinalIgnoreCase));
        var attendee = attendeeLine?.Split(':', 2).ElementAtOrDefault(1)?.Trim().Replace("mailto:", "", StringComparison.OrdinalIgnoreCase);
        var partStat = attendeeLine?.Split(';').FirstOrDefault(part => part.StartsWith("PARTSTAT=", StringComparison.OrdinalIgnoreCase))?.Split('=', 2).ElementAtOrDefault(1)?.Split(':', 2)[0];
        var start = ParseDate(Value(lines, "DTSTART"));
        var end = ParseDate(Value(lines, "DTEND"));
        return string.IsNullOrWhiteSpace(method) || string.IsNullOrWhiteSpace(uid)
            ? null
            : new(method.Trim().ToUpperInvariant(), uid.Trim(), attendee, partStat, start, end);
    }

    private static string? Value(IEnumerable<string> lines, string property) => lines
        .FirstOrDefault(line => line.StartsWith(property + ":", StringComparison.OrdinalIgnoreCase) || line.StartsWith(property + ";", StringComparison.OrdinalIgnoreCase))?
        .Split(':', 2).ElementAtOrDefault(1)?.Trim();

    private static string Unfold(string value) => value.Replace("\r\n ", "", StringComparison.Ordinal).Replace("\r\n\t", "", StringComparison.Ordinal).Replace('\r', '\n');

    private static DateTimeOffset? ParseDate(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        var formats = new[] { "yyyyMMdd'T'HHmmss'Z'", "yyyyMMdd'T'HHmmss", "yyyyMMdd" };
        return DateTime.TryParseExact(value, formats, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out var date)
            ? new DateTimeOffset(date, TimeSpan.Zero)
            : null;
    }
}

internal static class InboundImipAuthenticationGate
{
    public static bool IsAuthenticated(string rawMessage, string? authservId, string attendeeAddress)
    {
        if (string.IsNullOrWhiteSpace(authservId)) return false;
        var headers = rawMessage.Split(["\r\n\r\n", "\n\n"], 2, StringSplitOptions.None)[0]
            .Replace("\r\n ", " ", StringComparison.Ordinal).Replace("\r\n\t", " ", StringComparison.Ordinal);
        var result = headers.Split(["\r\n", "\n"], StringSplitOptions.None)
            .FirstOrDefault(line => line.StartsWith("Authentication-Results:", StringComparison.OrdinalIgnoreCase));
        if (result is null) return false;
        var value = result[(result.IndexOf(':') + 1)..].Trim();
        var segments = value.Split(';', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
        if (segments.Length < 2 || !segments[0].Equals(authservId, StringComparison.OrdinalIgnoreCase)) return false;
        if (segments.Skip(1).Any(segment => segment.StartsWith("dmarc=pass", StringComparison.OrdinalIgnoreCase))) return true;
        var attendeeDomain = attendeeAddress.Split('@').LastOrDefault()?.TrimEnd('.').ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(attendeeDomain)) return false;
        return segments.Skip(1).Any(segment =>
        {
            var fields = segment.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries);
            if (fields.Length == 0 || !fields[0].Equals("spf=pass", StringComparison.OrdinalIgnoreCase) && !fields[0].Equals("dkim=pass", StringComparison.OrdinalIgnoreCase)) return false;
            var property = fields[0].StartsWith("spf", StringComparison.OrdinalIgnoreCase) ? "smtp.mailfrom=" : "header.d=";
            var domain = fields.Skip(1).FirstOrDefault(field => field.StartsWith(property, StringComparison.OrdinalIgnoreCase))?.Split('=', 2).ElementAtOrDefault(1);
            if (domain?.Contains('@') == true) domain = domain[(domain.LastIndexOf('@') + 1)..];
            domain = domain?.Trim('<', '>', '.').ToLowerInvariant();
            return domain is not null && (domain == attendeeDomain || attendeeDomain.EndsWith("." + domain, StringComparison.Ordinal));
        });
    }
}
