using System.Net;
using System.Text;
using System.Text.Json;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Miautrix.Mail.Application.Auth;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Identity;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Web;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using OtpNet;
using Xunit;

namespace Miautrix.Mail.IntegrationTests.Auth;

[Trait("Category", "Api")]
public sealed class MfaLoginTests(WebApplicationFactory<global::Miautrix.Mail.Web.Program> factory) : IClassFixture<WebApplicationFactory<global::Miautrix.Mail.Web.Program>>
{
    private static string Connection => Environment.GetEnvironmentVariable("MIAUTRIX_DB_CONNECTION") ?? throw new InvalidOperationException("MIAUTRIX_DB_CONNECTION is required.");
    private static AppDbContext Context() => new(new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(Connection).Options);

    [Fact]
    public async Task TOTP_login_rejects_missing_wrong_and_replayed_codes_and_encrypts_secret()
    {
        var tenant = Guid.NewGuid(); var user = Guid.NewGuid(); var email = $"mfa-{user:N}@example.test"; const string password = "MfaTestPassword123!";
        var secret = Base32Encoding.ToString(KeyGeneration.GenerateRandomKey(20));
        var protector = factory.Services.GetRequiredService<IDataProtectionProvider>().CreateProtector("Miautrix.Mail.UserTotpSecret.v1");
        var encrypted = protector.Protect(secret);
        await SeedAsync(tenant, user, email, password, encrypted);
        try
        {
            using var client = factory.CreateClient();
            var missing = await LoginAsync(client, email, password, null);
            Assert.Equal(HttpStatusCode.Unauthorized, missing.StatusCode);
            var missingBody = await missing.Content.ReadAsStringAsync();
            Assert.Contains("mfa_required", missingBody);
            Assert.DoesNotContain("refresh_token", missingBody, StringComparison.OrdinalIgnoreCase);
            using (var bad = await LoginAsync(client, email, password, "000000")) Assert.Equal(HttpStatusCode.Unauthorized, bad.StatusCode);
            var code = new Totp(Base32Encoding.ToBytes(secret)).ComputeTotp(DateTime.UtcNow);
            using (var accepted = await LoginAsync(client, email, password, code)) Assert.Equal(HttpStatusCode.OK, accepted.StatusCode);
            using (var replayed = await LoginAsync(client, email, password, code)) Assert.Equal(HttpStatusCode.Unauthorized, replayed.StatusCode);
            await using var db = Context();
            var stored = await db.UserMfa.SingleAsync(x => x.TenantId == tenant && x.UserId == user);
            Assert.NotEqual(secret, stored.TotpSecretEncrypted);
            Assert.True(stored.LastUsedStep >= 0);
            Assert.True((await db.Users.SingleAsync(x => x.Id == user)).FailedLoginCount >= 1);
        }
        finally { await CleanupAsync(tenant); }
    }

    [Fact]
    public async Task Recovery_code_is_single_use()
    {
        var tenant = Guid.NewGuid(); var user = Guid.NewGuid(); var email = $"recovery-{user:N}@example.test"; const string password = "MfaTestPassword123!";
        var secret = Base32Encoding.ToString(KeyGeneration.GenerateRandomKey(20));
        var encrypted = factory.Services.GetRequiredService<IDataProtectionProvider>().CreateProtector("Miautrix.Mail.UserTotpSecret.v1").Protect(secret);
        const string recoveryCode = "9C5712A3B82E4D77";
        await SeedAsync(tenant, user, email, password, encrypted, recoveryCode);
        try
        {
            using var client = factory.CreateClient();
            using (var accepted = await LoginAsync(client, email, password, recoveryCode)) Assert.Equal(HttpStatusCode.OK, accepted.StatusCode);
            using (var replay = await LoginAsync(client, email, password, recoveryCode)) Assert.Equal(HttpStatusCode.Unauthorized, replay.StatusCode);
            await using var db = Context();
            Assert.NotNull((await db.UserMfaRecoveryCodes.SingleAsync(x => x.TenantId == tenant && x.UserId == user)).UsedAt);
        }
        finally { await CleanupAsync(tenant); }
    }

    [Fact]
    public async Task Enforced_domain_gets_enrollment_only_token_then_can_enroll()
    {
        var tenant = Guid.NewGuid(); var user = Guid.NewGuid(); var email = $"enroll-{user:N}@example.test"; const string password = "MfaTestPassword123!";
        await SeedAsync(tenant, user, email, password, null, enforced: true);
        try
        {
            var username = email[..email.IndexOf('@')];
            using (var scope = factory.Services.CreateScope())
            {
                var validator = scope.ServiceProvider.GetRequiredService<ICredentialValidator>();
                var protocolResult = await validator.ValidateAsync(username, password, CredentialProtocol.Imap, "127.0.0.1");
                Assert.Equal(CredentialReason.MfaPasswordAuditOnly, protocolResult.Reason);
                Assert.Equal(user, protocolResult.Principal?.UserId);
            }
            using var client = factory.CreateClient();
            using var response = await LoginAsync(client, username, password, null);
            Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
            using var login = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            var token = login.RootElement.GetProperty("enrollment_token").GetString()!;
            Assert.Equal("mfa_enrollment_required", login.RootElement.GetProperty("code").GetString());
            using var protectedRequest = new HttpRequestMessage(HttpMethod.Get, "/api/v1/system/info");
            protectedRequest.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            using var rejected = await client.SendAsync(protectedRequest);
            Assert.Equal(HttpStatusCode.Unauthorized, rejected.StatusCode);

            var start = await client.PostAsync("/api/v1/auth/login", JsonContent.Create(new { mfa_action = "start_enrollment", enrollment_token = token }));
            Assert.Equal(HttpStatusCode.OK, start.StatusCode);
            using var setup = JsonDocument.Parse(await start.Content.ReadAsStringAsync());
            var secret = setup.RootElement.GetProperty("data").GetProperty("secret").GetString()!;
            var code = new Totp(Base32Encoding.ToBytes(secret)).ComputeTotp(DateTime.UtcNow);
            var confirm = await client.PostAsync("/api/v1/auth/login", JsonContent.Create(new { mfa_action = "confirm_enrollment", totp_code = code, enrollment_token = token }));
            Assert.Equal(HttpStatusCode.OK, confirm.StatusCode);
            using var result = JsonDocument.Parse(await confirm.Content.ReadAsStringAsync());
            Assert.Equal(10, result.RootElement.GetProperty("data").GetProperty("recoveryCodes").GetArrayLength());
            using var normal = await LoginAsync(client, username, password, code);
            Assert.Equal(HttpStatusCode.OK, normal.StatusCode);
        }
        finally { await CleanupAsync(tenant); }
    }

    [Fact]
    public async Task Admin_reset_is_audited_and_cross_tenant_targets_are_hidden()
    {
        var tenant = Guid.NewGuid(); var actor = Guid.NewGuid(); var target = Guid.NewGuid(); var foreignTenant = Guid.NewGuid(); var foreignUser = Guid.NewGuid();
        var protector = factory.Services.GetRequiredService<IDataProtectionProvider>().CreateProtector("Miautrix.Mail.UserTotpSecret.v1");
        await SeedAdminAsync(tenant, actor, target, foreignTenant, foreignUser, protector.Protect(Base32Encoding.ToString(KeyGeneration.GenerateRandomKey(20))));
        try
        {
            using var client = factory.CreateClient();
            using var request = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/users/{target:D}/mfa/reset");
            request.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());
            global::Miautrix.Mail.IntegrationTests.TestSessionHelper.Attach(request, tenant, actor);
            using var response = await client.SendAsync(request);
            Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
            await using var db = Context();
            Assert.False(await db.UserMfa.AnyAsync(x => x.TenantId == tenant && x.UserId == target));
            Assert.True(await db.AuditLogs.AnyAsync(x => x.TenantId == tenant && x.ActorId == actor && x.TargetId == target && x.Action == "user.mfa.reset"));
            using var foreignRequest = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/users/{foreignUser:D}/mfa/reset");
            foreignRequest.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());
            global::Miautrix.Mail.IntegrationTests.TestSessionHelper.Attach(foreignRequest, tenant, actor);
            using var foreignResponse = await client.SendAsync(foreignRequest);
            Assert.Equal(HttpStatusCode.NotFound, foreignResponse.StatusCode);
        }
        finally { await CleanupAsync(tenant); await CleanupAsync(foreignTenant); }
    }

    [Fact]
    public async Task Domain_enforcement_refuses_self_disable()
    {
        var tenant = Guid.NewGuid(); var user = Guid.NewGuid(); var email = $"enforced-{user:N}@example.test"; const string password = "MfaTestPassword123!";
        var secret = Base32Encoding.ToString(KeyGeneration.GenerateRandomKey(20));
        var encrypted = factory.Services.GetRequiredService<IDataProtectionProvider>().CreateProtector("Miautrix.Mail.UserTotpSecret.v1").Protect(secret);
        await SeedAsync(tenant, user, email, password, encrypted, enforced: true);
        try
        {
            using var scope = factory.Services.CreateScope();
            var service = scope.ServiceProvider.GetRequiredService<Miautrix.Mail.Application.Auth.IMfaService>();
            var code = new Totp(Base32Encoding.ToBytes(secret)).ComputeTotp(DateTime.UtcNow);
            Assert.False(await service.DisableAsync(tenant, user, password, code));
            await using var db = Context();
            Assert.NotNull((await db.UserMfa.SingleAsync(x => x.TenantId == tenant && x.UserId == user)).EnabledAt);
        }
        finally { await CleanupAsync(tenant); }
    }

    private static async Task<HttpResponseMessage> LoginAsync(HttpClient client, string email, string password, string? code)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/login")
        {
            Content = new StringContent(JsonSerializer.Serialize(new { email_or_username = email, password, totp_code = code }), Encoding.UTF8, "application/json")
        };
        request.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());
        return await client.SendAsync(request);
    }

    private static async Task SeedAsync(Guid tenant, Guid user, string email, string password, string? encrypted, string? recoveryCode = null, bool enforced = false)
    {
        await using var db = Context();
        db.Tenants.Add(new Tenant { Id = tenant, Slug = $"mfa-{tenant:N}" });
        db.Users.Add(new User { Id = user, TenantId = tenant, Email = email, Name = "MFA Test", IsActive = true });
        db.UserCredentials.Add(new UserCredential { Id = Guid.NewGuid(), TenantId = tenant, UserId = user, Algorithm = "argon2id", PasswordHash = new Argon2idPasswordHasher().HashPassword(password) });
        db.Memberships.Add(new Membership { Id = Guid.NewGuid(), TenantId = tenant, UserId = user });
        if (encrypted is not null) db.UserMfa.Add(new UserMfa { TenantId = tenant, UserId = user, TotpSecretEncrypted = encrypted, EnabledAt = DateTimeOffset.UtcNow });
        if (enforced) db.Domains.Add(new Miautrix.Mail.Domain.Domain { Id = Guid.NewGuid(), TenantId = tenant, Name = "example.test", MfaEnforced = true });
        if (recoveryCode is not null) db.UserMfaRecoveryCodes.Add(new UserMfaRecoveryCode { TenantId = tenant, UserId = user, CodeHash = new Argon2idPasswordHasher().HashPassword(recoveryCode) });
        await db.SaveChangesAsync();
    }

    private static async Task SeedAdminAsync(Guid tenant, Guid actor, Guid target, Guid foreignTenant, Guid foreignUser, string encrypted)
    {
        await using var db = Context();
        db.Tenants.AddRange(new Tenant { Id = tenant, Slug = $"admin-{tenant:N}" }, new Tenant { Id = foreignTenant, Slug = $"foreign-{foreignTenant:N}" });
        db.Users.AddRange(new User { Id = actor, TenantId = tenant, Email = $"actor-{actor:N}@example.test", Name = "Admin", IsActive = true }, new User { Id = target, TenantId = tenant, Email = $"target-{target:N}@example.test", Name = "Target", IsActive = true }, new User { Id = foreignUser, TenantId = foreignTenant, Email = $"foreign-{foreignUser:N}@example.test", Name = "Foreign", IsActive = true });
        var role = new Role { Id = Guid.NewGuid(), TenantId = tenant, Code = "admin", Name = "Admin" };
        var reset = new Permission { Id = Guid.NewGuid(), TenantId = tenant, Code = "user.mfa.reset", Name = "MFA reset" };
        db.Roles.Add(role); db.Permissions.Add(reset);
        db.RolePermissions.Add(new RolePermission { Id = Guid.NewGuid(), TenantId = tenant, RoleId = role.Id, PermissionId = reset.Id });
        db.Memberships.Add(new Membership { Id = Guid.NewGuid(), TenantId = tenant, UserId = actor, RoleId = role.Id });
        db.UserMfa.Add(new UserMfa { TenantId = tenant, UserId = target, TotpSecretEncrypted = encrypted, EnabledAt = DateTimeOffset.UtcNow });
        await db.SaveChangesAsync();
    }

    private static async Task CleanupAsync(Guid tenant)
    {
        await using var db = Context();
        await db.UserMfaRecoveryCodes.Where(x => x.TenantId == tenant).ExecuteDeleteAsync();
        await db.UserMfa.Where(x => x.TenantId == tenant).ExecuteDeleteAsync();
        await db.Memberships.Where(x => x.TenantId == tenant).ExecuteDeleteAsync();
        await db.AuditLogs.Where(x => x.TenantId == tenant).ExecuteDeleteAsync();
        await db.RolePermissions.Where(x => x.TenantId == tenant).ExecuteDeleteAsync();
        await db.Permissions.Where(x => x.TenantId == tenant).ExecuteDeleteAsync();
        await db.Roles.Where(x => x.TenantId == tenant).ExecuteDeleteAsync();
        await db.Domains.Where(x => x.TenantId == tenant).ExecuteDeleteAsync();
        await db.RefreshTokens.Where(x => x.TenantId == tenant).ExecuteDeleteAsync();
        await db.Sessions.Where(x => x.TenantId == tenant).ExecuteDeleteAsync();
        await db.UserCredentials.Where(x => x.TenantId == tenant).ExecuteDeleteAsync();
        await db.Users.Where(x => x.TenantId == tenant).ExecuteDeleteAsync();
        await db.Tenants.Where(x => x.Id == tenant).ExecuteDeleteAsync();
    }
}
