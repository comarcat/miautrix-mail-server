using System.Net;
using System.Net.Http.Headers;
using System.Text;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Identity;
using Miautrix.Mail.Persistence;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using DomainEntity = Miautrix.Mail.Domain.Domain;

namespace Miautrix.Mail.ProtocolTests.Dav;

public sealed class DavCoreProtocolTests
{
    [Fact]
    public async Task Authenticated_discovery_options_and_propfind_work_over_https()
    {
        var connection = Environment.GetEnvironmentVariable("MIAUTRIX_DB_CONNECTION") ?? throw new InvalidOperationException("MIAUTRIX_DB_CONNECTION is required.");
        var (tenant, user, email) = await Seed(connection);
        var oldStorage = Environment.GetEnvironmentVariable("MIAUTRIX_STORAGE_DIR"); var storage = Path.Combine(Path.GetTempPath(), "miautrix-dav-core-" + Guid.NewGuid().ToString("N"));
        Environment.SetEnvironmentVariable("MIAUTRIX_STORAGE_DIR", storage);
        try
        {
            using var factory = new WebApplicationFactory<Miautrix.Mail.Web.Program>().WithWebHostBuilder(builder => builder.UseEnvironment("Testing"));
            using var client = factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false, BaseAddress = new Uri("https://localhost") });
            var auth = new AuthenticationHeaderValue("Basic", Convert.ToBase64String(Encoding.UTF8.GetBytes(email + ":dav-core-password")));
            using var wellKnown = new HttpRequestMessage(HttpMethod.Get, "/.well-known/caldav"); wellKnown.Headers.Authorization = auth;
            using var redirect = await client.SendAsync(wellKnown);
            Assert.Equal(HttpStatusCode.MovedPermanently, redirect.StatusCode); Assert.Equal("/dav/", redirect.Headers.Location?.OriginalString);
            using var options = new HttpRequestMessage(HttpMethod.Options, "/dav/"); options.Headers.Authorization = auth;
            using var caps = await client.SendAsync(options); Assert.Equal(HttpStatusCode.NoContent, caps.StatusCode); Assert.Contains("calendar-access", caps.Headers.GetValues("DAV").Single());
            const string properties = "<d:propfind xmlns:d=\"DAV:\" xmlns:c=\"urn:ietf:params:xml:ns:caldav\" xmlns:cs=\"http://calendarserver.org/ns/\" xmlns:a=\"http://apple.com/ns/ical/\"><d:prop><d:resourcetype/><d:displayname/><d:current-user-principal/><c:calendar-home-set/><c:calendar-user-address-set/><d:getetag/><cs:getctag/><d:sync-token/><c:supported-calendar-component-set/><c:supported-calendar-data/><a:calendar-color/><d:current-user-privilege-set/><x:unknown xmlns:x=\"urn:unknown\"/></d:prop></d:propfind>";
            using var root = await Propfind(client, "/dav/", "0", properties, auth);
            Assert.Equal((HttpStatusCode)207, root.StatusCode); Assert.Contains($"/dav/principals/{user:D}/", await root.Content.ReadAsStringAsync());
            using var principal = await Propfind(client, $"/dav/principals/{user:D}/", "0", properties, auth);
            var principalBody = await principal.Content.ReadAsStringAsync(); Assert.Equal((HttpStatusCode)207, principal.StatusCode);
            Assert.Contains($"/dav/calendars/{user:D}/", principalBody); Assert.Contains("mailto:" + email, principalBody);
            using var home = await Propfind(client, $"/dav/calendars/{user:D}/", "1", properties, auth);
            var homeBody = await home.Content.ReadAsStringAsync(); Assert.Equal((HttpStatusCode)207, home.StatusCode); Assert.Contains("/default/", homeBody);
            Assert.Contains("404 Not Found", homeBody); // Unknown properties use a separate propstat.
            using var calendar = await Propfind(client, $"/dav/calendars/{user:D}/default/", "0", properties, auth);
            var calendarBody = await calendar.Content.ReadAsStringAsync(); Assert.Equal((HttpStatusCode)207, calendar.StatusCode);
            Assert.Contains("Calendario", calendarBody); Assert.Contains("#3A78C2", calendarBody); Assert.Contains("getctag", calendarBody);
            using var patch = new HttpRequestMessage(new HttpMethod("PROPPATCH"), $"/dav/calendars/{user:D}/default/")
            {
                Content = new StringContent("<d:propertyupdate xmlns:d=\"DAV:\" xmlns:a=\"http://apple.com/ns/ical/\"><d:set><d:prop><d:displayname>My Calendar</d:displayname><a:calendar-color>#123456</a:calendar-color></d:prop></d:set></d:propertyupdate>", Encoding.UTF8, "application/xml")
            };
            patch.Headers.Authorization = auth;
            using var patched = await client.SendAsync(patch); Assert.Equal((HttpStatusCode)207, patched.StatusCode);
            using var updatedCalendar = await Propfind(client, $"/dav/calendars/{user:D}/default/", "0", properties, auth);
            var updatedBody = await updatedCalendar.Content.ReadAsStringAsync(); Assert.Contains("My Calendar", updatedBody); Assert.Contains("#123456", updatedBody);
            using var forbiddenPatch = new HttpRequestMessage(new HttpMethod("PROPPATCH"), $"/dav/calendars/{user:D}/default/")
            {
                Content = new StringContent("<d:propertyupdate xmlns:d=\"DAV:\"><d:set><d:prop><d:owner>bad</d:owner></d:prop></d:set></d:propertyupdate>", Encoding.UTF8, "application/xml")
            };
            forbiddenPatch.Headers.Authorization = auth; using var forbidden = await client.SendAsync(forbiddenPatch); Assert.Equal(HttpStatusCode.Forbidden, forbidden.StatusCode);
            using var mismatch = await Propfind(client, $"/dav/principals/{Guid.NewGuid():D}/", "0", properties, auth);
            Assert.Equal(HttpStatusCode.NotFound, mismatch.StatusCode);
            using var tooDeep = await Propfind(client, $"/dav/calendars/{user:D}/", "infinity", properties, auth);
            Assert.Equal(HttpStatusCode.Forbidden, tooDeep.StatusCode);
        }
        finally
        {
            await using var db = Context(connection); await db.Memberships.Where(x => x.TenantId == tenant).ExecuteDeleteAsync(); await db.UserCredentials.Where(x => x.TenantId == tenant).ExecuteDeleteAsync(); await db.Users.Where(x => x.TenantId == tenant).ExecuteDeleteAsync(); await db.Domains.Where(x => x.TenantId == tenant).ExecuteDeleteAsync(); await db.Tenants.Where(x => x.Id == tenant).ExecuteDeleteAsync();
            Environment.SetEnvironmentVariable("MIAUTRIX_STORAGE_DIR", oldStorage); if (Directory.Exists(storage)) Directory.Delete(storage, true);
        }
    }

    private static Task<HttpResponseMessage> Propfind(HttpClient client, string path, string depth, string body, AuthenticationHeaderValue auth)
    {
        var request = new HttpRequestMessage(new HttpMethod("PROPFIND"), path) { Content = new StringContent(body, Encoding.UTF8, "application/xml") };
        request.Headers.Authorization = auth; request.Headers.Add("Depth", depth);
        return client.SendAsync(request);
    }

    private static async Task<(Guid Tenant, Guid User, string Email)> Seed(string connection)
    {
        await using var db = Context(connection); var tenant = Guid.NewGuid(); var user = Guid.NewGuid(); var now = DateTimeOffset.UtcNow; var email = $"davcore_{Guid.NewGuid():N}@miautrix.test";
        db.Tenants.Add(new Tenant { Id = tenant, Slug = $"davcore-{Guid.NewGuid():N}", CreatedAt = now, UpdatedAt = now }); db.Domains.Add(new DomainEntity { Id = Guid.NewGuid(), TenantId = tenant, Name = "miautrix.test", IsVerified = true, CreatedAt = now, UpdatedAt = now });
        db.Users.Add(new User { Id = user, TenantId = tenant, Email = email, Name = "DAV Core", CreatedAt = now, UpdatedAt = now }); db.Memberships.Add(new Membership { TenantId = tenant, UserId = user, CreatedAt = now, UpdatedAt = now }); db.UserCredentials.Add(new UserCredential { TenantId = tenant, UserId = user, PasswordHash = new Argon2idPasswordHasher().HashPassword("dav-core-password"), CreatedAt = now, UpdatedAt = now }); await db.SaveChangesAsync(); return (tenant, user, email);
    }
    private static AppDbContext Context(string connection) => new(new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(connection).Options);
}
