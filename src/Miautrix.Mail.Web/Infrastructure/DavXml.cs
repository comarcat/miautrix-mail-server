using System.Xml;
using System.Xml.Linq;

namespace Miautrix.Mail.Web.Infrastructure;

public static class DavXml
{
    public const string Dav = "DAV:";
    public const string Cal = "urn:ietf:params:xml:ns:caldav";
    public const string CalendarServer = "http://calendarserver.org/ns/";
    public const string Apple = "http://apple.com/ns/ical/";
    public static async Task<XDocument> ReadAsync(HttpRequest request, CancellationToken ct)
    {
        if (request.ContentLength is > 65536) throw new InvalidDataException("DAV XML request too large.");
        using var memory = new MemoryStream();
        var buffer = new byte[8192]; int read;
        while ((read = await request.Body.ReadAsync(buffer, ct)) > 0) { if (memory.Length + read > 65536) throw new InvalidDataException("DAV XML request too large."); await memory.WriteAsync(buffer.AsMemory(0, read), ct); }
        memory.Position = 0;
        using var reader = XmlReader.Create(memory, new XmlReaderSettings { DtdProcessing = DtdProcessing.Prohibit, XmlResolver = null, MaxCharactersInDocument = 65536, Async = true });
        return await XDocument.LoadAsync(reader, LoadOptions.None, ct);
    }
    public static byte[] WriteMultiStatus(IEnumerable<(string Href, IReadOnlyList<XElement> Ok, IReadOnlyList<XElement> Missing)> resources)
    {
        XNamespace d = Dav;
        var root = new XElement(d + "multistatus", new XAttribute(XNamespace.Xmlns + "D", Dav), new XAttribute(XNamespace.Xmlns + "C", Cal), new XAttribute(XNamespace.Xmlns + "CS", CalendarServer), new XAttribute(XNamespace.Xmlns + "A", Apple));
        foreach (var item in resources)
        {
            var response = new XElement(d + "response", new XElement(d + "href", item.Href));
            if (item.Ok.Count > 0) response.Add(new XElement(d + "propstat", new XElement(d + "prop", item.Ok), new XElement(d + "status", "HTTP/1.1 200 OK")));
            if (item.Missing.Count > 0) response.Add(new XElement(d + "propstat", new XElement(d + "prop", item.Missing), new XElement(d + "status", "HTTP/1.1 404 Not Found")));
            root.Add(response);
        }
        return System.Text.Encoding.UTF8.GetBytes(new XDocument(new XDeclaration("1.0", "utf-8", null), root).ToString(SaveOptions.DisableFormatting));
    }
}
