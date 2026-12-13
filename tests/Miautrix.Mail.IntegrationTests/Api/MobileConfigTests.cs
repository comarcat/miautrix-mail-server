using System.Net;
using System.Xml;
using System.Xml.Linq;
using System.Security.Cryptography;
using System.Text;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Identity;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Web.Infrastructure;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.Extensions.DependencyInjection;

namespace Miautrix.Mail.IntegrationTests.Api;

[Trait("Category", "MobileConfig")]
public sealed class MobileConfigTests : IClassFixture<WebApplicationFactory<Miautrix.Mail.Web.Program>>
{
    private readonly WebApplicationFactory<Miautrix.Mail.Web.Program> _factory;
    public MobileConfigTests(WebApplicationFactory<Miautrix.Mail.Web.Program> factory)
    {
        _factory = factory.WithPublicMailHosts();
    }

    [Fact]
    public async Task Mobileconfig_requires_request_identity()
    {
        using var client = _factory.CreateClient();
        using var response = await client.GetAsync("/api/v1/webmail/mobileconfig");
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Mobileconfig_only_contains_the_callers_email_and_no_password()
    {
        var (tenantId, userId, email) = await SeedUserAsync();
        using var client = _factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/v1/webmail/mobileconfig");
        TestSessionHelper.Attach(request, tenantId, userId);
        using var response = await client.SendAsync(request);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("application/x-apple-aspen-config", response.Content.Headers.ContentType!.MediaType);
        var profileBytes = await response.Content.ReadAsByteArrayAsync();
        Assert.Contains("<!DOCTYPE plist PUBLIC \"-//Apple//DTD PLIST 1.0//EN\" \"http://www.apple.com/DTDs/PropertyList-1.0.dtd\">", System.Text.Encoding.UTF8.GetString(profileBytes));
        var profile = ParseProfile(profileBytes);
        var profileDictionary = profile.Root!.Element("dict")!;
        Assert.Equal("Configuration", PlistValue(profileDictionary, "PayloadType")!.Value);
        Assert.Equal("1", PlistValue(profileDictionary, "PayloadVersion")!.Value);
        Assert.False(string.IsNullOrWhiteSpace(PlistValue(profileDictionary, "PayloadDisplayName")!.Value));
        var profileUuid = PlistValue(profileDictionary, "PayloadUUID")!.Value;
        Assert.True(Guid.TryParse(profileUuid, out _));
        var payloads = profileDictionary.Element("array")!.Elements("dict").ToArray();
        var calendar = payloads.Single(payload => PlistValue(payload, "PayloadType")?.Value == "com.apple.caldav.account");
        Assert.Equal("dav.mailhost.test", PlistValue(calendar, "CalDAVHostName")!.Value);
        Assert.Equal("443", PlistValue(calendar, "CalDAVPort")!.Value);
        Assert.Equal("/dav/", PlistValue(calendar, "CalDAVPrincipalURL")!.Value);
        Assert.Equal(email, PlistValue(calendar, "CalDAVUsername")!.Value);
        Assert.DoesNotContain(calendar.Elements("key"), key => key.Value.Contains("Password", StringComparison.Ordinal));
        var mail = payloads.Single(payload => PlistValue(payload, "PayloadType")?.Value == "com.apple.mail.managed");
        Assert.Equal("com.apple.mail.managed", PlistValue(mail, "PayloadType")!.Value);
        Assert.Equal("EmailTypeIMAP", PlistValue(mail, "EmailAccountType")!.Value);
        Assert.Equal("EmailAuthPassword", PlistValue(mail, "IncomingMailServerAuthentication")!.Value);
        Assert.Equal("EmailAuthPassword", PlistValue(mail, "OutgoingMailServerAuthentication")!.Value);
        Assert.Equal("true", PlistValue(mail, "OutgoingPasswordSameAsIncomingPassword")!.Name.LocalName);
        Assert.Equal(email, PlistValue(mail, "EmailAddress")!.Value);
        Assert.Equal(email, PlistValue(mail, "IncomingMailServerUsername")!.Value);
        Assert.Equal(email, PlistValue(mail, "OutgoingMailServerUsername")!.Value);
        Assert.Equal("993", PlistValue(mail, "IncomingMailServerPortNumber")!.Value);
        Assert.Equal("465", PlistValue(mail, "OutgoingMailServerPortNumber")!.Value);
        Assert.DoesNotContain(mail.Elements("key"), key => key.Value.Contains("Password", StringComparison.Ordinal) && key.Value != "OutgoingPasswordSameAsIncomingPassword");

        using var secondRequest = new HttpRequestMessage(HttpMethod.Get, "/api/v1/webmail/mobileconfig");
        TestSessionHelper.Attach(secondRequest, tenantId, userId);
        using var secondResponse = await client.SendAsync(secondRequest);
        Assert.Equal(HttpStatusCode.OK, secondResponse.StatusCode);
        var secondProfile = ParseProfile(await secondResponse.Content.ReadAsByteArrayAsync()).Root!.Element("dict")!;
        Assert.Equal(profileUuid, PlistValue(secondProfile, "PayloadUUID")!.Value);
        var secondPayloads = secondProfile.Element("array")!.Elements("dict").ToArray();
        var secondMail = secondPayloads.Single(payload => PlistValue(payload, "PayloadType")?.Value == "com.apple.mail.managed");
        Assert.Equal(PlistValue(mail, "PayloadUUID")!.Value, PlistValue(secondMail, "PayloadUUID")!.Value);
    }

    [Fact]
    public async Task Mobileconfig_rejects_cross_tenant_user_identity()
    {
        var (tenantId, userId, _) = await SeedUserAsync();
        var otherTenant = Guid.NewGuid();
        await using (var db = CreateContext())
        {
            db.Tenants.Add(new Tenant { Id = otherTenant, Slug = $"other-{Guid.NewGuid():N}" });
            await db.SaveChangesAsync();
        }
        using var client = _factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/v1/webmail/mobileconfig");
        TestSessionHelper.Attach(request, tenantId, userId);
        request.Headers.Add("X-Tenant-Id", otherTenant.ToString());
        using var response = await client.SendAsync(request);
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.NotEqual(tenantId, otherTenant);
    }

    [Fact]
    public async Task Device_profile_embeds_token_only_in_password_fields_and_is_no_store()
    {
        var (tenantId, userId, email) = await SeedUserAsync();
        var credentialId = Guid.NewGuid(); var secret = new string('a', 43); var token = $"mdv_{credentialId:N}_{secret}";
        await using (var db = CreateContext())
        {
            db.DeviceCredentials.Add(new DeviceCredential { Id = credentialId, TenantId = tenantId, UserId = userId, Name = "Test phone", TokenHash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(secret))) });
            await db.SaveChangesAsync();
        }
        using var client = _factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Post, "https://localhost/api/v1/webmail/mobileconfig/device") { Content = System.Net.Http.Json.JsonContent.Create(new { token }) };
        request.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());
        TestSessionHelper.Attach(request, tenantId, userId);
        using var response = await client.SendAsync(request);
        Assert.True(response.StatusCode == HttpStatusCode.OK, $"Unexpected device-profile response: {(int)response.StatusCode} {await response.Content.ReadAsStringAsync()}");
        Assert.True(response.Headers.CacheControl?.NoStore);
        Assert.True(response.Headers.CacheControl?.NoCache);
        Assert.True(response.Headers.CacheControl?.MustRevalidate);
        var profile = ParseProfile(await response.Content.ReadAsByteArrayAsync()).Root!.Element("dict")!;
        var payloads = profile.Element("array")!.Elements("dict").ToArray();
        var calendar = payloads.Single(payload => PlistValue(payload, "PayloadType")?.Value == "com.apple.caldav.account");
        var mail = payloads.Single(payload => PlistValue(payload, "PayloadType")?.Value == "com.apple.mail.managed");
        Assert.Equal(email, PlistValue(calendar, "CalDAVUsername")!.Value);
        Assert.Equal(token, PlistValue(calendar, "CalDAVPassword")!.Value);
        Assert.Equal(token, PlistValue(mail, "IncomingMailServerPassword")!.Value);
        Assert.Equal(token, PlistValue(mail, "OutgoingMailServerPassword")!.Value);
        foreach (var payload in payloads)
        {
            var fields = payload.Elements().ToArray();
            for (var index = 0; index + 1 < fields.Length; index += 2)
                if (fields[index + 1].Value == token)
                    Assert.Contains(fields[index].Value, new[] { "CalDAVPassword", "IncomingMailServerPassword", "OutgoingMailServerPassword" });
        }
    }

    [Fact]
    public async Task Device_creation_requires_password_and_mfa_reauthentication()
    {
        var (tenantId, userId, email) = await SeedUserAsync();
        const string password = "Device-Reauth-Password!";
        const string secret = "JBSWY3DPEHPK3PXP";
        var domainId = Guid.NewGuid();
        var now = DateTimeOffset.UtcNow;
        var protector = _factory.Services.GetRequiredService<IDataProtectionProvider>().CreateProtector("Miautrix.Mail.UserTotpSecret.v1");
        await using (var db = CreateContext())
        {
            var user = await db.Users.SingleAsync(x => x.Id == userId);
            db.Memberships.Add(new Membership { TenantId = tenantId, UserId = userId, CreatedAt = now });
            db.UserCredentials.Add(new UserCredential { TenantId = tenantId, UserId = userId, PasswordHash = new Argon2idPasswordHasher().HashPassword(password), CreatedAt = now, UpdatedAt = now });
            db.Domains.Add(new Miautrix.Mail.Domain.Domain { Id = domainId, TenantId = tenantId, Name = email[(email.LastIndexOf('@') + 1)..], CreatedAt = now, UpdatedAt = now });
            db.UserMfa.Add(new UserMfa { TenantId = tenantId, UserId = userId, TotpSecretEncrypted = protector.Protect(secret), EnabledAt = now, LastUsedStep = 0 });
            await db.SaveChangesAsync();
        }

        try
        {
            using var client = _factory.CreateClient();
            async Task<HttpResponseMessage> Create(string suppliedPassword, string? mfaCode)
            {
                var request = new HttpRequestMessage(HttpMethod.Post, "/api/v1/webmail/devices")
                {
                    Content = System.Net.Http.Json.JsonContent.Create(new { name = "Reauth test", password = suppliedPassword, mfaCode }, options: ApiJson.Options)
                };
                request.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());
                TestSessionHelper.Attach(request, tenantId, userId);
                return await client.SendAsync(request);
            }
            using (var wrongPassword = await Create("wrong", "000000")) Assert.True(wrongPassword.StatusCode == HttpStatusCode.Unauthorized, await wrongPassword.Content.ReadAsStringAsync());
            using (var missingMfa = await Create(password, null)) Assert.True(missingMfa.StatusCode == HttpStatusCode.Unauthorized, await missingMfa.Content.ReadAsStringAsync());
            using (var wrongMfa = await Create(password, "not-a-code")) Assert.True(wrongMfa.StatusCode == HttpStatusCode.Unauthorized, await wrongMfa.Content.ReadAsStringAsync());
            await using var verify = CreateContext();
            Assert.Empty(await verify.DeviceCredentials.Where(x => x.TenantId == tenantId && x.UserId == userId).ToListAsync());
        }
        finally
        {
            await using var db = CreateContext();
            await db.DeviceCredentials.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
            await db.UserMfa.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
            await db.UserCredentials.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
            await db.Memberships.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
            await db.Users.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
            await db.Domains.Where(x => x.Id == domainId).ExecuteDeleteAsync();
            await db.Tenants.Where(x => x.Id == tenantId).ExecuteDeleteAsync();
        }
    }

    private static async Task<(Guid Tenant, Guid User, string Email)> SeedUserAsync()
    {
        var tenantId = Guid.NewGuid();
        var userId = Guid.NewGuid();
        var email = $"user-{Guid.NewGuid():N}@mobile-profile.test";
        await using var db = CreateContext();
        db.Tenants.Add(new Tenant { Id = tenantId, Slug = $"mobile-{Guid.NewGuid():N}" });
        db.Users.Add(new User { Id = userId, TenantId = tenantId, Email = email, Name = "Mobile Test User" });
        await db.SaveChangesAsync();
        return (tenantId, userId, email);
    }

    private static AppDbContext CreateContext() => new(new DbContextOptionsBuilder<AppDbContext>()
        .UseNpgsql(Environment.GetEnvironmentVariable("MIAUTRIX_DB_CONNECTION")).Options);

    private static XDocument ParseProfile(byte[] bytes)
    {
        using var stream = new MemoryStream(bytes);
        using var reader = XmlReader.Create(stream, new XmlReaderSettings { DtdProcessing = DtdProcessing.Parse, XmlResolver = null });
        var document = XDocument.Load(reader);
        Assert.Equal("-//Apple//DTD PLIST 1.0//EN", document.DocumentType?.PublicId);
        Assert.Equal("plist", document.Root?.Name.LocalName);
        return document;
    }

    private static XElement? PlistValue(XElement dictionary, string key)
    {
        var children = dictionary.Elements().ToArray();
        for (var index = 0; index + 1 < children.Length; index += 2)
        {
            if (children[index].Name.LocalName == "key" && children[index].Value == key) return children[index + 1];
        }
        return null;
    }
}
