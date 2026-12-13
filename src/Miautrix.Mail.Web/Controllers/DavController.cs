using System.Security.Claims;
using System.Xml.Linq;
using Miautrix.Mail.Application.Mail;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Security;
using Miautrix.Mail.Web.Infrastructure;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Miautrix.Mail.Web.Controllers;

[ApiController]
[Route("")]
public sealed class DavController(ICalDavService dav, ICalendarSyncService sync, AppDbContext db, IOptions<DavRateLimitOptions> rateLimitOptions) : ControllerBase
{
    private static readonly System.Collections.Concurrent.ConcurrentDictionary<Guid, Queue<DateTimeOffset>> RequestBuckets = new();
    private Guid Actor => Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : Guid.Empty;
    private Guid Tenant => Guid.TryParse(User.FindFirstValue("tenant_id"), out var id) ? id : Guid.Empty;
    private static string Principal(Guid id) => $"/dav/principals/{id:D}/";
    private static string Home(Guid id) => $"/dav/calendars/{id:D}/";
    private bool RoutePrincipalMatchesActor()
    {
        var parts = Request.Path.Value?.Split('/', StringSplitOptions.RemoveEmptyEntries) ?? Array.Empty<string>();
        if (parts.Length < 3 || parts[0] != "dav" || parts[1] is not ("principals" or "calendars")) return true;
        return Guid.TryParseExact(parts[2], "D", out var routeUser) && routeUser == Actor;
    }

    [HttpGet(".well-known/caldav")]
    public IActionResult Discovery() => RedirectPermanent("/dav/");

    [AcceptVerbs("OPTIONS")]
    [Route("dav/{**path}")]
    public IActionResult Options() { if (!RoutePrincipalMatchesActor()) return NotFound(); if (!CheckLimit()) return StatusCode(429); Response.Headers["DAV"] = "1, 3, calendar-access"; Response.Headers.Allow = "OPTIONS, PROPFIND, PROPPATCH, REPORT, GET, PUT, DELETE"; return NoContent(); }

    [AcceptVerbs("PROPFIND")]
    [Route("dav/{**path}")]
    public async Task<IActionResult> PropFind(CancellationToken ct)
    {
        if (!RoutePrincipalMatchesActor()) return NotFound();
        if (!CheckLimit()) return StatusCode(429);
        var depth = Request.Headers["Depth"].ToString(); if (depth is not ("0" or "1")) return StatusCode(403);
        XDocument request;
        try { request = await DavXml.ReadAsync(Request, ct); } catch { return BadRequest(); }
        XNamespace d = DavXml.Dav; XNamespace c = DavXml.Cal; XNamespace cs = DavXml.CalendarServer; XNamespace a = DavXml.Apple;
        var wanted = request.Root?.Element(d + "prop")?.Elements().Select(x => x.Name).ToHashSet() ?? new HashSet<XName>();
        var path = Request.Path.Value!.TrimEnd('/'); if (path.Length == 0) path = "/";
        var principalPath = Principal(Actor); var homePath = Home(Actor);
        var resources = new List<(string Href, IReadOnlyList<XElement> Ok, IReadOnlyList<XElement> Missing)>();
        async Task Add(string href, string kind, CalendarCollectionDto? collection = null)
        {
            var ok = new List<XElement>(); var missing = new List<XElement>();
            void Property(XName name, XElement? value) { if (!wanted.Contains(name)) return; if (value is null) missing.Add(new XElement(name)); else ok.Add(value); }
            Property(d + "resourcetype", kind switch { "principal" => new XElement(d + "resourcetype", new XElement(d + "principal")), "home" => new XElement(d + "resourcetype", new XElement(d + "collection")), "collection" => new XElement(d + "resourcetype", new XElement(d + "collection"), new XElement(c + "calendar")), _ => null });
            Property(d + "displayname", collection is not null ? new XElement(d + "displayname", collection.DisplayName) : kind == "principal" ? new XElement(d + "displayname", await db.Users.Where(x => x.TenantId == Tenant && x.Id == Actor).Select(x => x.Name).FirstOrDefaultAsync(ct) ?? "") : null);
            Property(d + "current-user-principal", kind is "root" or "principal" ? new XElement(d + "current-user-principal", new XElement(d + "href", principalPath)) : null);
            Property(c + "calendar-home-set", kind == "principal" ? new XElement(c + "calendar-home-set", new XElement(d + "href", homePath)) : null);
            Property(c + "calendar-user-address-set", kind == "principal" ? new XElement(c + "calendar-user-address-set", new XElement(d + "href", "mailto:" + (await db.Users.Where(x => x.TenantId == Tenant && x.Id == Actor).Select(x => x.Email).FirstOrDefaultAsync(ct) ?? ""))) : null);
            Property(d + "getetag", collection is not null ? new XElement(d + "getetag", $"W/\"{collection.ChangeId}\"") : null);
            Property(cs + "getctag", collection is not null ? new XElement(cs + "getctag", collection.ChangeId) : null);
            Property(d + "sync-token", collection is not null ? new XElement(d + "sync-token", $"urn:uuid:{Tenant:D}:{collection.OwnerId:D}:default:{collection.ChangeId}") : null);
            Property(c + "supported-calendar-component-set", collection is not null ? new XElement(c + "supported-calendar-component-set", new XElement(c + "comp", new XAttribute("name", "VEVENT"))) : null);
            Property(c + "supported-calendar-data", collection is not null ? new XElement(c + "supported-calendar-data", new XAttribute("content-type", "text/calendar"), new XAttribute("version", "2.0")) : null);
            Property(a + "calendar-color", collection is not null ? new XElement(a + "calendar-color", collection.Color) : null);
            Property(d + "current-user-privilege-set", collection is not null ? new XElement(d + "current-user-privilege-set", new XElement(d + "privilege", new XElement(d + "read")), collection.CanWrite ? new XElement(d + "privilege", new XElement(d + "write-content")) : null, collection.CanWrite ? new XElement(d + "privilege", new XElement(d + "write-properties")) : null) : null);
            resources.Add((href, ok, missing));
        }
        try
        {
            if (path == "/dav") { await Add("/dav/", "root"); if (depth == "1") await Add(principalPath, "principal"); }
            else if (path == $"/dav/principals/{Actor:D}") await Add(principalPath, "principal");
            else if (path == $"/dav/calendars/{Actor:D}") { await Add(homePath, "home"); if (depth == "1") foreach (var col in await dav.ListCollectionsAsync(Tenant, Actor, ct)) await Add($"/dav/calendars/{Actor:D}/{(col.OwnerId == Actor ? "default" : "shared-" + col.OwnerId.ToString("D"))}/", "collection", col); }
            else if (path == $"/dav/calendars/{Actor:D}/default") await Add($"/dav/calendars/{Actor:D}/default/", "collection", await dav.GetCollectionAsync(Tenant, Actor, Actor, ct));
            else if (path.StartsWith($"/dav/calendars/{Actor:D}/shared-", StringComparison.Ordinal)) { if (!Guid.TryParse(path.Split("shared-").Last(), out var owner)) return NotFound(); await Add(path + "/", "collection", await dav.GetCollectionAsync(Tenant, Actor, owner, ct)); }
            else return NotFound();
        }
        catch (ResourceNotFoundException) { return NotFound(); }
        Response.ContentType = "application/xml; charset=utf-8"; return new ContentResult { StatusCode = 207, Content = System.Text.Encoding.UTF8.GetString(DavXml.WriteMultiStatus(resources)), ContentType = Response.ContentType };
    }

    [AcceptVerbs("PROPPATCH")]
    [Route("dav/calendars/{userId:guid}/default/")]
    public async Task<IActionResult> PropPatch(Guid userId, CancellationToken ct)
    {
        if (!RoutePrincipalMatchesActor()) return NotFound();
        if (!CheckLimit()) return StatusCode(429);
        if (userId != Actor) return NotFound(); XNamespace d = DavXml.Dav; XNamespace a = DavXml.Apple;
        XDocument doc; try { doc = await DavXml.ReadAsync(Request, ct); } catch { return BadRequest(); }
        var set = doc.Descendants(d + "set").Descendants(d + "prop").FirstOrDefault(); if (set is null) return StatusCode(403);
        var allowed = new[] { d + "displayname", a + "calendar-color" }; if (set.Elements().Any(x => !allowed.Contains(x.Name))) return StatusCode(403);
        var display = set.Element(d + "displayname")?.Value; var color = set.Element(a + "calendar-color")?.Value;
        try { await dav.UpsertCollectionSettingsAsync(Tenant, Actor, userId, display, color, ct); } catch (ResourceNotFoundException) { return StatusCode(403); }
        var okProps = new List<XElement>();
        if (display is not null) okProps.Add(new XElement(d + "displayname", display));
        if (color is not null) okProps.Add(new XElement(a + "calendar-color", color));
        var body = DavXml.WriteMultiStatus(new[] { ($"/dav/calendars/{Actor:D}/default/", (IReadOnlyList<XElement>)okProps, (IReadOnlyList<XElement>)Array.Empty<XElement>()) });
        return new ContentResult { StatusCode = 207, Content = System.Text.Encoding.UTF8.GetString(body), ContentType = "application/xml; charset=utf-8" };
    }

    [AcceptVerbs("MKCALENDAR", "MOVE", "COPY")][Route("dav/{**path}")] public IActionResult Forbidden() { if (!RoutePrincipalMatchesActor()) return NotFound(); if (!CheckLimit()) return StatusCode(429); return StatusCode(403); }
    [AcceptVerbs("GET", "PUT", "DELETE", "REPORT", "PROPPATCH")]
    [Route("dav/{**path}")]
    public async Task<IActionResult> NotImplementedDav(CancellationToken ct)
    {
        if (!RoutePrincipalMatchesActor()) return NotFound();
        Response.Headers.Allow = "OPTIONS, PROPFIND, PROPPATCH, REPORT, GET, PUT, DELETE";
        if (Request.Method == "PROPPATCH") return StatusCode(403);
        if (!CheckLimit()) return StatusCode(429);
        var parts = Request.Path.Value?.Split('/', StringSplitOptions.RemoveEmptyEntries) ?? Array.Empty<string>();
        if (parts.Length >= 4 && parts[0] == "dav" && parts[1] == "calendars" && Guid.TryParse(parts[2], out var pathActor) && pathActor == Actor)
        {
            var collection = parts[3] == "default" ? "default" : parts[3].StartsWith("shared-", StringComparison.Ordinal) ? "default" : string.Empty;
            var owner = parts[3] == "default" ? Actor : Guid.TryParse(parts[3].Replace("shared-", "", StringComparison.Ordinal), out var shared) ? shared : Guid.Empty;
            if (owner == Guid.Empty || collection.Length == 0) return NotFound();
            if (Request.Method is "GET" or "PUT" or "DELETE")
            {
                if (parts.Length < 5) return NotFound();
                if (!parts[^1].EndsWith(".ics", StringComparison.OrdinalIgnoreCase)) return NotFound();
                var uid = Uri.UnescapeDataString(parts[^1][..^4]);
                try
                {
                    if (Request.Method == "GET")
                    {
                        var item = await dav.GetAsync(Tenant, Actor, owner, collection, uid, ct); if (item is null) return NotFound();
                        Response.Headers.ETag = item.Event.Etag; Response.ContentType = "text/calendar; charset=utf-8"; return Content(item.CalendarData, Response.ContentType);
                    }
                    if (Request.Method == "PUT")
                    {
                        if (Request.ContentLength is > 1048576) return StatusCode(413);
                        using var reader = new StreamReader(Request.Body); var buffer = new char[8192]; var builder = new System.Text.StringBuilder(); int read;
                        while ((read = await reader.ReadAsync(buffer.AsMemory(), ct)) > 0) { builder.Append(buffer, 0, read); if (System.Text.Encoding.UTF8.GetByteCount(builder.ToString()) > 1048576) return StatusCode(413); }
                        var body = builder.ToString();
                        var result = await dav.PutAsync(Tenant, Actor, owner, collection, uid, body, Request.Headers.IfMatch.FirstOrDefault(), Request.Headers.IfNoneMatch == "*", ct);
                        if (result.PreconditionFailed) return result.UidConflict ? NoUidConflict($"{Request.Path}") : EmptyPrecondition();
                        Response.Headers.ETag = result.Resource?.Event.Etag ?? ""; return StatusCode(result.StatusCode);
                    }
                    var deleted = await dav.DeleteAsync(Tenant, Actor, owner, collection, uid, Request.Headers.IfMatch.FirstOrDefault(), ct);
                    return deleted.PreconditionFailed ? EmptyPrecondition() : NoContent();
                }
                catch (DavWriteForbiddenException) { return StatusCode(403); }
                catch (ResourceNotFoundException) { return NotFound(); }
                catch (ICalendarMappingException ex)
                {
                    if (ex.Error == ICalendarMappingError.TooLarge) return StatusCode(413);
                    return MappingError(ex.Error);
                }
            }
            if (Request.Method == "REPORT")
            {
                try { return await Report(owner, collection, ct); }
                catch (DavSyncTokenException) { return SyncTokenError(); }
                catch (ResourceNotFoundException) { return NotFound(); }
                catch (InvalidOperationException) { return LimitReportResults(); }
            }
        }
        return StatusCode(405);
    }

    private bool CheckLimit()
    {
        var now = DateTimeOffset.UtcNow; var bucket = RequestBuckets.GetOrAdd(Actor, _ => new Queue<DateTimeOffset>());
        lock (bucket)
        {
            while (bucket.Count > 0 && now - bucket.Peek() >= TimeSpan.FromMinutes(1)) bucket.Dequeue();
            if (bucket.Count >= rateLimitOptions.Value.RequestsPerMinute || bucket.Count(x => now - x < TimeSpan.FromSeconds(1)) >= rateLimitOptions.Value.BurstRequestsPerSecond)
            {
                Response.Headers.RetryAfter = bucket.Count >= rateLimitOptions.Value.RequestsPerMinute ? "60" : "1"; return false;
            }
            bucket.Enqueue(now); return true;
        }
    }

    private IActionResult NoUidConflict(string href)
    {
        XNamespace d = DavXml.Dav; XNamespace c = DavXml.Cal;
        Response.ContentType = "application/xml; charset=utf-8";
        return new ContentResult { StatusCode = 412, ContentType = Response.ContentType, Content = new XElement(d + "error", new XElement(c + "no-uid-conflict", new XElement(d + "href", href))).ToString() };
    }

    private IActionResult EmptyPrecondition()
    {
        var statusPages = HttpContext.Features.Get<IStatusCodePagesFeature>(); if (statusPages is not null) statusPages.Enabled = false;
        return new ContentResult { StatusCode = 412, Content = string.Empty, ContentType = null };
    }

    private IActionResult MappingError(ICalendarMappingError error)
    {
        XNamespace d = DavXml.Dav; XNamespace c = DavXml.Cal;
        var condition = error == ICalendarMappingError.UnsupportedComponent ? "supported-calendar-component" : "valid-calendar-data";
        Response.ContentType = "application/xml; charset=utf-8";
        return new ContentResult { StatusCode = 403, ContentType = Response.ContentType, Content = new XElement(d + "error", new XElement(c + condition)).ToString() };
    }

    private IActionResult SyncTokenError()
    {
        XNamespace d = DavXml.Dav; XNamespace c = DavXml.Cal; Response.ContentType = "application/xml; charset=utf-8";
        return new ContentResult { StatusCode = 403, ContentType = Response.ContentType, Content = new XElement(d + "error", new XElement(c + "valid-sync-token")).ToString() };
    }

    private IActionResult LimitReportResults()
    {
        XNamespace d = DavXml.Dav; XNamespace c = DavXml.Cal; Response.ContentType = "application/xml; charset=utf-8";
        return new ContentResult { StatusCode = 507, ContentType = Response.ContentType, Content = new XElement(d + "error", new XElement(c + "number-of-matches-within-limits")).ToString() };
    }

    private async Task<IActionResult> Report(Guid owner, string collection, CancellationToken ct)
    {
        var doc = await DavXml.ReadAsync(Request, ct); XNamespace d = DavXml.Dav; XNamespace c = DavXml.Cal;
        var root = doc.Root; if (root is null) return BadRequest();
        var requested = root.Element(d + "prop")?.Elements().Select(x => x.Name).ToHashSet() ?? new HashSet<XName>();
        var rows = new List<(string Href, IReadOnlyList<XElement> Ok, IReadOnlyList<XElement> Missing)>();
        void Add(CalendarResourceDto? item, string href)
        {
            if (item is null) { rows.Add((href, Array.Empty<XElement>(), requested.Select(n => new XElement(n)).ToArray())); return; }
            var props = new List<XElement>(); if (requested.Contains(d + "getetag")) props.Add(new XElement(d + "getetag", item.Event.Etag));
            if (requested.Contains(c + "calendar-data")) props.Add(new XElement(c + "calendar-data", item.CalendarData));
            rows.Add((href, props, Array.Empty<XElement>()));
        }
        if (root.Name == c + "calendar-query")
        {
            var range = root.Descendants(c + "time-range").FirstOrDefault();
            if (range is null) return BadRequest();
            var start = ParseDate(range.Attribute("start")?.Value); var end = ParseDate(range.Attribute("end")?.Value);
            var result = await dav.QueryAsync(Tenant, Actor, owner, collection, start, end, ct);
            foreach (var item in result) Add(item, $"/dav/calendars/{Actor:D}/{(owner == Actor ? "default" : "shared-" + owner.ToString("D"))}/{Uri.EscapeDataString(item.Event.Uid)}.ics");
        }
        else if (root.Name == c + "calendar-multiget")
        {
            var hrefs = root.Elements(d + "href").Select(x => x.Value).ToList();
            foreach (var href in hrefs)
            {
                var uid = Uri.UnescapeDataString(href.Split('/').LastOrDefault()?.Replace(".ics", "", StringComparison.OrdinalIgnoreCase) ?? "");
                Add(await dav.GetAsync(Tenant, Actor, owner, collection, uid, ct), href);
            }
        }
        else if (root.Name == d + "sync-collection")
        {
            var token = root.Element(d + "sync-token")?.Value; var result = await sync.SyncSinceAsync(Tenant, Actor, owner, collection, token, 2000, ct);
            foreach (var item in result.Entries)
            {
                var href = $"/dav/calendars/{Actor:D}/{(owner == Actor ? "default" : "shared-" + owner.ToString("D"))}/{Uri.EscapeDataString(item.Uid)}.ics";
                if (item.Deleted) rows.Add((href, Array.Empty<XElement>(), requested.Select(n => new XElement(n)).ToArray())); else Add(item.Resource, href);
            }
            var xml = System.Text.Encoding.UTF8.GetString(DavXml.WriteMultiStatus(rows)); var xdoc = XDocument.Parse(xml); xdoc.Root!.Add(new XElement(d + "sync-token", $"urn:uuid:{Tenant:D}:{owner:D}:{collection}:{result.NewToken}"));
            Response.ContentType = "application/xml; charset=utf-8"; return new ContentResult { StatusCode = 207, Content = xdoc.ToString(), ContentType = Response.ContentType };
        }
        else return StatusCode(405);
        if (rows.Count > 2000) return LimitReportResults();
        Response.ContentType = "application/xml; charset=utf-8"; return new ContentResult { StatusCode = 207, Content = System.Text.Encoding.UTF8.GetString(DavXml.WriteMultiStatus(rows)), ContentType = Response.ContentType };
    }
    private static DateTimeOffset ParseDate(string? value) => DateTimeOffset.ParseExact(value ?? "", "yyyyMMdd'T'HHmmss'Z'", System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.AssumeUniversal | System.Globalization.DateTimeStyles.AdjustToUniversal);
    [AcceptVerbs("POST", "PATCH", "HEAD", "TRACE", "CONNECT")][Route("dav/{**path}")] public IActionResult MethodNotAllowed() { if (!RoutePrincipalMatchesActor()) return NotFound(); if (!CheckLimit()) return StatusCode(429); Response.Headers.Allow = "OPTIONS, PROPFIND, PROPPATCH, REPORT, GET, PUT, DELETE"; return StatusCode(405); }
}
