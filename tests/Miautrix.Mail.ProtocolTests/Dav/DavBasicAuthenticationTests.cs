using System.Net;
using System.Net.Http.Headers;
using System.Text;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Identity;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Web.Infrastructure;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Microsoft.EntityFrameworkCore;
using DomainEntity = Miautrix.Mail.Domain.Domain;

namespace Miautrix.Mail.ProtocolTests.Dav;

public sealed class DavBasicAuthenticationTests
{
    [Fact]
    public async Task RefusesSpoofedForwardedHttpsFromNonLoopbackPeer()
    {
        using var loggerFactory = LoggerFactory.Create(_ => { });
        var options = Options.Create(new ForwardedHeadersOptions { ForwardedHeaders = ForwardedHeaders.XForwardedProto });
        var dav = new DavAuthenticationMiddleware(_ => Task.CompletedTask);
        var forwarded = new ForwardedHeadersMiddleware(context => dav.InvokeAsync(context), loggerFactory, options);
        var context = new DefaultHttpContext();
        context.Request.Path = "/dav/_auth-test";
        context.Request.Scheme = "http";
        context.Connection.RemoteIpAddress = IPAddress.Parse("203.0.113.7");
        context.Request.Headers["X-Forwarded-Proto"] = "https";

        await forwarded.Invoke(context);

        Assert.Equal(StatusCodes.Status403Forbidden, context.Response.StatusCode);
        Assert.Equal("http", context.Request.Scheme);
    }

    [Fact]
    public async Task Dav_requires_tls_returns_basic_challenge_and_sets_principal()
    {
        var connection = Environment.GetEnvironmentVariable("MIAUTRIX_DB_CONNECTION")
            ?? throw new InvalidOperationException("MIAUTRIX_DB_CONNECTION is required.");
        var ids = await SeedAsync(connection);
        var previousStoragePath = Environment.GetEnvironmentVariable("MIAUTRIX_STORAGE_DIR");
        var storagePath = Path.Combine(Path.GetTempPath(), "miautrix-dav-auth-" + Guid.NewGuid().ToString("N"));
        Environment.SetEnvironmentVariable("MIAUTRIX_STORAGE_DIR", storagePath);
        try
        {
            using var factory = new WebApplicationFactory<Miautrix.Mail.Web.Program>().WithWebHostBuilder(builder => builder.UseEnvironment("Testing"));
            using var plainClient = factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false, BaseAddress = new Uri("http://localhost") });
            using var client = factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false, BaseAddress = new Uri("https://localhost") });
            using var plain = await plainClient.GetAsync("/dav/_auth-test");
            Assert.Equal(HttpStatusCode.Forbidden, plain.StatusCode);

            using var proxiedRequest = new HttpRequestMessage(HttpMethod.Get, "/dav/_auth-test");
            proxiedRequest.Headers.Add("X-Forwarded-Proto", "https");
            using var proxiedResponse = await plainClient.SendAsync(proxiedRequest);
            Assert.Equal(HttpStatusCode.Unauthorized, proxiedResponse.StatusCode);
            Assert.Contains("Basic realm=\"Miautrix CalDAV\"", proxiedResponse.Headers.WwwAuthenticate.ToString());

            using var missing = new HttpRequestMessage(HttpMethod.Get, "/dav/_auth-test");
            using var unauthorized = await client.SendAsync(missing);
            Assert.Equal(HttpStatusCode.Unauthorized, unauthorized.StatusCode);
            Assert.Contains("Basic realm=\"Miautrix CalDAV\"", unauthorized.Headers.WwwAuthenticate.ToString());

            using var invalid = new HttpRequestMessage(HttpMethod.Get, "/dav/_auth-test");
            invalid.Headers.Authorization = new AuthenticationHeaderValue("Basic", Convert.ToBase64String(Encoding.UTF8.GetBytes($"{ids.Email}:wrong-password")));
            using var denied = await client.SendAsync(invalid);
            Assert.Equal(HttpStatusCode.Unauthorized, denied.StatusCode);
            Assert.Contains("Basic realm=\"Miautrix CalDAV\"", denied.Headers.WwwAuthenticate.ToString());

            using var success = new HttpRequestMessage(HttpMethod.Get, "/dav/_auth-test");
            success.Headers.Authorization = new AuthenticationHeaderValue("Basic", Convert.ToBase64String(Encoding.UTF8.GetBytes($"{ids.Email}:dav-test-password")));
            using var accepted = await client.SendAsync(success);
            Assert.Equal(HttpStatusCode.OK, accepted.StatusCode);
            Assert.Contains(ids.UserId.ToString("D"), await accepted.Content.ReadAsStringAsync());
        }
        finally
        {
            await using var db = IsolatedContext(connection);
            await db.Memberships.Where(x => x.TenantId == ids.TenantId).ExecuteDeleteAsync();
            await db.UserCredentials.Where(x => x.TenantId == ids.TenantId).ExecuteDeleteAsync();
            await db.Users.Where(x => x.TenantId == ids.TenantId).ExecuteDeleteAsync();
            await db.Domains.Where(x => x.TenantId == ids.TenantId).ExecuteDeleteAsync();
            await db.Tenants.Where(x => x.Id == ids.TenantId).ExecuteDeleteAsync();
            Environment.SetEnvironmentVariable("MIAUTRIX_STORAGE_DIR", previousStoragePath);
            if (Directory.Exists(storagePath)) Directory.Delete(storagePath, recursive: true);
        }
    }

    [Fact]
    public async Task Dav_accepts_device_token_and_refuses_it_after_password_change_revocation()
    {
        var connection = Environment.GetEnvironmentVariable("MIAUTRIX_DB_CONNECTION")
            ?? throw new InvalidOperationException("MIAUTRIX_DB_CONNECTION is required.");
        var ids = await SeedAsync(connection);
        var credentialId = Guid.NewGuid();
        var secret = Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32)).TrimEnd('=').Replace('+', '-').Replace('/', '_');
        var token = $"mdv_{credentialId:N}_{secret}";
        try
        {
            await using (var db = IsolatedContext(connection))
            {
                db.DeviceCredentials.Add(new DeviceCredential { Id = credentialId, TenantId = ids.TenantId, UserId = ids.UserId, Name = "Wire test", TokenHash = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(Encoding.UTF8.GetBytes(secret))) });
                await db.SaveChangesAsync();
            }
            using var factory = new WebApplicationFactory<Miautrix.Mail.Web.Program>().WithWebHostBuilder(builder => builder.UseEnvironment("Testing"));
            using var client = factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false, BaseAddress = new Uri("https://localhost") });
            async Task<HttpResponseMessage> Propfind()
            {
                var request = new HttpRequestMessage(new HttpMethod("PROPFIND"), "/dav/") { Content = new StringContent("<d:propfind xmlns:d=\"DAV:\"><d:prop><d:resourcetype/></d:prop></d:propfind>", Encoding.UTF8, "application/xml") };
                request.Headers.Add("Depth", "0");
                request.Headers.Authorization = new AuthenticationHeaderValue("Basic", Convert.ToBase64String(Encoding.UTF8.GetBytes($"{ids.Email}:{token}")));
                return await client.SendAsync(request);
            }
            using (var accepted = await Propfind()) Assert.Equal((HttpStatusCode)207, accepted.StatusCode);
            await using (var db = IsolatedContext(connection))
            {
                await db.DeviceCredentials.Where(x => x.Id == credentialId).ExecuteUpdateAsync(s => s.SetProperty(x => x.RevokedAt, DateTimeOffset.UtcNow));
            }
            using var refused = await Propfind();
            Assert.Equal(HttpStatusCode.Unauthorized, refused.StatusCode);
        }
        finally
        {
            await using var db = IsolatedContext(connection);
            await db.DeviceCredentials.Where(x => x.Id == credentialId).ExecuteDeleteAsync();
            await db.Memberships.Where(x => x.TenantId == ids.TenantId).ExecuteDeleteAsync();
            await db.UserCredentials.Where(x => x.TenantId == ids.TenantId).ExecuteDeleteAsync();
            await db.Users.Where(x => x.TenantId == ids.TenantId).ExecuteDeleteAsync();
            await db.Domains.Where(x => x.TenantId == ids.TenantId).ExecuteDeleteAsync();
            await db.Tenants.Where(x => x.Id == ids.TenantId).ExecuteDeleteAsync();
        }
    }

    private static async Task<(Guid TenantId, Guid UserId, string Email)> SeedAsync(string connection)
    {
        await using var db = IsolatedContext(connection);
        var now = DateTimeOffset.UtcNow;
        var tenantId = Guid.NewGuid();
        var userId = Guid.NewGuid();
        var email = $"dav_{Guid.NewGuid():N}@miautrix.test";
        var domainId = Guid.NewGuid();
        db.Tenants.Add(new Tenant { Id = tenantId, Slug = $"dav-{Guid.NewGuid():N}", CreatedAt = now, UpdatedAt = now });
        db.Domains.Add(new DomainEntity { Id = domainId, TenantId = tenantId, Name = "miautrix.test", IsVerified = true, CreatedAt = now, UpdatedAt = now });
        db.Users.Add(new User { Id = userId, TenantId = tenantId, Email = email, Name = "DAV Test", CreatedAt = now, UpdatedAt = now });
        db.Memberships.Add(new Membership { TenantId = tenantId, UserId = userId, CreatedAt = now, UpdatedAt = now });
        db.UserCredentials.Add(new UserCredential { TenantId = tenantId, UserId = userId, PasswordHash = new Argon2idPasswordHasher().HashPassword("dav-test-password"), CreatedAt = now, UpdatedAt = now });
        await db.SaveChangesAsync();
        return (tenantId, userId, email);
    }

    private static AppDbContext IsolatedContext(string connection) => new(new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(connection).Options);
}
