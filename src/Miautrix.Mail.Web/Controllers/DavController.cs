using System.Security.Claims;
using System.Xml.Linq;
using Miautrix.Mail.Application.Mail;
using Miautrix.Mail.Security;
using Miautrix.Mail.Web.Infrastructure;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Miautrix.Mail.Persistence;

namespace Miautrix.Mail.Web.Controllers;

[ApiController]
[Route("")]
public sealed class DavController(ICalDavService dav, AppDbContext db) : ControllerBase
{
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
    public IActionResult Options() { if (!RoutePrincipalMatchesActor()) return NotFound(); Response.Headers["DAV"] = "1, 3, calendar-access"; Response.Headers.Allow = "OPTIONS, PROPFIND, PROPPATCH, REPORT, GET, PUT, DELETE"; return NoContent(); }

    [AcceptVerbs("PROPFIND")]
    [Route("dav/{**path}")]
    public async Task<IActionResult> PropFind(CancellationToken ct)
    {
        if (!RoutePrincipalMatchesActor()) return NotFound();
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

    [AcceptVerbs("MKCALENDAR", "MOVE", "COPY")][Route("dav/{**path}")] public IActionResult Forbidden() => RoutePrincipalMatchesActor() ? StatusCode(403) : NotFound();
    [AcceptVerbs("GET", "PUT", "DELETE", "REPORT", "PROPPATCH")]
    [Route("dav/{**path}")]
    public IActionResult NotImplementedDav()
    {
        if (!RoutePrincipalMatchesActor()) return NotFound();
        Response.Headers.Allow = "OPTIONS, PROPFIND, PROPPATCH, REPORT, GET, PUT, DELETE";
        if (Request.Method == "PROPPATCH") return StatusCode(403);
        var isResource = Request.Path.Value?.EndsWith(".ics", StringComparison.OrdinalIgnoreCase) == true;
        if (isResource && Request.Method is "GET" or "PUT" or "DELETE") return StatusCode(501);
        if (!isResource && Request.Method == "REPORT" && Request.Path.StartsWithSegments("/dav/calendars")) return StatusCode(501);
        return StatusCode(405);
    }
    [AcceptVerbs("POST", "PATCH", "HEAD", "TRACE", "CONNECT")][Route("dav/{**path}")] public IActionResult MethodNotAllowed() { if (!RoutePrincipalMatchesActor()) return NotFound(); Response.Headers.Allow = "OPTIONS, PROPFIND, PROPPATCH, REPORT, GET, PUT, DELETE"; return StatusCode(405); }
}
