using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Xml.Linq;
using Miautrix.Licensing.Client;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Licensing;
using Miautrix.Mail.Persistence;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Miautrix.Mail.Identity;

namespace Miautrix.Mail.IntegrationTests.Licensing;

[Trait("Category", "Licensing")]
public sealed class LicenseApiIntegrationTests(WebApplicationFactory<Miautrix.Mail.Web.Program> factory, IsolatedPostgresFixture postgres)
    : IClassFixture<WebApplicationFactory<Miautrix.Mail.Web.Program>>, IClassFixture<IsolatedPostgresFixture>
{
    [Fact]
    public async Task LicensingApi_IsOwnerOnly_Audited_AndNeverReturnsPlaintextKey()
    {
        var connection = await postgres.CreateDatabaseAsync();
        var tenantId = Guid.NewGuid();
        var ownerId = Guid.NewGuid();
        var adminId = Guid.NewGuid();
        var ownerRoleId = Guid.NewGuid();
        var adminRoleId = Guid.NewGuid();
        var permissionId = Guid.NewGuid();
        const string secretKey = "LIC-API-SECRET-9876";
        using var signer = RSA.Create(2048);
        var publicKey = signer.ExportSubjectPublicKeyInfoPem();
        var hardware = new LinuxHardwareFingerprintProvider().Read();
        var api = new FixedApiClient(SignedFile(signer, hardware, secretKey));
        var ownerToken = CreateToken();
        var adminToken = CreateToken();

        await using (var db = CreateContext(connection))
        {
            db.Tenants.Add(new Tenant { Id = tenantId, Slug = $"license-api-{tenantId:N}" });
            db.Users.AddRange(
                new User { Id = ownerId, TenantId = tenantId, Email = $"owner-{ownerId:N}@test.invalid", Name = "Owner" },
                new User { Id = adminId, TenantId = tenantId, Email = $"admin-{adminId:N}@test.invalid", Name = "Admin" });
            db.Roles.AddRange(
                new Role { Id = ownerRoleId, TenantId = tenantId, Code = "owner", Name = "Owner" },
                new Role { Id = adminRoleId, TenantId = tenantId, Code = "admin", Name = "Admin" });
            db.Permissions.Add(new Permission { Id = permissionId, TenantId = tenantId, Code = "license.manage", Name = "Manage license" });
            db.RolePermissions.Add(new RolePermission { TenantId = tenantId, RoleId = ownerRoleId, PermissionId = permissionId });
            db.Memberships.AddRange(
                new Membership { TenantId = tenantId, UserId = ownerId, RoleId = ownerRoleId },
                new Membership { TenantId = tenantId, UserId = adminId, RoleId = adminRoleId });
            db.Sessions.AddRange(
                NewSession(tenantId, ownerId, ownerToken),
                NewSession(tenantId, adminId, adminToken));
            await db.SaveChangesAsync();
        }

        using var testFactory = factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<AppDbContext>();
            services.RemoveAll<DbContextOptions<AppDbContext>>();
            services.AddDbContext<AppDbContext>(options => options.UseNpgsql(connection));
            services.RemoveAll<ILicensingApiClient>();
            services.AddSingleton<ILicensingApiClient>(api);
            services.RemoveAll<ILicensePublicKeyProvider>();
            services.AddSingleton<ILicensePublicKeyProvider>(new TestPublicKeyProvider(publicKey));
        }));
        using var ownerClient = testFactory.CreateClient();
        using var adminClient = testFactory.CreateClient();
        ownerClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", ownerToken);
        adminClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);

        try
        {
            var ownerStatus = await ownerClient.GetAsync("/api/v1/admin/licensing");
            Assert.Equal(HttpStatusCode.OK, ownerStatus.StatusCode);
            var initialJson = await ownerStatus.Content.ReadAsStringAsync();
            Assert.DoesNotContain(secretKey, initialJson, StringComparison.Ordinal);

            var adminStatus = await adminClient.GetAsync("/api/v1/admin/licensing");
            Assert.Equal(HttpStatusCode.NotFound, adminStatus.StatusCode);
            using var activate = new StringContent(JsonSerializer.Serialize(new { license_key = secretKey }), Encoding.UTF8, "application/json");
            using var activationRequest = new HttpRequestMessage(HttpMethod.Post, "/api/v1/admin/licensing/activate") { Content = activate };
            activationRequest.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());
            using var activated = await ownerClient.SendAsync(activationRequest);
            Assert.Equal(HttpStatusCode.OK, activated.StatusCode);
            var activatedJson = await activated.Content.ReadAsStringAsync();
            Assert.Contains("9876", activatedJson, StringComparison.Ordinal);
            Assert.DoesNotContain(secretKey, activatedJson, StringComparison.Ordinal);

            using var deniedActivation = new StringContent(JsonSerializer.Serialize(new { license_key = secretKey }), Encoding.UTF8, "application/json");
            using var adminActivationRequest = new HttpRequestMessage(HttpMethod.Post, "/api/v1/admin/licensing/activate") { Content = deniedActivation };
            adminActivationRequest.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());
            using var adminActivation = await adminClient.SendAsync(adminActivationRequest);
            Assert.Equal(HttpStatusCode.NotFound, adminActivation.StatusCode);

            using var checkinRequest = new HttpRequestMessage(HttpMethod.Post, "/api/v1/admin/licensing/checkin");
            checkinRequest.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());
            using var checkin = await ownerClient.SendAsync(checkinRequest);
            Assert.Equal(HttpStatusCode.OK, checkin.StatusCode);
            await using var verify = CreateContext(connection);
            Assert.True(await verify.AuditLogs.AnyAsync(x => x.TenantId == tenantId && x.ActorId == ownerId && x.Action == "license.viewed"));
            Assert.True(await verify.AuditLogs.AnyAsync(x => x.TenantId == tenantId && x.ActorId == ownerId && x.Action == "license.activated"));
            Assert.True(await verify.AuditLogs.AnyAsync(x => x.TenantId == tenantId && x.ActorId == ownerId && x.Action == "license.checked_in"));
            Assert.False(await verify.AuditLogs.AnyAsync(x => x.TenantId == tenantId && x.ActorId == adminId && x.Action.StartsWith("license.")));
            var stored = await verify.InstallationLicenses.SingleAsync();
            Assert.DoesNotContain(secretKey, string.Join("\n", stored.LicenseKeyEncrypted, stored.LicenseKeyHash, stored.MaskedKey, stored.LicenseFile), StringComparison.Ordinal);
        }
        finally
        {
            await using var cleanup = CreateContext(connection);
            await cleanup.InstallationLicenseEvents.ExecuteDeleteAsync();
            await cleanup.InstallationLicenses.ExecuteDeleteAsync();
            await cleanup.AuditLogs.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
            await cleanup.Sessions.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
            await cleanup.Memberships.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
            await cleanup.RolePermissions.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
            await cleanup.Permissions.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
            await cleanup.Roles.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
            await cleanup.Users.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
            await cleanup.Tenants.Where(x => x.Id == tenantId).ExecuteDeleteAsync();
        }
    }

    private static AppDbContext CreateContext(string connection) =>
        new(new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(connection).Options);

    private static string CreateToken() => Convert.ToHexString(RandomNumberGenerator.GetBytes(32)).ToLowerInvariant();

    private static Session NewSession(Guid tenantId, Guid userId, string raw)
    {
        var manager = new SessionManager();
        return new Session
        {
            TenantId = tenantId, UserId = userId, AccessTokenHash = manager.HashToken(raw),
            ExpiresAt = DateTimeOffset.UtcNow.AddHours(1), LastSeenAt = DateTimeOffset.UtcNow
        };
    }

    private static string SignedFile(RSA signer, HardwareInfo hardware, string key)
    {
        XNamespace ns = "urn:licensing:v1";
        var xml = new XElement(ns + "LicenseActivation",
            new XElement(ns + "LicenseKey", key), new XElement(ns + "ActivationId", Guid.NewGuid()),
            new XElement(ns + "InstallGuid", Guid.NewGuid()), new XElement(ns + "Status", "approved"),
            new XElement(ns + "ProductId", Guid.NewGuid()), new XElement(ns + "VersionId", Guid.NewGuid()),
            new XElement(ns + "VersionName", "Professional"), new XElement(ns + "MaxUsers", 8),
            new XElement(ns + "Hardware", new XElement(ns + "CpuId", hardware.CpuId),
                new XElement(ns + "MotherboardSerial", hardware.MotherboardSerial), new XElement(ns + "TpmId", hardware.TpmId),
                new XElement(ns + "MacAddressPrimary", hardware.MacAddressPrimary)),
            new XElement(ns + "Policy", new XElement(ns + "CheckIntervalHours", 24), new XElement(ns + "GraceDays", 7), new XElement(ns + "SubscriptionGraceDays", 3)),
            new XElement(ns + "SubscriptionExpiryUtc", DateTime.UtcNow.AddDays(30).ToString("O")),
            new XElement(ns + "IssuedAtUtc", DateTime.UtcNow.ToString("O")));
        var signature = signer.SignData(Encoding.UTF8.GetBytes(xml.ToString(SaveOptions.DisableFormatting)), HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
        xml.Add(new XElement(ns + "Signature", Convert.ToBase64String(signature)));
        return Convert.ToBase64String(Encoding.UTF8.GetBytes(xml.ToString(SaveOptions.DisableFormatting)));
    }

    private sealed class TestPublicKeyProvider(string pem) : ILicensePublicKeyProvider { public string PublicKeyPem => pem; }

    private sealed class FixedApiClient(string file) : ILicensingApiClient
    {
        public Task<(int HttpStatus, ApiResult Result)> ActivateAsync(ActivateRequest request, CancellationToken ct) => Task.FromResult((200,
            new ApiResult { Success = true, Code = ResultCode.Activated, Data = new ActivationResultData { ActivationId = Guid.NewGuid(), LicenseFileBase64 = file, Status = "approved" } }));
        public Task<(int HttpStatus, ApiResult Result)> CheckinAsync(CheckinRequest request, CancellationToken ct) => Task.FromResult((200,
            new ApiResult { Success = true, Code = ResultCode.Renewed, Data = new ActivationResultData { ActivationId = request.ActivationId, LicenseFileBase64 = file, Status = "approved" } }));
    }
}
