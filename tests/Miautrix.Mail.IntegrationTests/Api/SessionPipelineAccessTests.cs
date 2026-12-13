using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Identity;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Web.Infrastructure;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;

namespace Miautrix.Mail.IntegrationTests.Api;

[Trait("Category", "Api")]
public sealed class SessionPipelineAccessTests : IClassFixture<WebApplicationFactory<Miautrix.Mail.Web.Program>>
{
    private readonly HttpClient _client;
    public SessionPipelineAccessTests(WebApplicationFactory<Miautrix.Mail.Web.Program> factory) => _client = factory.CreateClient();

    [Fact]
    public async Task Real_login_session_can_access_devices_and_mfa_endpoints()
    {
        const string password = "Session-Device-Password-123!";
        var user = await SeedAsync(password);
        try
        {
            var bearer = await LoginAsync(user.Email, password);
            using var list = await SendAsync(HttpMethod.Get, "/api/v1/webmail/devices", bearer);
            Assert.Equal(HttpStatusCode.OK, list.StatusCode);
            using var status = await SendAsync(HttpMethod.Get, "/api/v1/auth/mfa/status", bearer);
            Assert.Equal(HttpStatusCode.OK, status.StatusCode);
            using var startMfa = await SendAsync(HttpMethod.Post, "/api/v1/auth/mfa/enrollment/start", bearer, new { });
            Assert.Equal(HttpStatusCode.OK, startMfa.StatusCode);

            using var create = await SendAsync(HttpMethod.Post, "/api/v1/webmail/devices", bearer,
                new { name = "Session pipeline", password, mfaCode = (string?)null });
            Assert.Equal(HttpStatusCode.OK, create.StatusCode);
            using var createdJson = JsonDocument.Parse(await create.Content.ReadAsStringAsync());
            var credentialId = createdJson.RootElement.GetProperty("data").GetProperty("id").GetGuid();
            using var revoke = await SendAsync(HttpMethod.Delete, $"/api/v1/webmail/devices/{credentialId}", bearer);
            Assert.Equal(HttpStatusCode.NoContent, revoke.StatusCode);
        }
        finally { await DeleteAsync(user.TenantId); }
    }

    [Fact]
    public async Task Missing_session_is_json_401_without_basic_challenge()
    {
        var (tenant, userId, email) = await SeedAsync("No-session-password-123!");
        try
        {
            foreach (var path in new[] { "/api/v1/webmail/devices", "/api/v1/auth/mfa/status" })
            {
                using var response = await _client.GetAsync(path);
                Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
                Assert.Empty(response.Headers.WwwAuthenticate);
                Assert.Equal("application/json", response.Content.Headers.ContentType?.MediaType);
                using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
                Assert.Equal("unauthorized", body.RootElement.GetProperty("error").GetProperty("code").GetString());
            }
            using (var response = await SendAsync(HttpMethod.Post, "/api/v1/auth/mfa/enrollment/start", null, new { }))
            {
                Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
                Assert.Empty(response.Headers.WwwAuthenticate);
            }
            using var login = await SendAsync(HttpMethod.Post, "/api/v1/auth/login", null,
                new { emailOrUsername = email, password = "No-session-password-123!" });
            Assert.Equal(HttpStatusCode.OK, login.StatusCode);
            Assert.NotEqual(Guid.Empty, tenant);
            Assert.NotEqual(Guid.Empty, userId);
        }
        finally { await DeleteAsync(tenant); }
    }

    [Fact]
    public async Task Enrollment_only_token_is_limited_to_explicit_enrollment_actions()
    {
        const string password = "Mfa-Enroll-Password-123!";
        var user = await SeedAsync(password, enforceMfa: true);
        try
        {
            using var login = await SendAsync(HttpMethod.Post, "/api/v1/auth/login", null,
                new { emailOrUsername = user.Email, password });
            Assert.Equal(HttpStatusCode.Unauthorized, login.StatusCode);
            using var loginBody = JsonDocument.Parse(await login.Content.ReadAsStringAsync());
            var enrollmentToken = loginBody.RootElement.GetProperty("enrollment_token").GetString();
            Assert.False(string.IsNullOrWhiteSpace(enrollmentToken));

            using var start = await SendAsync(HttpMethod.Post, "/api/v1/auth/login", null,
                new { mfaAction = "start_enrollment", enrollmentToken });
            Assert.Equal(HttpStatusCode.OK, start.StatusCode);
            using var startBody = JsonDocument.Parse(await start.Content.ReadAsStringAsync());
            var secret = startBody.RootElement.GetProperty("data").GetProperty("secret").GetString()!;
            var totp = new OtpNet.Totp(OtpNet.Base32Encoding.ToBytes(secret)).ComputeTotp();
            using var confirm = await SendAsync(HttpMethod.Post, "/api/v1/auth/login", null,
                new { mfaAction = "confirm_enrollment", enrollmentToken, totpCode = totp });
            Assert.Equal(HttpStatusCode.OK, confirm.StatusCode);

            using var devicesWithEnrollmentBearer = await SendAsync(HttpMethod.Get, "/api/v1/webmail/devices", enrollmentToken);
            Assert.Equal(HttpStatusCode.Unauthorized, devicesWithEnrollmentBearer.StatusCode);
            Assert.Empty(devicesWithEnrollmentBearer.Headers.WwwAuthenticate);
            using var statusWithEnrollmentBearer = await SendAsync(HttpMethod.Get, "/api/v1/auth/mfa/status", enrollmentToken);
            Assert.Equal(HttpStatusCode.Unauthorized, statusWithEnrollmentBearer.StatusCode);
            Assert.Empty(statusWithEnrollmentBearer.Headers.WwwAuthenticate);
        }
        finally { await DeleteAsync(user.TenantId); }
    }

    private async Task<string> LoginAsync(string email, string password)
    {
        using var response = await SendAsync(HttpMethod.Post, "/api/v1/auth/login", null, new { emailOrUsername = email, password });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return body.RootElement.GetProperty("token").GetString()!;
    }

    private async Task<HttpResponseMessage> SendAsync(HttpMethod method, string path, string? bearer, object? body = null)
    {
        var request = new HttpRequestMessage(method, path);
        if (body is not null) request.Content = JsonContent.Create(body, options: ApiJson.Options);
        if (bearer is not null) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", bearer);
        if (method != HttpMethod.Get) request.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());
        return await _client.SendAsync(request);
    }

    private static async Task<(Guid TenantId, Guid UserId, string Email)> SeedAsync(string password, bool enforceMfa = false)
    {
        var tenantId = Guid.NewGuid(); var userId = Guid.NewGuid(); var domainId = Guid.NewGuid();
        var email = $"session-{userId:N}@session-pipeline.test"; var now = DateTimeOffset.UtcNow;
        await using var db = CreateContext();
        db.Tenants.Add(new Tenant { Id = tenantId, Slug = $"session-{tenantId:N}", CreatedAt = now, UpdatedAt = now });
        db.Domains.Add(new Miautrix.Mail.Domain.Domain { Id = domainId, TenantId = tenantId, Name = "session-pipeline.test", IsVerified = true, MfaEnforced = enforceMfa, CreatedAt = now, UpdatedAt = now });
        db.Users.Add(new User { Id = userId, TenantId = tenantId, Email = email, Name = "Session pipeline user", CreatedAt = now, UpdatedAt = now });
        db.Memberships.Add(new Membership { TenantId = tenantId, UserId = userId, CreatedAt = now });
        db.UserCredentials.Add(new UserCredential { TenantId = tenantId, UserId = userId, PasswordHash = new Argon2idPasswordHasher().HashPassword(password), Algorithm = "argon2id", CreatedAt = now, UpdatedAt = now });
        await db.SaveChangesAsync();
        return (tenantId, userId, email);
    }

    private static async Task DeleteAsync(Guid tenantId)
    {
        await using var db = CreateContext();
        await db.DeviceCredentials.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
        await db.UserMfaRecoveryCodes.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
        await db.UserMfa.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
        await db.Sessions.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
        await db.Memberships.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
        await db.UserCredentials.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
        await db.Users.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
        await db.Domains.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
        await db.Tenants.Where(x => x.Id == tenantId).ExecuteDeleteAsync();
    }

    private static AppDbContext CreateContext() => new(new DbContextOptionsBuilder<AppDbContext>()
        .UseNpgsql(Environment.GetEnvironmentVariable("MIAUTRIX_DB_CONNECTION")).Options);
}
