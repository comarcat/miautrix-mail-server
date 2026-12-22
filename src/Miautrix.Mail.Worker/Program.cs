using System.Security.Cryptography.X509Certificates;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Miautrix.Mail.AntiMalware;
using Miautrix.Mail.AntiSpam;
using Miautrix.Mail.Application.Transport;
using Miautrix.Mail.Application.Auth;
using Miautrix.Mail.Identity;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Security;
using Miautrix.Mail.Application.Mail;
using Miautrix.Mail.Protocols.Smtp;
using Miautrix.Mail.Protocols.Imap;
using Miautrix.Mail.Protocols.Sieve;
using Miautrix.Mail.Queue;
using Miautrix.Mail.Storage;
using Miautrix.Mail.Application.Mail.Mime;
using Miautrix.Mail.Infrastructure.Mail;
using Miautrix.Mail.Infrastructure.Storage;
using Miautrix.Mail.Worker;
using Miautrix.Mail.MailFlow;
using Miautrix.Mail.Licensing;
using Miautrix.Mail.Application.Admin;
using Miautrix.Mail.Application.Licensing;
using Microsoft.AspNetCore.DataProtection;

// ── Environment ────────────────────────────────────────────────────────────────

var environment = Environment.GetEnvironmentVariable("DOTNET_ENVIRONMENT")
                  ?? Environment.GetEnvironmentVariable("ASPNETCORE_ENVIRONMENT")
                  ?? "Production";

var isDevelopment = environment.Equals("Development", StringComparison.OrdinalIgnoreCase);
LicensingOptions licensingOptions;
try { licensingOptions = LicensingOptions.FromEnvironment(); }
catch (InvalidOperationException ex) { Console.Error.WriteLine($"[Worker] FATAL: {ex.Message}"); return 1; }
var antiMalwareOptions = AntiMalwareOptions.FromEnvironment(isDevelopment);
InboundAuthenticationOptions inboundAuthOptions;
try { inboundAuthOptions = InboundAuthenticationOptions.FromEnvironment(); }
catch (InvalidOperationException ex) { Console.Error.WriteLine($"[Worker] FATAL: {ex.Message}"); return 1; }
SmtpListenerOptions smtpListenerOptions;
try
{
    smtpListenerOptions = SmtpListenerOptions.FromEnvironment();
}
catch (InvalidOperationException ex)
{
    Console.Error.WriteLine($"[Worker] FATAL: {ex.Message}");
    return 1;
}

// ── Required configuration — crash on missing in production ───────────────────

var connectionString = Environment.GetEnvironmentVariable("MIAUTRIX_DB_CONNECTION");
if (string.IsNullOrWhiteSpace(connectionString))
{
    Console.Error.WriteLine("[Worker] FATAL: MIAUTRIX_DB_CONNECTION environment variable is required.");
    return 1;
}

var storageDirectory = StorageDirectoryResolver.Resolve(
    Environment.GetEnvironmentVariable("MIAUTRIX_STORAGE_DIR"), isDevelopment, AppContext.BaseDirectory);
var storageDirectoryOptions = new StorageDirectoryOptions(storageDirectory);
var keyRingPath = Path.Combine(storageDirectory, "data-protection-keyring");
Directory.CreateDirectory(keyRingPath);

var hostname = Environment.GetEnvironmentVariable("MIAUTRIX_HOSTNAME");
if (string.IsNullOrWhiteSpace(hostname))
{
    hostname = "mail.miautrix.tech";
}

// ── TLS certificate ───────────────────────────────────────────────────────────

X509Certificate2? tlsCert = null;

var tlsCertPath = Environment.GetEnvironmentVariable("MIAUTRIX_TLS_CERT_PATH");
var tlsKeyPath = Environment.GetEnvironmentVariable("MIAUTRIX_TLS_KEY_PATH");

if (!string.IsNullOrWhiteSpace(tlsCertPath) && !string.IsNullOrWhiteSpace(tlsKeyPath))
{
    try
    {
        tlsCert = X509Certificate2.CreateFromPemFile(tlsCertPath, tlsKeyPath);
        Console.WriteLine($"[Worker] TLS certificate loaded from {tlsCertPath}");
    }
    catch (Exception ex)
    {
        Console.Error.WriteLine($"[Worker] Failed to load TLS certificate: {ex.Message}");
        if (!isDevelopment)
        {
            return 1;
        }
    }
}
else if (!isDevelopment)
{
    Console.Error.WriteLine(
        "[Worker] FATAL: MIAUTRIX_TLS_CERT_PATH and MIAUTRIX_TLS_KEY_PATH are required in production.");
    return 1;
}
else
{
    Console.WriteLine("[Worker] TLS cert not configured — SMTP/IMAP TLS listeners will be skipped.");
}

// ── Host ──────────────────────────────────────────────────────────────────────

var host = Host.CreateDefaultBuilder(args)
    .UseWindowsService()
    .ConfigureLogging(logging =>
    {
        logging.UseSensitiveDataRedaction();
        if (isDevelopment)
        {
            logging.SetMinimumLevel(LogLevel.Debug);
        }
        else
        {
            logging.SetMinimumLevel(LogLevel.Information);
            // Per-query SQL text is noise in production; EF warnings and errors still log (v2.2.1).
            logging.AddFilter("Microsoft.EntityFrameworkCore.Database.Command", LogLevel.Warning);
        }
    })
    .ConfigureServices(services =>
    {
        // Database
        services.AddDbContext<AppDbContext>(options =>
            options.UseNpgsql(connectionString), ServiceLifetime.Scoped);
        services.AddDataProtection().SetApplicationName("Miautrix.Mail").PersistKeysToFileSystem(new DirectoryInfo(keyRingPath));
        services.AddSingleton(licensingOptions);
        services.AddSingleton<ISecurityEventSink, InMemorySecurityEventSink>();
        services.AddScoped<ICredentialValidator, CredentialValidator>();
        services.AddSingleton<CredentialLockoutPolicy>();
        services.AddScoped<DeviceCredentialService>();
        services.AddScoped<IDeviceTokenVerifier>(sp => sp.GetRequiredService<DeviceCredentialService>());
        services.AddSingleton<ICredentialAttemptLimiter, InMemoryCredentialAttemptLimiter>();
        services.AddSingleton<LockoutOptions>();

        // Storage
        services.AddSingleton<IMailStorage>(new FileSystemMailStorage(storageDirectory));
        services.AddSingleton(storageDirectoryOptions);
        services.AddSingleton<WorkerHeartbeatStore>();
        services.AddSingleton<IMimeMessageParser, MimeKitMimeMessageParser>();
        services.AddSingleton<IImapMimeFormatter, MimeKitImapMimeFormatter>();

        // Queue + retry policy
        services.AddSingleton<IRetryPolicy, ExponentialBackoffWithJitterRetryPolicy>();
        services.AddSingleton(QueueRetryOptions.FromEnvironment());
        services.AddScoped<ISmtpQueueManager, SmtpQueueManager>();
        services.AddScoped<MailFlowEngine>();
        services.AddScoped<IMailFlowEngine>(sp => sp.GetRequiredService<MailFlowEngine>());

        // Inbound filtering
        services.AddSingleton(antiMalwareOptions);
        services.AddSingleton<IAntiMalwareScanner, ClamAvScanner>();
        services.AddScoped<ISpamProvider, RuleBasedSpamProvider>();
        services.AddScoped<IQuarantineService, QuarantineService>();

        // Outbound transports, selected per sending domain.
        services.AddHttpClient(nameof(CloudflareApiMailTransport), client =>
        {
            client.Timeout = TimeSpan.FromSeconds(30);
        })
        .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler
        {
            AllowAutoRedirect = false
        });
        services.AddSingleton(CloudflareEmailOptions.FromEnvironment());
        services.AddSingleton<CloudflareApiMailTransport>();
        services.AddSingleton<IOutboundMailTransport>(
            sp => sp.GetRequiredService<CloudflareApiMailTransport>());
        services.AddSingleton(DirectSmtpOptions.FromEnvironment());
        services.AddSingleton<IDnsResolver, DnsClientResolver>();
        services.AddSingleton(inboundAuthOptions);
        services.AddScoped<IInboundAuthenticationService, InboundAuthenticationService>();
        services.AddHttpClient(nameof(MtaStsPolicyFetcher), client => client.Timeout = TimeSpan.FromSeconds(10));
        services.AddSingleton<IMtaStsPolicyFetcher, MtaStsPolicyFetcher>();
        services.AddSingleton<IMtaStsPolicyProvider, CachedMtaStsPolicyProvider>();
        services.AddSingleton<DirectSmtpMailTransport>();
        services.AddSingleton<IOutboundMailTransport>(sp => sp.GetRequiredService<DirectSmtpMailTransport>());

        // Protocol infrastructure (backed by the DB)
        services.AddScoped<ISmtpDomainValidator, SmtpDomainValidator>();
        services.AddScoped<ISmtpAuthenticator, SmtpAuthenticator>();
        services.AddScoped<ISmtpSubmissionHandler, SmtpSubmissionHandler>();
        services.AddScoped<ISmtpInboundHandler, SmtpInboundHandler>();
        services.AddScoped<IRecipientResolver, RecipientResolver>();
        services.AddScoped<IImapAuthenticator, ImapAuthenticator>();
        services.AddScoped<IPermissionRepository, EfPermissionRepository>();
        services.AddScoped<ITenantAuthorizationHelper, TenantAuthorizationHelper>();
        services.AddSingleton<ISessionManager, SessionManager>();
        services.AddSingleton(new CalendarInvitationOptions { PublicBaseUrl = Environment.GetEnvironmentVariable("MIAUTRIX_PUBLIC_BASE_URL") ?? string.Empty });
        services.AddScoped<ICalendarService, CalendarService>();
        services.AddScoped<IMailboxService, MailboxService>();
        services.AddScoped<ILicenseQuotaService, LicenseQuotaEnforcer>();
        services.AddSingleton<IHardwareFingerprintProvider, LinuxHardwareFingerprintProvider>();
        services.AddSingleton<ILicensePublicKeyProvider, EmbeddedLicensePublicKeyProvider>();
        services.AddScoped<ILicensingApiClient, LicensingApiClient>();
        services.AddScoped<ILicenseService, LicenseService>();
        services.AddSingleton<ILicenseSuspensionProbe, LicenseSuspensionProbe>();
        services.AddHostedService<LicenseCheckinHostedService>();
        services.AddScoped<IMessageService, MessageService>();
        services.AddScoped<ISenderAuthorizationService, SenderAuthorizationService>();
        services.AddScoped<IMessageUidAllocator, MessageUidAllocator>();
        services.AddScoped<SieveCompiler>();
        services.AddScoped<SieveInterpreter>();
        services.AddSingleton(new SieveSenderAuthenticationGate(inboundAuthOptions.AuthservId)); // same authserv-id as inbound auth
        services.AddScoped<ISieveDeliveryService, SieveDeliveryService>();
        services.AddSingleton<IInboundImipMapper, InboundImipMapper>();

        // Identity
        services.AddSingleton<IPasswordHasher, Argon2idPasswordHasher>();
        services.AddSingleton<IDkimService, DkimService>();

        // Shared options
        services.AddSingleton(new WorkerHostOptions { Hostname = hostname, Smtp = smtpListenerOptions });
        services.AddSingleton(new TlsCertificateProvider(tlsCert));

        // Hosted services — SMTP (three listener types)
        services.AddSingleton<SmtpSubmissionStartTlsListener>();
        services.AddSingleton<SmtpListenerService>(sp => sp.GetRequiredService<SmtpSubmissionStartTlsListener>());
        services.AddHostedService(sp => sp.GetRequiredService<SmtpSubmissionStartTlsListener>());
        services.AddSingleton<SmtpSubmissionImplicitTlsListener>();
        services.AddSingleton<SmtpListenerService>(sp => sp.GetRequiredService<SmtpSubmissionImplicitTlsListener>());
        services.AddHostedService(sp => sp.GetRequiredService<SmtpSubmissionImplicitTlsListener>());
        services.AddSingleton<SmtpInboundMxListener>();
        services.AddSingleton<SmtpListenerService>(sp => sp.GetRequiredService<SmtpInboundMxListener>());
        services.AddHostedService(sp => sp.GetRequiredService<SmtpInboundMxListener>());

        // Hosted services — IMAP
        services.AddSingleton<ImapListenerService>();
        services.AddHostedService(sp => sp.GetRequiredService<ImapListenerService>());

        // Hosted service — inbound processing for local storage
        services.AddHostedService<InboundQueueDispatcher>();
        // Hosted service — outbound delivery for domains on a non-local transport
        services.AddHostedService<OutboundQueueDispatcher>();
        services.AddHostedService<WorkerHeartbeatHostedService>();
    })
    .Build();

await host.RunAsync();
return 0;
