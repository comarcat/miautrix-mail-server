using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Xml.Linq;
using Miautrix.Licensing.Client;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Application.Licensing;
using Miautrix.Mail.Licensing;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Web.Infrastructure;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.AspNetCore.Http;
using Xunit;
using DomainEntity = Miautrix.Mail.Domain.Domain;
using Miautrix.Mail.Worker;
using Miautrix.Mail.Storage;
using Miautrix.Mail.Protocols.Smtp;
using Miautrix.Mail.Application.Transport;
using Miautrix.Mail.AntiMalware;
using Miautrix.Mail.AntiSpam;
using Miautrix.Mail.Application.Mail;
using Miautrix.Mail.Application.Mail.Mime;
using Miautrix.Mail.Protocols.Sieve;
using Miautrix.Mail.Queue;
using Miautrix.Mail.Infrastructure.Mail;
using Miautrix.Mail.MailFlow;
using System.Net;
using System.Net.Sockets;
using System.Net.Security;
using System.Security.Cryptography.X509Certificates;

namespace Miautrix.Mail.IntegrationTests.Licensing;

[Trait("Category", "Licensing")]
public sealed class LicenseServiceIntegrationTests(IsolatedPostgresFixture postgres) : IClassFixture<IsolatedPostgresFixture>
{
    [Fact]
    public async Task Activation_UsesVerifiedMaxUsersAndCapsCheckinInterval_AndStartupChecksIn()
    {
        await using var h = await Harness.CreateAsync(postgres);
        h.Api.Activation = h.Activated(h.SignedFile(maxUsers: 2, intervalHours: 90_000));

        var status = await h.Service.ActivateAsync(h.SecretKey);
        Assert.Equal("Professional", status.Edition);
        Assert.Equal("Active", status.Status);
        Assert.EndsWith("2345", status.MaskedKey);
        Assert.Equal(2, status.MaxUsers);
        Assert.Null(h.Api.ActivateRequests.Single().VersionId);
        Assert.NotEqual(Guid.Empty, h.Api.ActivateRequests.Single().InstallGuid);
        Assert.True(status.NextCheckinAt <= DateTimeOffset.UtcNow.AddDays(30).AddMinutes(1));
        var stored = await h.Db.InstallationLicenses.SingleAsync();
        Assert.DoesNotContain(h.SecretKey, string.Join("\n", stored.LicenseKeyEncrypted, stored.LicenseKeyHash, stored.MaskedKey, stored.LicenseFile), StringComparison.Ordinal);
        Assert.DoesNotContain(h.SecretKey, JsonSerializer.Serialize(status), StringComparison.Ordinal);
        var auditData = await h.SeedMailDataAsync();
        var auditUserId = await h.Db.Users.Where(u => u.TenantId == auditData.TenantId).Select(u => u.Id).SingleAsync();
        await h.Service.RecordAdminActionAsync(auditData.TenantId, auditUserId, "activated");
        var audit = await h.Db.AuditLogs.SingleAsync(a => a.TenantId == auditData.TenantId);
        Assert.Equal("license.activated", audit.Action);
        Assert.DoesNotContain(h.SecretKey, audit.DetailsJson, StringComparison.Ordinal);

        var quota = new LicenseQuotaEnforcer(h.Db, new LicensingOptions("https://licensing-api.miautrix.tech", 5));
        Assert.Equal(2, await quota.GetMailboxAllowanceAsync(Guid.NewGuid()));

        h.Api.Checkin = h.Renewed(h.SignedFile(maxUsers: 2, intervalHours: 48_000));
        await h.Service.CheckinAtStartupAsync();
        Assert.Single(h.Api.CheckinRequests);
        Assert.Equal("Active", (await h.Service.GetStatusAsync()).Status);
    }

    [Fact]
    public async Task UnreachableAndServerError_KeepVerifiedLicense_LogWarnings_AndDoNotBlockMailDelivery()
    {
        await using var h = await Harness.CreateAsync(postgres);
        h.Api.Activation = h.Activated(h.SignedFile(maxUsers: 10));
        var activated = await h.Service.ActivateAsync(h.SecretKey);
        var storedFile = (await h.Db.InstallationLicenses.SingleAsync()).LicenseFile;

        h.Api.CheckinException = new HttpRequestException("transport unavailable");
        var unreachable = await h.Service.CheckinAsync();
        Assert.Equal("Active", unreachable.Status);
        Assert.Equal("Unreachable", unreachable.LastResultCode);
        Assert.Contains(unreachable.Events, e => e.Kind == "warning" && e.ResultCode == "Unreachable");
        Assert.Equal(storedFile, (await h.Db.InstallationLicenses.SingleAsync()).LicenseFile);

        h.Api.CheckinException = null;
        h.Api.Checkin = h.Result(ResultCode.ServerError, success: false);
        var serverError = await h.Service.CheckinAsync();
        Assert.Equal("Active", serverError.Status);
        Assert.Equal("ServerError", serverError.LastResultCode);
        Assert.Contains(serverError.Events, e => e.Kind == "warning" && e.ResultCode == "ServerError");

        var ids = await h.SeedMailDataAsync();
        var mail = new Message
        {
            Id = Guid.NewGuid(), TenantId = ids.TenantId, MailboxId = ids.MailboxId, FolderId = ids.FolderId,
            Sender = "sender@example.net", Recipient = "user@example.test", Subject = "Delivered during grace"
        };
        await new LicenseQuotaEnforcer(h.Db).DeliverMessageAsync(mail);
        Assert.Contains("Delivered during grace", await h.Db.Messages.Where(m => m.Id == mail.Id).Select(m => m.Subject).SingleAsync());
        Assert.DoesNotContain(h.LogMessages, line => line.Contains(h.SecretKey, StringComparison.Ordinal));
        Assert.DoesNotContain(string.Join("\n", serverError.Events.Select(e => e.Message)), h.SecretKey, StringComparison.Ordinal);
        Assert.Equal(activated.MaskedKey, serverError.MaskedKey);
    }

    [Theory]
    [InlineData(ResultCode.Locked)]
    [InlineData(ResultCode.LicenseRevoked)]
    public async Task RevokedLicense_SuspendsWithoutChangingUserOrMailData(ResultCode code)
    {
        await using var h = await Harness.CreateAsync(postgres);
        h.Api.Activation = h.Activated(h.SignedFile(maxUsers: 10));
        await h.Service.ActivateAsync(h.SecretKey);
        var ids = await h.SeedMailDataAsync();
        var before = await h.SnapshotAsync(ids.TenantId);

        h.Api.Checkin = h.Result(code, success: false, reason: "license revoked by owner");
        await h.Service.CheckinAsync();
        var status = await h.Service.CheckinAsync();

        Assert.Equal("Suspended", status.Status);
        Assert.True(await h.Service.IsSuspendedAsync());
        Assert.Equal(before, await h.SnapshotAsync(ids.TenantId));

        h.Api.Activation = h.Activated(h.SignedFile(maxUsers: 10));
        Assert.Equal("Active", (await h.Service.ActivateAsync(h.SecretKey)).Status);
        Assert.False(await h.Service.IsSuspendedAsync());

        h.Api.Checkin = h.Renewed(h.SignedFile(maxUsers: 10));
        await h.Service.CheckinAsync();
        Assert.False(await h.Service.IsSuspendedAsync());
    }

    [Fact]
    public async Task ExpiredPastSignedGrace_SuspendsAndPendingReviewKeepsPreviousState()
    {
        await using var h = await Harness.CreateAsync(postgres);
        h.Api.Activation = h.Activated(h.SignedFile(expiry: DateTime.UtcNow.AddDays(-5), graceDays: 3));
        await h.Service.ActivateAsync(h.SecretKey);
        Assert.True(await h.Service.IsSuspendedAsync());

        await h.Service.DeactivateAsync();
        h.Api.Activation = h.Activated(h.SignedFile());
        await h.Service.ActivateAsync(h.SecretKey);
        h.Api.Checkin = h.Result(ResultCode.PendingReview, success: false);
        var pending = await h.Service.CheckinAsync();
        Assert.Equal("Active", pending.Status);
        Assert.True(pending.PendingReview);
    }

    [Fact]
    public async Task TamperedSignatureAndHardwareMismatch_AreRejectedAndNeverTrusted()
    {
        await using var h = await Harness.CreateAsync(postgres);
        var invalidFile = h.SignedFile();
        var decoded = Encoding.UTF8.GetString(Convert.FromBase64String(invalidFile));
        decoded = decoded.Replace("<Status>approved</Status>", "<Status>revoked</Status>", StringComparison.Ordinal);
        h.Api.Activation = h.Activated(Convert.ToBase64String(Encoding.UTF8.GetBytes(decoded)));
        var tampered = await h.Service.ActivateAsync(h.SecretKey);
        Assert.Equal("Community", tampered.Status);
        Assert.Equal("InvalidLicenseFile", tampered.LastResultCode);

        h.Api.Activation = h.Activated(h.SignedFile(hardware: new HardwareInfo
        {
            CpuId = "wrong-cpu", MotherboardSerial = Harness.Hardware.MotherboardSerial,
            TpmId = Harness.Hardware.TpmId, MacAddressPrimary = Harness.Hardware.MacAddressPrimary
        }));
        var mismatch = await h.Service.ActivateAsync(h.SecretKey);
        Assert.Equal("Community", mismatch.Status);
        Assert.Equal("InvalidLicenseFile", mismatch.LastResultCode);
        var stored = await h.Db.InstallationLicenses.SingleAsync();
        Assert.Null(stored.ActivationId);
        Assert.Null(stored.LicenseFile);
        Assert.DoesNotContain(h.SecretKey, string.Join("\n", mismatch.Events.Select(e => e.Message)), StringComparison.Ordinal);
    }

    [Fact]
    public async Task CheckinWithInvalidStoredFile_SuspendsAndRecordsSafeReactivationEvent()
    {
        await using var h = await Harness.CreateAsync(postgres);
        h.Api.Activation = h.Activated(h.SignedFile());
        await h.Service.ActivateAsync(h.SecretKey);
        await h.ReplaceStoredFileAsync("invalid signed license contents");

        var status = await h.Service.CheckinAsync();
        var stored = await h.Db.InstallationLicenses.SingleAsync();

        Assert.Equal("Suspended", status.Status);
        Assert.Equal("InvalidLicenseFile", status.LastResultCode);
        Assert.Equal(1, status.Events.Count(e => e.ResultCode == "InvalidLicenseFile"));
        Assert.Contains(status.Events, e => e.ResultCode == "InvalidLicenseFile" && e.Message.Contains("re-activate", StringComparison.OrdinalIgnoreCase));
        Assert.DoesNotContain(h.SecretKey, string.Join("\n", status.Events.Select(e => e.Message)), StringComparison.Ordinal);
        Assert.Equal("Suspended", stored.Status);
    }

    [Fact]
    public async Task TestKeyProviderAcceptsRuntimeFixture_ProductionProviderUsesEmbeddedKeyAndRejectsIt()
    {
        await using var h = await Harness.CreateAsync(postgres);
        var signed = h.SignedFile();
        using var expected = RSA.Create();
        expected.ImportFromPem(h.PublicKeyPem);
        var parsed = LicenseFile.VerifyAndParse(signed, expected);
        Assert.True(parsed.SignatureVerified);
        Assert.True(parsed.MatchesHardware(Harness.Hardware));
        Assert.Equal(Keys.LicensingPublicKeyPem, new EmbeddedLicensePublicKeyProvider().PublicKeyPem);

        var productionHarness = await Harness.CreateAsync(postgres, new EmbeddedLicensePublicKeyProvider());
        await using (productionHarness)
        {
            productionHarness.Api.Activation = productionHarness.Activated(signed);
            var status = await productionHarness.Service.ActivateAsync(productionHarness.SecretKey);
            Assert.Equal("Community", status.Status);
            Assert.Equal("InvalidLicenseFile", status.LastResultCode);
        }
    }

    [Fact]
    public async Task SuspensionGate_Returns503ForWebmailAndApi_AndAllowsHealthLoginLicensingAndAdminShell()
    {
        await using var h = await Harness.CreateAsync(postgres);
        h.Db.InstallationLicenses.Add(new InstallationLicense
        {
            Id = Guid.NewGuid(), SingletonKey = 1, InstallGuid = Guid.NewGuid(), Edition = "Professional",
            Status = "Suspended", CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow
        });
        await h.Db.SaveChangesAsync();
        foreach (var path in new[] { "/", "/webmail/", "/api/v1/mailboxes", "/api/v1/messages" })
        {
            var context = new DefaultHttpContext();
            context.Request.Path = path;
            context.Response.Body = new MemoryStream();
            var nextCalled = false;
            var middleware = new LicenseSuspensionGateMiddleware(_ => { nextCalled = true; return Task.CompletedTask; });
            await middleware.InvokeAsync(context, h.Service);
            Assert.False(nextCalled);
            Assert.Equal(StatusCodes.Status503ServiceUnavailable, context.Response.StatusCode);
            context.Response.Body.Position = 0;
            Assert.Equal("Service suspended — contact your administrator", await new StreamReader(context.Response.Body).ReadToEndAsync());
        }

        foreach (var path in new[] { "/health", "/healthz", "/api/v1/auth/login", "/api/v1/auth/session", "/api/v1/admin/licensing", "/api/v1/admin/licensing/checkin", "/admin", "/admin/index.html", "/assets/app.js" })
        {
            var context = new DefaultHttpContext();
            context.Request.Path = path;
            var nextCalled = false;
            var middleware = new LicenseSuspensionGateMiddleware(_ => { nextCalled = true; return Task.CompletedTask; });
            await middleware.InvokeAsync(context, h.Service);
            Assert.True(nextCalled, path);
            Assert.Equal(StatusCodes.Status200OK, context.Response.StatusCode);
        }
    }

    [Fact]
    public async Task SuspendedWorker_DoesNotProcessQueue_StopsSmtpAndImapListeners_ThenResumesAfterCheckin()
    {
        await using var h = await Harness.CreateAsync(postgres);
        var tenantId = Guid.NewGuid();
        var domainId = Guid.NewGuid();
        var mailboxId = Guid.NewGuid();
        var folderId = Guid.NewGuid();
        var address = $"user@{tenantId:N}.test";
        h.Db.Tenants.Add(new Tenant { Id = tenantId, Slug = $"worker-license-{tenantId:N}" });
        h.Db.Domains.Add(new DomainEntity { Id = domainId, TenantId = tenantId, Name = $"{tenantId:N}.test" });
        h.Db.Mailboxes.Add(new Mailbox { Id = mailboxId, TenantId = tenantId, DomainId = domainId, Address = address });
        h.Db.Folders.Add(new Folder { Id = folderId, TenantId = tenantId, MailboxId = mailboxId, Name = "INBOX", Role = "inbox" });
        h.Db.InstallationLicenses.Add(new InstallationLicense
        {
            Id = Guid.NewGuid(), SingletonKey = 1, InstallGuid = Guid.NewGuid(), Edition = "Professional",
            Status = "Suspended", CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow
        });
        var queued = new SmtpQueueItem
        {
            TenantId = tenantId, Direction = QueueDirection.Inbound, Sender = "sender@example.net",
            Recipient = address, RawMessage = $"From: sender@example.net\r\nTo: {address}\r\nSubject: Resume queue\r\n\r\nBody", Status = "Pending"
        };
        h.Db.SmtpQueue.Add(queued);
        await h.Db.SaveChangesAsync();

        var services = new ServiceCollection();
        services.AddLogging();
        services.AddScoped<ISmtpSubmissionHandler, TestSubmissionHandler>();
        services.AddScoped<ISmtpInboundHandler, TestInboundHandler>();
        services.AddScoped<IRecipientResolver, RecipientResolver>();
        services.AddScoped<AppDbContext>(_ => h.CreateNewContext());
        services.AddScoped<ILicenseService>(sp => h.CreateService(sp.GetRequiredService<AppDbContext>()));
        services.AddSingleton<ILicenseSuspensionProbe, LicenseSuspensionProbe>();
        services.AddSingleton<IMailStorage>(new FileSystemMailStorage(Path.Combine(Path.GetTempPath(), $"a6-license-queue-{Guid.NewGuid():N}")));
        services.AddSingleton<IMimeMessageParser, MimeKitMimeMessageParser>();
        services.AddScoped<IMessageUidAllocator, MessageUidAllocator>();
        services.AddSingleton<IAntiMalwareScanner, ClamAvScanner>();
        services.AddSingleton(new AntiMalwareOptions("/run/clamav/this-socket-does-not-exist.ctl", Required: false, ScanTimeoutSeconds: 1));
        services.AddScoped<ISpamProvider, RuleBasedSpamProvider>();
        services.AddScoped<IQuarantineService, QuarantineService>();
        services.AddScoped<ISmtpQueueManager, SmtpQueueManager>();
        services.AddScoped<IRetryPolicy, ExponentialBackoffWithJitterRetryPolicy>();
        services.AddScoped<SieveCompiler>();
        services.AddScoped<SieveInterpreter>();
        services.AddSingleton(new SieveSenderAuthenticationGate("mail.miautrix.tech"));
        services.AddScoped<ISieveDeliveryService, SieveDeliveryService>();
        services.AddScoped<MailFlowEngine>();
        services.AddScoped<IMailFlowEngine>(sp => sp.GetRequiredService<MailFlowEngine>());
        await using var provider = services.BuildServiceProvider();
        var probe = provider.GetRequiredService<ILicenseSuspensionProbe>();
        var dispatcher = new InboundQueueDispatcher(provider.GetRequiredService<IServiceScopeFactory>(),
            NullLogger<InboundQueueDispatcher>.Instance, licenseSuspensionProbe: probe);
        await dispatcher.ProcessPendingMessagesAsync(CancellationToken.None);
        var untouched = await h.Db.SmtpQueue.AsNoTracking().SingleAsync(x => x.Id == queued.Id);
        Assert.Equal("Pending", untouched.Status);
        Assert.Equal(0, untouched.Attempts);

        using var rsa = RSA.Create(2048);
        var certificate = new CertificateRequest("CN=localhost", rsa, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1)
            .CreateSelfSigned(DateTimeOffset.UtcNow.AddMinutes(-1), DateTimeOffset.UtcNow.AddHours(1));
        using var cert = X509CertificateLoader.LoadPkcs12(certificate.Export(X509ContentType.Pfx), null);
        var tempDirectory = Path.Combine(Path.GetTempPath(), $"a6-license-imap-{Guid.NewGuid():N}");
        Directory.CreateDirectory(tempDirectory);
        var storage = new FileSystemMailStorage(tempDirectory);
        await using var smtpDb = h.CreateNewContext();
        await using var imapDb = h.CreateNewContext();
        var smtpLicense = h.CreateService(smtpDb);
        var imapLicense = h.CreateService(imapDb);
        var smtpPort = GetAvailablePort();
        var smtp = new SmtpListenerService(provider.GetRequiredService<IServiceScopeFactory>(),
            NullLogger<SmtpListenerService>.Instance, smtpPort, SmtpListenerMode.Inbound, null, "localhost",
            licenseSuspensionProbe: probe);
        var imap = new ImapListenerService(provider.GetRequiredService<IServiceScopeFactory>(), storage,
            NullLogger<ImapListenerService>.Instance, new TlsCertificateProvider(cert), port: 0, licenseSuspensionProbe: probe);
        await dispatcher.StartAsync(CancellationToken.None);
        await smtp.StartAsync(CancellationToken.None);
        await imap.StartAsync(CancellationToken.None);
        try
        {
            await Task.Delay(500);
            Assert.False(await CanConnectAsync(smtpPort));
            Assert.Equal(0, imap.BoundPort);

            h.Api.Activation = h.Activated(h.SignedFile());
            Assert.Equal("Active", (await h.Service.ActivateAsync(h.SecretKey)).Status);
            await WaitUntilAsync(async () => await h.Db.SmtpQueue.AsNoTracking().AnyAsync(x => x.Id == queued.Id && x.Status == "Delivered"), TimeSpan.FromSeconds(12));
            var delivered = await h.Db.SmtpQueue.AsNoTracking().SingleAsync(x => x.Id == queued.Id);
            Assert.Equal("Delivered", delivered.Status);
            Assert.True(await h.Db.Messages.AnyAsync(m => m.TenantId == tenantId && m.Subject == "Resume queue"));
            Assert.False(await smtpLicense.IsSuspendedAsync());
            Assert.False(await imapLicense.IsSuspendedAsync());
            await WaitUntilAsync(() => Task.FromResult(smtp.BoundPort > 0 && imap.BoundPort > 0), TimeSpan.FromSeconds(12));
            Assert.True(await CanConnectAsync(smtpPort));

            h.Api.Checkin = h.Result(ResultCode.LicenseRevoked, success: false, reason: "license revoked by owner");
            await h.Service.CheckinAsync();
            var queuedDuringSuspension = new SmtpQueueItem
            {
                TenantId = tenantId, Direction = QueueDirection.Inbound, Sender = "sender@example.net",
                Recipient = address, RawMessage = $"From: sender@example.net\r\nTo: {address}\r\nSubject: Resume after check-in\r\n\r\nBody", Status = "Pending"
            };
            h.Db.SmtpQueue.Add(queuedDuringSuspension);
            await h.Db.SaveChangesAsync();
            await dispatcher.ProcessPendingMessagesAsync(CancellationToken.None);
            Assert.Equal("Pending", (await h.Db.SmtpQueue.AsNoTracking().SingleAsync(x => x.Id == queuedDuringSuspension.Id)).Status);
            await WaitUntilAsync(() => Task.FromResult(smtp.BoundPort == 0 && imap.BoundPort == 0), TimeSpan.FromSeconds(12));
            Assert.False(await CanConnectAsync(smtpPort));

            h.Api.Checkin = h.Renewed(h.SignedFile());
            Assert.Equal("Active", (await h.Service.CheckinAsync()).Status);
            await WaitUntilAsync(async () => await h.Db.SmtpQueue.AsNoTracking().AnyAsync(x => x.Id == queuedDuringSuspension.Id && x.Status == "Delivered"), TimeSpan.FromSeconds(12));
            Assert.Equal("Delivered", (await h.Db.SmtpQueue.AsNoTracking().SingleAsync(x => x.Id == queuedDuringSuspension.Id)).Status);
            await WaitUntilAsync(() => Task.FromResult(smtp.BoundPort > 0 && imap.BoundPort > 0), TimeSpan.FromSeconds(12));
            Assert.True(await CanConnectAsync(smtpPort));
        }
        finally
        {
            await dispatcher.StopAsync(CancellationToken.None);
            await smtp.StopAsync(CancellationToken.None);
            await imap.StopAsync(CancellationToken.None);
            if (Directory.Exists(tempDirectory)) Directory.Delete(tempDirectory, recursive: true);
        }
    }

    private static int GetAvailablePort()
    {
        var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        listener.Stop();
        return port;
    }

    private static async Task<bool> CanConnectAsync(int port)
    {
        try
        {
            using var client = new TcpClient();
            using var timeout = new CancellationTokenSource(TimeSpan.FromMilliseconds(300));
            await client.ConnectAsync(IPAddress.Loopback, port, timeout.Token);
            return true;
        }
        catch (Exception ex) when (ex is SocketException or OperationCanceledException or IOException) { return false; }
    }

    private static async Task WaitUntilAsync(Func<Task<bool>> predicate, TimeSpan timeout)
    {
        var stopAt = DateTimeOffset.UtcNow + timeout;
        while (DateTimeOffset.UtcNow < stopAt)
        {
            if (await predicate()) return;
            await Task.Delay(100);
        }
        Assert.True(await predicate(), "Expected listener state was not reached before timeout.");
    }

    private sealed class TestSubmissionHandler : ISmtpSubmissionHandler
    {
        public SmtpResponse HandleAuth(string username, string password, bool isTlsEncrypted, out Guid? tenantId, out Guid? userId)
        { tenantId = null; userId = null; return SmtpResponse.SyntaxError; }
        public Task<bool> IsEnvelopeSenderAllowedAsync(Guid tenantId, Guid userId, string sender, CancellationToken ct = default) => Task.FromResult(false);
        public Task<(SmtpResponse Response, SmtpQueueItem? QueueItem)> HandleSubmissionAsync(bool isAuthenticated, bool isTlsEncrypted, Guid? tenantId, Guid? userId, string sender, string recipient, string rawMessage, string? subject = null, CancellationToken cancellationToken = default) => Task.FromResult<(SmtpResponse, SmtpQueueItem?)>((SmtpResponse.SyntaxError, null));
    }

    private sealed class TestInboundHandler : ISmtpInboundHandler
    {
        public SmtpResponse HandleRcptTo(string recipientAddress, out Guid tenantId) { tenantId = Guid.Empty; return SmtpResponse.SyntaxError; }
        public Task<(SmtpResponse Response, Guid TenantId)> HandleRcptToAsync(string recipientAddress, CancellationToken cancellationToken = default)
            => Task.FromResult((SmtpResponse.SyntaxError, Guid.Empty));
        public Task<(SmtpResponse Response, SmtpQueueItem? QueueItem)> HandleDataAsync(Guid tenantId, string sender, string recipient, string rawMessage, string? subject = null, CancellationToken cancellationToken = default, InboundMailPath path = InboundMailPath.Smtp25, IPAddress? clientIp = null, string? helo = null, string? cloudflareAuthenticationResults = null, InboundAuthenticationResult? precomputedAuthentication = null) => Task.FromResult<(SmtpResponse, SmtpQueueItem?)>((SmtpResponse.SyntaxError, null));
    }

    private sealed class Harness : IAsyncDisposable
    {
        public string SecretKey => "LIC-TEST-SECRET-2345";
        public static readonly HardwareInfo Hardware = new()
        {
            CpuId = "test-cpu", MotherboardSerial = "test-board", TpmId = "test-tpm", MacAddressPrimary = "00-11-22-33-44-55"
        };
        private static readonly XNamespace Ns = "urn:licensing:v1";
        private readonly RSA _signer = RSA.Create(2048);
        private readonly CapturingLogger _logger = new();
        private readonly IDataProtectionProvider _protection = new EphemeralDataProtectionProvider();
        private readonly string _connection;

        private Harness(AppDbContext db, string connection, ILicensePublicKeyProvider? publicKeyProvider = null)
        {
            Db = db;
            _connection = connection;
            PublicKeyPem = _signer.ExportSubjectPublicKeyInfoPem();
            Api = new FakeLicensingApiClient();
            Service = new LicenseService(Db, Api, new FixedHardwareProvider(), _protection,
                new LicensingOptions("https://licensing-api.miautrix.tech", 5), _logger, publicKeyProvider ?? new FixedPublicKeyProvider(PublicKeyPem));
        }

        public AppDbContext Db { get; }
        public FakeLicensingApiClient Api { get; }
        public LicenseService Service { get; }
        public string PublicKeyPem { get; }
        public IReadOnlyList<string> LogMessages => _logger.Messages;
        public List<string> Logs => (List<string>)_logger.Messages;
        public string[] SecretLog => _logger.Messages.ToArray();
        public async Task ReplaceStoredFileAsync(string contents)
        {
            var license = await Db.InstallationLicenses.SingleAsync();
            license.LicenseFile = _protection.CreateProtector("Miautrix.Mail.Licensing.v1").Protect(contents);
            await Db.SaveChangesAsync();
        }
        public LicenseService CreateService(AppDbContext db) => new(db, Api, new FixedHardwareProvider(), _protection,
            new LicensingOptions("https://licensing-api.miautrix.tech", 5), NullLogger<LicenseService>.Instance,
            new FixedPublicKeyProvider(PublicKeyPem));
        public AppDbContext CreateNewContext() => IsolatedPostgresFixture.CreateContext(_connection);

        public static async Task<Harness> CreateAsync(IsolatedPostgresFixture fixture, ILicensePublicKeyProvider? provider = null)
        {
            var connection = await fixture.CreateDatabaseAsync();
            return new Harness(IsolatedPostgresFixture.CreateContext(connection), connection, provider);
        }

        public ApiResult Activated(string file) => Result(ResultCode.Activated, true,
            data: new ActivationResultData { ActivationId = Guid.NewGuid(), LicenseFileBase64 = file, Status = "approved" });
        public ApiResult Renewed(string file) => Result(ResultCode.Renewed, true,
            data: new ActivationResultData { ActivationId = Guid.NewGuid(), LicenseFileBase64 = file, Status = "approved" });
        public ApiResult Result(ResultCode code, bool success, string? reason = null, ActivationResultData? data = null) =>
            new() { Code = code, Success = success, Message = "failure detail that must not leak", Data = data ?? new ActivationResultData { Reason = reason } };

        public string SignedFile(int? maxUsers = 25, int intervalHours = 24, int graceDays = 7,
            DateTime? expiry = null, HardwareInfo? hardware = null)
        {
            var xml = new XElement(Ns + "LicenseActivation",
                new XElement(Ns + "LicenseKey", SecretKey),
                new XElement(Ns + "ActivationId", Guid.NewGuid()),
                new XElement(Ns + "InstallGuid", Guid.NewGuid()),
                new XElement(Ns + "Status", "approved"),
                new XElement(Ns + "ProductId", Guid.NewGuid()),
                new XElement(Ns + "VersionId", Guid.NewGuid()),
                new XElement(Ns + "VersionName", "Professional"));
            if (maxUsers is { } cap) xml.Add(new XElement(Ns + "MaxUsers", cap));
            xml.Add(new XElement(Ns + "Hardware",
                new XElement(Ns + "CpuId", (hardware ?? Hardware).CpuId),
                new XElement(Ns + "MotherboardSerial", (hardware ?? Hardware).MotherboardSerial),
                new XElement(Ns + "TpmId", (hardware ?? Hardware).TpmId),
                new XElement(Ns + "MacAddressPrimary", (hardware ?? Hardware).MacAddressPrimary)));
            xml.Add(new XElement(Ns + "Policy",
                new XElement(Ns + "CheckIntervalHours", intervalHours),
                new XElement(Ns + "GraceDays", graceDays),
                new XElement(Ns + "SubscriptionGraceDays", graceDays)));
            xml.Add(new XElement(Ns + "SubscriptionExpiryUtc", (expiry ?? DateTime.UtcNow.AddDays(45)).ToUniversalTime().ToString("O")));
            xml.Add(new XElement(Ns + "IssuedAtUtc", DateTime.UtcNow.ToString("O")));
            var bytes = Encoding.UTF8.GetBytes(xml.ToString(SaveOptions.DisableFormatting));
            xml.Add(new XElement(Ns + "Signature", Convert.ToBase64String(_signer.SignData(bytes, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1))));
            return Convert.ToBase64String(Encoding.UTF8.GetBytes(xml.ToString(SaveOptions.DisableFormatting)));
        }

        public async Task<(Guid TenantId, Guid MailboxId, Guid FolderId)> SeedMailDataAsync()
        {
            var tenantId = Guid.NewGuid();
            var domainId = Guid.NewGuid();
            var userId = Guid.NewGuid();
            var mailboxId = Guid.NewGuid();
            var folderId = Guid.NewGuid();
            Db.Tenants.Add(new Tenant { Id = tenantId, Slug = $"lic-{tenantId:N}" });
            Db.Domains.Add(new DomainEntity { Id = domainId, TenantId = tenantId, Name = $"{tenantId:N}.test" });
            Db.Users.Add(new User { Id = userId, TenantId = tenantId, Email = $"{userId:N}@test.invalid", Name = "License test" });
            Db.Mailboxes.Add(new Mailbox { Id = mailboxId, TenantId = tenantId, DomainId = domainId, Address = $"{userId:N}@test.invalid" });
            Db.Folders.Add(new Folder { Id = folderId, TenantId = tenantId, MailboxId = mailboxId, Name = "INBOX", UidNext = 2 });
            Db.Messages.Add(new Message { TenantId = tenantId, MailboxId = mailboxId, FolderId = folderId, Sender = "seed@example.net", Recipient = $"{userId:N}@test.invalid", Subject = "Snapshot record", Uid = 1 });
            await Db.SaveChangesAsync();
            return (tenantId, mailboxId, folderId);
        }

        public async Task<DataSnapshot> SnapshotAsync(Guid tenantId)
        {
            var users = await Db.Users.AsNoTracking().Where(x => x.TenantId == tenantId).OrderBy(x => x.Id).Select(x => $"{x.Id}|{x.Email}|{x.Name}|{x.IsActive}").ToListAsync();
            var mailboxes = await Db.Mailboxes.AsNoTracking().Where(x => x.TenantId == tenantId).OrderBy(x => x.Id).Select(x => $"{x.Id}|{x.Address}|{x.Kind}|{x.IsActive}|{x.QuotaBytes}").ToListAsync();
            var folders = await Db.Folders.AsNoTracking().Where(x => x.TenantId == tenantId).OrderBy(x => x.Id).Select(x => $"{x.Id}|{x.MailboxId}|{x.Name}|{x.UidNext}|{x.UidValidity}").ToListAsync();
            var messages = await Db.Messages.AsNoTracking().Where(x => x.TenantId == tenantId).OrderBy(x => x.Id).Select(x => $"{x.Id}|{x.MailboxId}|{x.FolderId}|{x.Sender}|{x.Recipient}|{x.Subject}|{x.Uid}|{x.ContentHash}|{x.StoragePath}").ToListAsync();
            static string Hash(IEnumerable<string> lines) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(string.Join("\n", lines))));
            return new DataSnapshot(users.Count, mailboxes.Count, folders.Count, messages.Count, Hash(users), Hash(mailboxes), Hash(folders), Hash(messages));
        }

        public async ValueTask DisposeAsync()
        {
            await Db.DisposeAsync();
            _signer.Dispose();
        }

        private sealed class FixedHardwareProvider : IHardwareFingerprintProvider { public HardwareInfo Read() => Hardware; }
        private sealed class FixedPublicKeyProvider(string key) : ILicensePublicKeyProvider { public string PublicKeyPem => key; }
    }

    private sealed class FakeLicensingApiClient : ILicensingApiClient
    {
        public ApiResult? Activation { get; set; }
        public ApiResult? Checkin { get; set; }
        public Exception? CheckinException { get; set; }
        public List<ActivateRequest> ActivateRequests { get; } = [];
        public List<CheckinRequest> CheckinRequests { get; } = [];
        public Task<(int HttpStatus, ApiResult Result)> ActivateAsync(ActivateRequest request, CancellationToken ct)
        {
            ActivateRequests.Add(request);
            return Task.FromResult((200, Activation ?? throw new InvalidOperationException("No fake activation response configured.")));
        }
        public Task<(int HttpStatus, ApiResult Result)> CheckinAsync(CheckinRequest request, CancellationToken ct)
        {
            CheckinRequests.Add(request);
            if (CheckinException is { } exception) throw exception;
            return Task.FromResult((200, Checkin ?? throw new InvalidOperationException("No fake check-in response configured.")));
        }
    }

    private sealed class CapturingLogger : ILogger<LicenseService>
    {
        public List<string> Messages { get; } = [];
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;
        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) => Messages.Add(formatter(state, exception));
    }

    private sealed record DataSnapshot(int UserCount, int MailboxCount, int FolderCount, int MessageCount,
        string UsersHash, string MailboxesHash, string FoldersHash, string MessagesHash);
}
