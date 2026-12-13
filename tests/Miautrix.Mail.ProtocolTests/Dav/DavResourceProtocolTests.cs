using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Xml.Linq;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Identity;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Web.Infrastructure;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using DomainEntity = Miautrix.Mail.Domain.Domain;

namespace Miautrix.Mail.ProtocolTests.Dav;

[CollectionDefinition("C5 DAV protocol", DisableParallelization = true)]
public sealed class DavProtocolCollection;

[Collection("C5 DAV protocol")]
public sealed class DavResourceProtocolTests
{
    private const string EventUid = "c5-event@test";
    private const string EventPathSuffix = EventUid + ".ics";
    private const string EventText = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:c5-event@test\r\nDTSTAMP:20261213T000000Z\r\nDTSTART:20270110T120000Z\r\nDTEND:20270110T130000Z\r\nSUMMARY:C5 round trip\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n";

    [Fact]
    public async Task Put_get_preconditions_and_delete_follow_etags()
    {
        await using var host = await DavHost.CreateAsync();
        var path = host.OwnResourcePath(EventPathSuffix);
        using var created = await host.Put(path, EventText, ifNoneMatch: "*");
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var etag = Assert.IsType<string>(created.Headers.ETag?.ToString());

        using var fetched = await host.Send(HttpMethod.Get, path);
        Assert.Equal(HttpStatusCode.OK, fetched.StatusCode);
        Assert.Equal(etag, fetched.Headers.ETag?.ToString());
        Assert.Contains("C5 round trip", await fetched.Content.ReadAsStringAsync());

        using var duplicate = await host.Put(path, EventText, ifNoneMatch: "*");
        Assert.Equal(HttpStatusCode.PreconditionFailed, duplicate.StatusCode);
        var conflict = await duplicate.Content.ReadAsStringAsync();
        Assert.Contains("no-uid-conflict", conflict);
        Assert.Contains(EventPathSuffix, conflict);

        using var staleUpdate = await host.Put(path, EventText, ifMatch: "\"stale\"");
        Assert.Equal(HttpStatusCode.PreconditionFailed, staleUpdate.StatusCode);
        Assert.Equal(string.Empty, await staleUpdate.Content.ReadAsStringAsync());

        using var staleDelete = await host.Send(HttpMethod.Delete, path, ifMatch: "\"stale\"");
        Assert.Equal(HttpStatusCode.PreconditionFailed, staleDelete.StatusCode);
        Assert.Equal(string.Empty, await staleDelete.Content.ReadAsStringAsync());

        using var deleted = await host.Send(HttpMethod.Delete, path, ifMatch: etag);
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
        using var missing = await host.Send(HttpMethod.Get, path);
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
    }

    [Fact]
    public async Task Calendar_query_selects_recurring_series_by_exdate_and_moved_override_occurrences()
    {
        await using var host = await DavHost.CreateAsync();
        const string recurring = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:weekly@test\r\nDTSTAMP:20261213T000000Z\r\nDTSTART:20270104T140000Z\r\nDTEND:20270104T150000Z\r\nSUMMARY:Weekly with exception\r\nRRULE:FREQ=WEEKLY;COUNT=4\r\nEXDATE:20270111T140000Z\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:weekly@test\r\nRECURRENCE-ID:20270118T140000Z\r\nDTSTART:20270118T160000Z\r\nDTEND:20270118T170000Z\r\nSUMMARY:Moved override\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n";
        const string outside = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:outside@test\r\nDTSTAMP:20261213T000000Z\r\nDTSTART:20270210T120000Z\r\nDTEND:20270210T130000Z\r\nSUMMARY:Outside range\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n";
        using var seriesPut = await host.Put(host.OwnResourcePath("weekly@test.ics"), recurring, ifNoneMatch: "*");
        using var outsidePut = await host.Put(host.OwnResourcePath("outside@test.ics"), outside, ifNoneMatch: "*");
        Assert.Equal(HttpStatusCode.Created, seriesPut.StatusCode);
        Assert.Equal(HttpStatusCode.Created, outsidePut.StatusCode);

        // The canceled original slot and EXDATE have no occurrence in these ranges.
        using var excludedOverride = await host.CalendarQuery("20270118T133000Z", "20270118T143000Z");
        Assert.Equal((HttpStatusCode)207, excludedOverride.StatusCode);
        Assert.Empty(Responses(await excludedOverride.Content.ReadAsStringAsync()));
        using var excludedDate = await host.CalendarQuery("20270111T133000Z", "20270111T143000Z");
        Assert.Empty(Responses(await excludedDate.Content.ReadAsStringAsync()));

        // The moved Jan 18 occurrence is at 16:00Z, and the Feb event is outside the range.
        using var movedOccurrence = await host.CalendarQuery("20270118T153000Z", "20270118T163000Z");
        var movedBody = await movedOccurrence.Content.ReadAsStringAsync();
        Assert.Equal((HttpStatusCode)207, movedOccurrence.StatusCode);
        Assert.Single(Responses(movedBody));
        Assert.Contains("RECURRENCE-ID:20270118T140000Z", movedBody);
        Assert.DoesNotContain("Outside range", movedBody);
    }

    [Fact]
    public async Task Calendar_multiget_returns_mixed_found_and_missing_href_responses()
    {
        await using var host = await DavHost.CreateAsync();
        using var put = await host.Put(host.OwnResourcePath(EventPathSuffix), EventText, ifNoneMatch: "*");
        Assert.Equal(HttpStatusCode.Created, put.StatusCode);
        using var response = await host.Multiget(host.OwnResourcePath(EventPathSuffix), host.OwnResourcePath("absent@test.ics"));
        var body = await response.Content.ReadAsStringAsync();
        Assert.Equal((HttpStatusCode)207, response.StatusCode);
        Assert.Equal(2, Responses(body).Count);
        Assert.Contains("C5 round trip", body);
        Assert.Contains("404 Not Found", body);
    }

    [Fact]
    public async Task Sync_collection_returns_initial_incremental_deletion_and_rejects_bad_tokens()
    {
        await using var host = await DavHost.CreateAsync();
        var path = host.OwnResourcePath(EventPathSuffix);
        using var put = await host.Put(path, EventText, ifNoneMatch: "*");
        Assert.Equal(HttpStatusCode.Created, put.StatusCode);
        using var initial = await host.SyncCollection();
        var initialBody = await initial.Content.ReadAsStringAsync();
        Assert.Equal((HttpStatusCode)207, initial.StatusCode);
        Assert.Contains("c5-event", initialBody);
        var token = XDocumentExtensions.GetDavSyncToken(initialBody);

        using var deleted = await host.Send(HttpMethod.Delete, path);
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
        using var incremental = await host.SyncCollection(token);
        Assert.Equal((HttpStatusCode)207, incremental.StatusCode);
        Assert.Contains("404 Not Found", await incremental.Content.ReadAsStringAsync());

        using var malformed = await host.SyncCollection("not-a-sync-token");
        Assert.Equal(HttpStatusCode.Forbidden, malformed.StatusCode);
        Assert.Contains("valid-sync-token", await malformed.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Other_users_tenants_and_invisible_collections_return_not_found_but_read_only_delegate_can_read()
    {
        await using var host = await DavHost.CreateAsync();
        var path = host.OwnResourcePath(EventPathSuffix);
        using var put = await host.Put(path, EventText, ifNoneMatch: "*");
        Assert.Equal(HttpStatusCode.Created, put.StatusCode);

        var delegatePath = DavHost.SharedResourcePath(host.ReadOnlyDelegateId, host.OwnerId, EventPathSuffix);
        using var delegatedGet = await host.Send(HttpMethod.Get, delegatePath, host.ReadOnlyDelegateAuth);
        Assert.Equal(HttpStatusCode.OK, delegatedGet.StatusCode);
        using var delegatedPut = await host.Put(delegatePath, EventText, host.ReadOnlyDelegateAuth);
        Assert.Equal(HttpStatusCode.Forbidden, delegatedPut.StatusCode);

        foreach (var method in new[] { HttpMethod.Get, HttpMethod.Put, HttpMethod.Delete, new HttpMethod("REPORT") })
        {
            var invisible = DavHost.SharedResourcePath(host.OwnerId, host.StrangerId, EventPathSuffix);
            using var response = method == HttpMethod.Put
                ? await host.Put(invisible, EventText)
                : await host.Send(method, invisible, content: method.Method == "REPORT" ? DavHost.CalendarQueryBody("20270101T000000Z", "20270201T000000Z") : null);
            Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);

            var crossTenant = DavHost.SharedResourcePath(host.OwnerId, host.ForeignTenantUserId, EventPathSuffix);
            using var crossTenantResponse = method == HttpMethod.Put
                ? await host.Put(crossTenant, EventText)
                : await host.Send(method, crossTenant, content: method.Method == "REPORT" ? DavHost.CalendarQueryBody("20270101T000000Z", "20270201T000000Z") : null);
            Assert.Equal(HttpStatusCode.NotFound, crossTenantResponse.StatusCode);
        }

        foreach (var method in new[] { HttpMethod.Get, HttpMethod.Put, HttpMethod.Delete, new HttpMethod("REPORT") })
        {
            var otherUserPath = method.Method == "REPORT" ? $"/dav/calendars/{host.StrangerId:D}/default/" : $"/dav/calendars/{host.StrangerId:D}/default/{EventPathSuffix}";
            using var otherPrincipal = method.Method == "PUT"
                ? await host.Put(otherUserPath, EventText)
                : await host.Send(method, otherUserPath, content: method.Method == "REPORT" ? DavHost.CalendarQueryBody("20270101T000000Z", "20270201T000000Z") : null);
            Assert.Equal(HttpStatusCode.NotFound, otherPrincipal.StatusCode);
        }
    }

    [Fact]
    public async Task Event_body_over_one_mib_returns_413()
    {
        await using var host = await DavHost.CreateAsync();
        using var tooLarge = await host.Put(host.OwnResourcePath("large@test.ics"), new string('x', 1_048_577));
        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, tooLarge.StatusCode);
    }

    [Fact]
    public async Task Rate_limiter_rejects_the_31st_request_in_an_injected_30_request_burst()
    {
        await using var host = await DavHost.CreateAsync(requestsPerMinute: 30, burstPerSecond: 30);
        for (var i = 0; i < 30; i++)
        {
            using var response = await host.Send(HttpMethod.Options, "/dav/");
            Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        }
        using var limited = await host.Send(HttpMethod.Options, "/dav/");
        Assert.Equal((HttpStatusCode)429, limited.StatusCode);
        Assert.Equal("60", limited.Headers.RetryAfter?.Delta?.TotalSeconds.ToString("0") ?? limited.Headers.RetryAfter?.ToString());
    }

    [Fact]
    public async Task Apple_and_davx5_style_report_and_put_fixtures_are_accepted()
    {
        await using var host = await DavHost.CreateAsync();
        var fixtures = Path.Combine(AppContext.BaseDirectory, "Dav", "Fixtures");
        foreach (var (clientName, reportFile, putFile, uid) in new[]
        {
            ("CalendarAgent/1.0", "apple-calendar-query.xml", "apple-event.ics", "apple-captured@test"),
            ("DAVx5/4.4", "davx5-calendar-query.xml", "davx5-event.ics", "davx5-captured@test")
        })
        {
            var reportBody = await File.ReadAllTextAsync(Path.Combine(fixtures, reportFile));
            using var report = new HttpRequestMessage(new HttpMethod("REPORT"), host.OwnCollectionPath()) { Content = new StringContent(reportBody, Encoding.UTF8, "application/xml") };
            report.Headers.Authorization = host.OwnerAuth;
            report.Headers.TryAddWithoutValidation("User-Agent", clientName);
            report.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/xml"));
            using var reportResponse = await host.Client.SendAsync(report);
            Assert.Equal((HttpStatusCode)207, reportResponse.StatusCode);

            var eventBody = await File.ReadAllTextAsync(Path.Combine(fixtures, putFile));
            using var put = await host.Put(host.OwnResourcePath(uid + ".ics"), eventBody, ifNoneMatch: "*", userAgent: clientName);
            Assert.Equal(HttpStatusCode.Created, put.StatusCode);
        }
    }

    [Fact]
    public async Task Webmail_semantic_edit_clears_raw_data_changes_etag_and_syncs_the_new_version()
    {
        await using var host = await DavHost.CreateAsync();
        var path = host.OwnResourcePath(EventPathSuffix);
        using var created = await host.Put(path, EventText, ifNoneMatch: "*");
        var initialEtag = created.Headers.ETag!.ToString();
        using var initialSync = await host.SyncCollection();
        var token = XDocumentExtensions.GetDavSyncToken(await initialSync.Content.ReadAsStringAsync());
        var eventId = await host.EventId(EventUid);

        var bearer = await host.Login();
        var update = new
        {
            title = "Changed in webmail",
            description = "semantic update",
            start_time = "2027-01-10T12:00:00Z",
            end_time = "2027-01-10T13:00:00Z",
            location = (string?)null,
            organizer = (string?)null,
            status = "confirmed",
            visibility = "private",
            show_as = "busy",
            invitees = Array.Empty<object>(),
            send_invitations = false
        };
        using var request = new HttpRequestMessage(HttpMethod.Put, $"/api/v1/calendar/events/{eventId:D}") { Content = JsonContent.Create(update) };
        request.Headers.Authorization = bearer;
        request.Headers.TryAddWithoutValidation("Idempotency-Key", Guid.NewGuid().ToString("D"));
        using var updated = await host.Client.SendAsync(request);
        Assert.True(updated.StatusCode == HttpStatusCode.OK, $"{updated.StatusCode}: {await updated.Content.ReadAsStringAsync()}");

        var persisted = await host.ReadEvent(EventUid);
        Assert.Null(persisted.IcalRaw);
        Assert.NotEqual(initialEtag, persisted.Etag);
        using var get = await host.Send(HttpMethod.Get, path);
        Assert.Equal(persisted.Etag, get.Headers.ETag?.ToString());
        Assert.Contains("Changed in webmail", await get.Content.ReadAsStringAsync());
        using var changes = await host.SyncCollection(token);
        Assert.Contains("Changed in webmail", await changes.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Captured_request_logs_do_not_include_authorization_password_or_event_body()
    {
        var messages = new ConcurrentQueue<string>();
        await using var host = await DavHost.CreateAsync(logMessages: messages);
        const string password = "dav-owner-password";
        const string bodySecret = "PRIVATE-VEVENT-BODY-DO-NOT-LOG";
        var text = EventText.Replace("C5 round trip", bodySecret, StringComparison.Ordinal);
        using var put = await host.Put(host.OwnResourcePath(EventPathSuffix), text, ifNoneMatch: "*", password: password);
        Assert.Equal(HttpStatusCode.Created, put.StatusCode);
        using var denied = await host.Send(HttpMethod.Get, host.OwnResourcePath(EventPathSuffix), password: "not-the-password");
        Assert.Equal(HttpStatusCode.Unauthorized, denied.StatusCode);

        var logs = string.Join(Environment.NewLine, messages);
        var authorization = Convert.ToBase64String(Encoding.UTF8.GetBytes($"{host.OwnerEmail}:{password}"));
        Assert.DoesNotContain("Authorization", logs, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain(authorization, logs, StringComparison.Ordinal);
        Assert.DoesNotContain(password, logs, StringComparison.Ordinal);
        Assert.DoesNotContain(bodySecret, logs, StringComparison.Ordinal);
    }

    private static IReadOnlyList<XElement> Responses(string xml)
    {
        XNamespace dav = "DAV:";
        return XDocument.Parse(xml).Descendants(dav + "response").ToArray();
    }

    private sealed class DavHost : IAsyncDisposable
    {
        private readonly string _connection;
        private readonly Guid _otherTenant;
        private readonly string? _oldStorage;
        private readonly string _storage;

        private DavHost(string connection, Guid tenant, Guid otherTenant, Guid ownerId, Guid readOnlyDelegateId, Guid strangerId, Guid foreignTenantUserId, string ownerEmail, string delegateEmail, string storage, string? oldStorage, WebApplicationFactory<Miautrix.Mail.Web.Program> factory)
        {
            _connection = connection; TenantId = tenant; _otherTenant = otherTenant; OwnerId = ownerId; ReadOnlyDelegateId = readOnlyDelegateId; StrangerId = strangerId; ForeignTenantUserId = foreignTenantUserId;
            OwnerEmail = ownerEmail; DelegateEmail = delegateEmail; _storage = storage; _oldStorage = oldStorage; Factory = factory;
            Client = factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false, BaseAddress = new Uri("https://localhost") });
            OwnerAuth = Basic(ownerEmail, "dav-owner-password"); ReadOnlyDelegateAuth = Basic(delegateEmail, "dav-delegate-password");
        }

        public Guid TenantId { get; }
        public Guid OwnerId { get; }
        public Guid ReadOnlyDelegateId { get; }
        public Guid StrangerId { get; }
        public Guid ForeignTenantUserId { get; }
        public string OwnerEmail { get; }
        public string DelegateEmail { get; }
        public WebApplicationFactory<Miautrix.Mail.Web.Program> Factory { get; }
        public HttpClient Client { get; }
        public AuthenticationHeaderValue OwnerAuth { get; }
        public AuthenticationHeaderValue ReadOnlyDelegateAuth { get; }

        public static async Task<DavHost> CreateAsync(int requestsPerMinute = 120, int burstPerSecond = 30, ConcurrentQueue<string>? logMessages = null)
        {
            var connection = Environment.GetEnvironmentVariable("MIAUTRIX_DB_CONNECTION") ?? throw new InvalidOperationException("MIAUTRIX_DB_CONNECTION is required.");
            var tenant = Guid.NewGuid(); var otherTenant = Guid.NewGuid(); var ownerId = Guid.NewGuid(); var delegateId = Guid.NewGuid(); var strangerId = Guid.NewGuid(); var foreignId = Guid.NewGuid();
            var ownerEmail = $"c5owner_{Guid.NewGuid():N}@c5.test"; var delegateEmail = $"c5delegate_{Guid.NewGuid():N}@c5.test";
            var strangerEmail = $"c5stranger_{Guid.NewGuid():N}@c5.test"; var foreignEmail = $"c5foreign_{Guid.NewGuid():N}@foreign.test";
            var now = DateTimeOffset.UtcNow; var domain = Guid.NewGuid(); var foreignDomain = Guid.NewGuid(); var ownerMailbox = Guid.NewGuid();
            await using (var db = Context(connection))
            {
                db.Tenants.AddRange(new Tenant { Id = tenant, Slug = $"c5-{Guid.NewGuid():N}", CreatedAt = now, UpdatedAt = now }, new Tenant { Id = otherTenant, Slug = $"c5-{Guid.NewGuid():N}", CreatedAt = now, UpdatedAt = now });
                db.Domains.AddRange(new DomainEntity { Id = domain, TenantId = tenant, Name = "c5.test", IsVerified = true, CreatedAt = now, UpdatedAt = now }, new DomainEntity { Id = foreignDomain, TenantId = otherTenant, Name = "foreign.test", IsVerified = true, CreatedAt = now, UpdatedAt = now });
                db.Users.AddRange(new User { Id = ownerId, TenantId = tenant, Email = ownerEmail, Name = "C5 Owner", CreatedAt = now, UpdatedAt = now },
                    new User { Id = delegateId, TenantId = tenant, Email = delegateEmail, Name = "C5 Delegate", CreatedAt = now, UpdatedAt = now },
                    new User { Id = strangerId, TenantId = tenant, Email = strangerEmail, Name = "C5 Stranger", CreatedAt = now, UpdatedAt = now },
                    new User { Id = foreignId, TenantId = otherTenant, Email = foreignEmail, Name = "C5 Foreign", CreatedAt = now, UpdatedAt = now });
                db.Memberships.AddRange(new Membership { TenantId = tenant, UserId = ownerId, CreatedAt = now, UpdatedAt = now }, new Membership { TenantId = tenant, UserId = delegateId, CreatedAt = now, UpdatedAt = now }, new Membership { TenantId = tenant, UserId = strangerId, CreatedAt = now, UpdatedAt = now }, new Membership { TenantId = otherTenant, UserId = foreignId, CreatedAt = now, UpdatedAt = now });
                var hasher = new Argon2idPasswordHasher();
                db.UserCredentials.AddRange(Credential(tenant, ownerId, "dav-owner-password", hasher, now), Credential(tenant, delegateId, "dav-delegate-password", hasher, now), Credential(tenant, strangerId, "dav-stranger-password", hasher, now), Credential(otherTenant, foreignId, "dav-foreign-password", hasher, now));
                db.Mailboxes.Add(new Mailbox { Id = ownerMailbox, TenantId = tenant, DomainId = domain, Address = ownerEmail, Name = "C5 Owner", CreatedAt = now, UpdatedAt = now });
                db.MailboxDelegates.Add(new MailboxDelegate { Id = Guid.NewGuid(), TenantId = tenant, MailboxId = ownerMailbox, UserId = delegateId, AccessLevel = "read", CreatedAt = now, UpdatedAt = now });
                await db.SaveChangesAsync();
            }

            var oldStorage = Environment.GetEnvironmentVariable("MIAUTRIX_STORAGE_DIR");
            var storage = Path.Combine(Path.GetTempPath(), "miautrix-dav-c5-" + Guid.NewGuid().ToString("N"));
            Environment.SetEnvironmentVariable("MIAUTRIX_STORAGE_DIR", storage);
            var factory = new WebApplicationFactory<Miautrix.Mail.Web.Program>().WithWebHostBuilder(builder =>
            {
                builder.UseEnvironment("Testing");
                builder.ConfigureTestServices(services => services.Configure<DavRateLimitOptions>(o => { o.RequestsPerMinute = requestsPerMinute; o.BurstRequestsPerSecond = burstPerSecond; }));
                if (logMessages is not null) builder.ConfigureLogging(logging => logging.AddProvider(new CaptureProvider(logMessages)));
            });
            return new DavHost(connection, tenant, otherTenant, ownerId, delegateId, strangerId, foreignId, ownerEmail, delegateEmail, storage, oldStorage, factory);
        }

        public string OwnCollectionPath() => $"/dav/calendars/{OwnerId:D}/default/";
        public string OwnResourcePath(string name) => $"/dav/calendars/{OwnerId:D}/default/{name}";
        public static string SharedResourcePath(Guid actor, Guid owner, string name) => $"/dav/calendars/{actor:D}/shared-{owner:D}/{name}";
        public HttpRequestMessage CreateRequest(HttpMethod method, string path, AuthenticationHeaderValue? auth = null, HttpContent? content = null, string? ifMatch = null, string? ifNoneMatch = null, string? userAgent = null)
        {
            var request = new HttpRequestMessage(method, path) { Content = content };
            request.Headers.Authorization = auth ?? OwnerAuth;
            if (ifMatch is not null) request.Headers.TryAddWithoutValidation("If-Match", ifMatch);
            if (ifNoneMatch is not null) request.Headers.TryAddWithoutValidation("If-None-Match", ifNoneMatch);
            if (userAgent is not null) request.Headers.TryAddWithoutValidation("User-Agent", userAgent);
            return request;
        }
        public Task<HttpResponseMessage> Send(HttpMethod method, string path, AuthenticationHeaderValue? auth = null, string? content = null, string? ifMatch = null, string? ifNoneMatch = null, string? password = null)
        {
            if (password is not null) auth = Basic(OwnerEmail, password);
            return Client.SendAsync(CreateRequest(method, path, auth, content is null ? null : new StringContent(content, Encoding.UTF8, method == new HttpMethod("REPORT") ? "application/xml" : "text/calendar"), ifMatch, ifNoneMatch));
        }
        public Task<HttpResponseMessage> Put(string path, string body, AuthenticationHeaderValue? auth = null, string? ifMatch = null, string? ifNoneMatch = null, string? userAgent = null, string? password = null)
        {
            if (password is not null) auth = Basic(OwnerEmail, password);
            return Client.SendAsync(CreateRequest(HttpMethod.Put, path, auth, new StringContent(body, Encoding.UTF8, "text/calendar"), ifMatch, ifNoneMatch, userAgent));
        }
        public static string CalendarQueryBody(string start, string end) => $"<c:calendar-query xmlns:d=\"DAV:\" xmlns:c=\"urn:ietf:params:xml:ns:caldav\"><d:prop><d:getetag/><c:calendar-data/></d:prop><c:filter><c:comp-filter name=\"VCALENDAR\"><c:comp-filter name=\"VEVENT\"><c:time-range start=\"{start}\" end=\"{end}\"/></c:comp-filter></c:comp-filter></c:filter></c:calendar-query>";
        public Task<HttpResponseMessage> CalendarQuery(string start, string end) => Send(new HttpMethod("REPORT"), OwnCollectionPath(), content: CalendarQueryBody(start, end));
        public Task<HttpResponseMessage> Multiget(params string[] hrefs)
        {
            var xml = $"<c:calendar-multiget xmlns:d=\"DAV:\" xmlns:c=\"urn:ietf:params:xml:ns:caldav\"><d:prop><d:getetag/><c:calendar-data/></d:prop>{string.Concat(hrefs.Select(h => $"<d:href>{System.Security.SecurityElement.Escape(h)}</d:href>"))}</c:calendar-multiget>";
            return Send(new HttpMethod("REPORT"), OwnCollectionPath(), content: xml);
        }
        public Task<HttpResponseMessage> SyncCollection(string? token = null)
        {
            var tokenXml = token is null ? "" : $"<d:sync-token>{System.Security.SecurityElement.Escape(token)}</d:sync-token>";
            return Send(new HttpMethod("REPORT"), OwnCollectionPath(), content: $"<d:sync-collection xmlns:d=\"DAV:\">{tokenXml}<d:sync-level>1</d:sync-level><d:prop><d:getetag/><c:calendar-data xmlns:c=\"urn:ietf:params:xml:ns:caldav\"/></d:prop></d:sync-collection>");
        }
        public async Task<AuthenticationHeaderValue> Login()
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/login") { Content = JsonContent.Create(new { email_or_username = OwnerEmail, password = "dav-owner-password" }) };
            request.Headers.TryAddWithoutValidation("Idempotency-Key", Guid.NewGuid().ToString("D"));
            using var response = await Client.SendAsync(request); Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            return new AuthenticationHeaderValue("Bearer", json.RootElement.GetProperty("token").GetString());
        }
        public async Task<Guid> EventId(string uid) { await using var db = Context(_connection); return await db.CalendarEvents.Where(e => e.TenantId == TenantId && e.UserId == OwnerId && e.Uid == uid).Select(e => e.Id).SingleAsync(); }
        public async Task<CalendarEvent> ReadEvent(string uid) { await using var db = Context(_connection); return await db.CalendarEvents.SingleAsync(e => e.TenantId == TenantId && e.UserId == OwnerId && e.Uid == uid); }

        public async ValueTask DisposeAsync()
        {
            Client.Dispose(); Factory.Dispose();
            await using var db = Context(_connection);
            foreach (var tenant in new[] { TenantId, _otherTenant })
            {
                await db.CalendarEventAttendees.Where(x => x.TenantId == tenant).ExecuteDeleteAsync();
                await db.CalendarEvents.Where(x => x.TenantId == tenant).ExecuteDeleteAsync();
                await db.CalendarChanges.Where(x => x.TenantId == tenant).ExecuteDeleteAsync();
                await db.CalendarCollectionSettings.Where(x => x.TenantId == tenant).ExecuteDeleteAsync();
                await db.Sessions.Where(x => x.TenantId == tenant).ExecuteDeleteAsync();
                await db.AuditLogs.Where(x => x.TenantId == tenant).ExecuteDeleteAsync();
                await db.Memberships.Where(x => x.TenantId == tenant).ExecuteDeleteAsync();
                await db.UserCredentials.Where(x => x.TenantId == tenant).ExecuteDeleteAsync();
                await db.MailboxDelegates.Where(x => x.TenantId == tenant).ExecuteDeleteAsync();
                await db.Mailboxes.Where(x => x.TenantId == tenant).ExecuteDeleteAsync();
                await db.Users.Where(x => x.TenantId == tenant).ExecuteDeleteAsync();
                await db.Domains.Where(x => x.TenantId == tenant).ExecuteDeleteAsync();
                await db.Tenants.Where(x => x.Id == tenant).ExecuteDeleteAsync();
            }
            Environment.SetEnvironmentVariable("MIAUTRIX_STORAGE_DIR", _oldStorage);
            if (Directory.Exists(_storage)) Directory.Delete(_storage, recursive: true);
        }

        private static UserCredential Credential(Guid tenantId, Guid userId, string password, Argon2idPasswordHasher hasher, DateTimeOffset now) => new()
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            UserId = userId,
            Algorithm = "argon2id",
            PasswordHash = hasher.HashPassword(password),
            CreatedAt = now,
            UpdatedAt = now
        };
        private static AuthenticationHeaderValue Basic(string email, string password) => new("Basic", Convert.ToBase64String(Encoding.UTF8.GetBytes($"{email}:{password}")));
        private static AppDbContext Context(string connection) => new(new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(connection).Options);
    }

    private sealed class CaptureProvider(ConcurrentQueue<string> messages) : ILoggerProvider
    {
        public ILogger CreateLogger(string categoryName) => new CaptureLogger(categoryName, messages);
        public void Dispose() { }
    }
    private sealed class CaptureLogger(string category, ConcurrentQueue<string> messages) : ILogger
    {
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;
        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) => messages.Enqueue($"{category} {formatter(state, exception)}");
    }
}

internal static class XDocumentExtensions
{
    public static string GetDavSyncToken(string xml)
    {
        XNamespace dav = "DAV:";
        return XDocument.Parse(xml).Descendants(dav + "sync-token").Single().Value;
    }
}
