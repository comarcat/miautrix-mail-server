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

public sealed class DavResourceProtocolTests
{
    [Fact]
    public async Task Put_get_etag_calendar_query_sync_and_delete_round_trip_over_https()
    {
        var connection = Environment.GetEnvironmentVariable("MIAUTRIX_DB_CONNECTION") ?? throw new InvalidOperationException("MIAUTRIX_DB_CONNECTION is required.");
        var (tenant, user, email, delegateUser, delegateEmail) = await Seed(connection);
        var oldStorage = Environment.GetEnvironmentVariable("MIAUTRIX_STORAGE_DIR"); var storage = Path.Combine(Path.GetTempPath(), "miautrix-dav-resource-" + Guid.NewGuid().ToString("N"));
        Environment.SetEnvironmentVariable("MIAUTRIX_STORAGE_DIR", storage);
        try
        {
            using var factory = new WebApplicationFactory<Miautrix.Mail.Web.Program>().WithWebHostBuilder(builder => builder.UseEnvironment("Testing"));
            using var client = factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false, BaseAddress = new Uri("https://localhost") });
            var auth = new AuthenticationHeaderValue("Basic", Convert.ToBase64String(Encoding.UTF8.GetBytes($"{email}:dav-resource-password")));
            var path = $"/dav/calendars/{user:D}/default/c5-event@test.ics";
            const string calendar = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:c5-event@test\r\nDTSTAMP:20261213T000000Z\r\nDTSTART:20270110T120000Z\r\nDTEND:20270110T130000Z\r\nSUMMARY:C5 round trip\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n";
            using var put = new HttpRequestMessage(HttpMethod.Put, path) { Content = new StringContent(calendar, Encoding.UTF8, "text/calendar") }; put.Headers.Authorization = auth; put.Headers.TryAddWithoutValidation("If-None-Match", "*");
            using var created = await client.SendAsync(put); Assert.True(created.StatusCode == HttpStatusCode.Created, $"{created.StatusCode}: {await created.Content.ReadAsStringAsync()}"); var etag = created.Headers.ETag?.ToString(); Assert.False(string.IsNullOrWhiteSpace(etag));
            using var get = new HttpRequestMessage(HttpMethod.Get, path); get.Headers.Authorization = auth; using var fetched = await client.SendAsync(get);
            Assert.Equal(HttpStatusCode.OK, fetched.StatusCode); Assert.Equal(etag, fetched.Headers.ETag?.ToString()); Assert.Contains("C5 round trip", await fetched.Content.ReadAsStringAsync());

            using var stale = new HttpRequestMessage(HttpMethod.Put, path) { Content = new StringContent(calendar, Encoding.UTF8, "text/calendar") }; stale.Headers.Authorization = auth; stale.Headers.TryAddWithoutValidation("If-Match", "\"stale\"");
            using var precondition = await client.SendAsync(stale); Assert.Equal(HttpStatusCode.PreconditionFailed, precondition.StatusCode); Assert.Equal(string.Empty, await precondition.Content.ReadAsStringAsync());
            using var conflict = new HttpRequestMessage(HttpMethod.Put, path) { Content = new StringContent(calendar, Encoding.UTF8, "text/calendar") }; conflict.Headers.Authorization = auth; conflict.Headers.TryAddWithoutValidation("If-None-Match", "*");
            using var conflictResponse = await client.SendAsync(conflict); Assert.Equal(HttpStatusCode.PreconditionFailed, conflictResponse.StatusCode); Assert.Contains("no-uid-conflict", await conflictResponse.Content.ReadAsStringAsync());

            using var login = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/login") { Content = new StringContent(System.Text.Json.JsonSerializer.Serialize(new { email_or_username = email, password = "dav-resource-password" }), Encoding.UTF8, "application/json") }; login.Headers.TryAddWithoutValidation("Idempotency-Key", Guid.NewGuid().ToString());
            using var loginResponse = await client.SendAsync(login); Assert.Equal(HttpStatusCode.OK, loginResponse.StatusCode); using var loginJson = System.Text.Json.JsonDocument.Parse(await loginResponse.Content.ReadAsStringAsync());
            var bearer = new AuthenticationHeaderValue("Bearer", loginJson.RootElement.GetProperty("token").GetString());
            using var api = new HttpRequestMessage(HttpMethod.Get, "/api/v1/calendar/events?from=2027-01-01T00:00:00Z&to=2027-02-01T00:00:00Z"); api.Headers.Authorization = bearer;
            using var webmail = await client.SendAsync(api); Assert.Equal(HttpStatusCode.OK, webmail.StatusCode); Assert.Contains("C5 round trip", await webmail.Content.ReadAsStringAsync());
            const string reportXml = "<c:calendar-query xmlns:d=\"DAV:\" xmlns:c=\"urn:ietf:params:xml:ns:caldav\"><d:prop><d:getetag/><c:calendar-data/></d:prop><c:filter><c:comp-filter name=\"VCALENDAR\"><c:comp-filter name=\"VEVENT\"><c:time-range start=\"20270101T000000Z\" end=\"20270201T000000Z\"/></c:comp-filter></c:comp-filter></c:filter></c:calendar-query>";
            using var report = new HttpRequestMessage(new HttpMethod("REPORT"), $"/dav/calendars/{user:D}/default/") { Content = new StringContent(reportXml, Encoding.UTF8, "application/xml") }; report.Headers.Authorization = auth;
            using var reportResponse = await client.SendAsync(report); Assert.Equal((HttpStatusCode)207, reportResponse.StatusCode); Assert.Contains("C5 round trip", await reportResponse.Content.ReadAsStringAsync());
            var delegateAuth = new AuthenticationHeaderValue("Basic", Convert.ToBase64String(Encoding.UTF8.GetBytes($"{delegateEmail}:dav-delegate-password")));
            var sharedPath = $"/dav/calendars/{delegateUser:D}/shared-{user:D}/c5-event@test.ics";
            using var delegatedGet = new HttpRequestMessage(HttpMethod.Get, sharedPath); delegatedGet.Headers.Authorization = delegateAuth; using var delegatedRead = await client.SendAsync(delegatedGet); Assert.Equal(HttpStatusCode.OK, delegatedRead.StatusCode);
            using var delegatedPut = new HttpRequestMessage(HttpMethod.Put, sharedPath) { Content = new StringContent(calendar, Encoding.UTF8, "text/calendar") }; delegatedPut.Headers.Authorization = delegateAuth; using var readOnlyWrite = await client.SendAsync(delegatedPut); Assert.Equal(HttpStatusCode.Forbidden, readOnlyWrite.StatusCode);
            using var multiget = new HttpRequestMessage(new HttpMethod("REPORT"), $"/dav/calendars/{user:D}/default/") { Content = new StringContent($"<c:calendar-multiget xmlns:d=\"DAV:\" xmlns:c=\"urn:ietf:params:xml:ns:caldav\"><d:prop><d:getetag/><c:calendar-data/></d:prop><d:href>{path}</d:href><d:href>/dav/calendars/{user:D}/default/absent@test.ics</d:href></c:calendar-multiget>", Encoding.UTF8, "application/xml") }; multiget.Headers.Authorization = auth;
            using var multigetResponse = await client.SendAsync(multiget); var multigetBody = await multigetResponse.Content.ReadAsStringAsync(); Assert.Equal((HttpStatusCode)207, multigetResponse.StatusCode); Assert.Contains("C5 round trip", multigetBody); Assert.Contains("404 Not Found", multigetBody);
            using var oversized = new HttpRequestMessage(HttpMethod.Put, $"/dav/calendars/{user:D}/default/large@test.ics") { Content = new StringContent(new string('x', 1048577), Encoding.UTF8, "text/calendar") }; oversized.Headers.Authorization = auth;
            using var tooLarge = await client.SendAsync(oversized); Assert.Equal(HttpStatusCode.RequestEntityTooLarge, tooLarge.StatusCode);
            using var sync = new HttpRequestMessage(new HttpMethod("REPORT"), $"/dav/calendars/{user:D}/default/") { Content = new StringContent("<d:sync-collection xmlns:d=\"DAV:\"><d:sync-level>1</d:sync-level><d:prop><d:getetag/></d:prop></d:sync-collection>", Encoding.UTF8, "application/xml") }; sync.Headers.Authorization = auth;
            using var initial = await client.SendAsync(sync); Assert.Equal((HttpStatusCode)207, initial.StatusCode); var syncBody = await initial.Content.ReadAsStringAsync(); Assert.True(syncBody.Contains("c5-event"), syncBody); var token = System.Xml.Linq.XDocument.Parse(syncBody).Descendants(System.Xml.Linq.XName.Get("sync-token", "DAV:")).Single().Value;
            using var del = new HttpRequestMessage(HttpMethod.Delete, path); del.Headers.Authorization = auth; del.Headers.TryAddWithoutValidation("If-Match", etag);
            using var deleted = await client.SendAsync(del); Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
            using var absent = new HttpRequestMessage(HttpMethod.Get, path); absent.Headers.Authorization = auth; using var notFound = await client.SendAsync(absent); Assert.Equal(HttpStatusCode.NotFound, notFound.StatusCode);
            using var incremental = new HttpRequestMessage(new HttpMethod("REPORT"), $"/dav/calendars/{user:D}/default/") { Content = new StringContent($"<d:sync-collection xmlns:d=\"DAV:\"><d:sync-token>{token}</d:sync-token><d:sync-level>1</d:sync-level><d:prop><d:getetag/></d:prop></d:sync-collection>", Encoding.UTF8, "application/xml") }; incremental.Headers.Authorization = auth;
            using var changes = await client.SendAsync(incremental); Assert.Equal((HttpStatusCode)207, changes.StatusCode); Assert.Contains("404 Not Found", await changes.Content.ReadAsStringAsync());
            using var invalid = new HttpRequestMessage(new HttpMethod("REPORT"), $"/dav/calendars/{user:D}/default/") { Content = new StringContent("<d:sync-collection xmlns:d=\"DAV:\"><d:sync-token>not-a-token</d:sync-token><d:sync-level>1</d:sync-level></d:sync-collection>", Encoding.UTF8, "application/xml") }; invalid.Headers.Authorization = auth;
            using var invalidResponse = await client.SendAsync(invalid); Assert.Equal(HttpStatusCode.Forbidden, invalidResponse.StatusCode); Assert.Contains("valid-sync-token", await invalidResponse.Content.ReadAsStringAsync());
        }
        finally
        {
            await using var db = Context(connection);
            await db.CalendarEventAttendees.Where(x => x.TenantId == tenant).ExecuteDeleteAsync(); await db.CalendarEvents.Where(x => x.TenantId == tenant).ExecuteDeleteAsync();
            await db.CalendarChanges.Where(x => x.TenantId == tenant).ExecuteDeleteAsync(); await db.CalendarCollectionSettings.Where(x => x.TenantId == tenant).ExecuteDeleteAsync();
            await db.Memberships.Where(x => x.TenantId == tenant).ExecuteDeleteAsync(); await db.UserCredentials.Where(x => x.TenantId == tenant).ExecuteDeleteAsync(); await db.MailboxDelegates.Where(x => x.TenantId == tenant).ExecuteDeleteAsync(); await db.Mailboxes.Where(x => x.TenantId == tenant).ExecuteDeleteAsync();
            await db.Users.Where(x => x.TenantId == tenant).ExecuteDeleteAsync(); await db.Domains.Where(x => x.TenantId == tenant).ExecuteDeleteAsync(); await db.Tenants.Where(x => x.Id == tenant).ExecuteDeleteAsync();
            Environment.SetEnvironmentVariable("MIAUTRIX_STORAGE_DIR", oldStorage); if (Directory.Exists(storage)) Directory.Delete(storage, true);
        }
    }

    private static async Task<(Guid Tenant, Guid User, string Email, Guid DelegateUser, string DelegateEmail)> Seed(string connection)
    {
        await using var db = Context(connection); var tenant = Guid.NewGuid(); var user = Guid.NewGuid(); var delegateUser = Guid.NewGuid(); var now = DateTimeOffset.UtcNow; var email = $"davc5_{Guid.NewGuid():N}@miautrix.test"; var delegateEmail = $"davc5delegate_{Guid.NewGuid():N}@miautrix.test"; var domain = Guid.NewGuid(); var mailboxId = Guid.NewGuid();
        db.Tenants.Add(new Tenant { Id = tenant, Slug = $"davc5-{Guid.NewGuid():N}", CreatedAt = now, UpdatedAt = now });
        db.Domains.Add(new DomainEntity { Id = domain, TenantId = tenant, Name = "miautrix.test", IsVerified = true, CreatedAt = now, UpdatedAt = now });
        db.Users.Add(new User { Id = user, TenantId = tenant, Email = email, Name = "DAV C5", CreatedAt = now, UpdatedAt = now });
        db.Users.Add(new User { Id = delegateUser, TenantId = tenant, Email = delegateEmail, Name = "DAV C5 Delegate", CreatedAt = now, UpdatedAt = now });
        db.Memberships.AddRange(new Membership { TenantId = tenant, UserId = user, CreatedAt = now, UpdatedAt = now }, new Membership { TenantId = tenant, UserId = delegateUser, CreatedAt = now, UpdatedAt = now });
        var hasher = new Argon2idPasswordHasher();
        db.UserCredentials.AddRange(new UserCredential { TenantId = tenant, UserId = user, PasswordHash = hasher.HashPassword("dav-resource-password"), CreatedAt = now, UpdatedAt = now }, new UserCredential { TenantId = tenant, UserId = delegateUser, PasswordHash = hasher.HashPassword("dav-delegate-password"), CreatedAt = now, UpdatedAt = now });
        db.Mailboxes.Add(new Mailbox { Id = mailboxId, TenantId = tenant, DomainId = domain, Address = email, Name = "DAV C5", CreatedAt = now, UpdatedAt = now });
        db.MailboxDelegates.Add(new MailboxDelegate { Id = Guid.NewGuid(), TenantId = tenant, MailboxId = mailboxId, UserId = delegateUser, AccessLevel = "read", CreatedAt = now, UpdatedAt = now });
        await db.SaveChangesAsync(); return (tenant, user, email, delegateUser, delegateEmail);
    }
    private static AppDbContext Context(string connection) => new(new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(connection).Options);
}
