using System.Text.Json;
using Miautrix.Mail.Application.Admin;
using Miautrix.Mail.MailFlow;
using Miautrix.Mail.Licensing;
using Miautrix.Mail.Application.Licensing;
using Microsoft.AspNetCore.DataProtection;
using Miautrix.Mail.Application.Auth;
using Miautrix.Mail.Application.Mail;
using Miautrix.Mail.Application.Queue;
using Miautrix.Mail.Application.Transport;
using Miautrix.Mail.Identity;
using Miautrix.Mail.Infrastructure.Backup;
using Miautrix.Mail.Application.Mail.Mime;
using Miautrix.Mail.Infrastructure.MailboxArchiving;
using Miautrix.Mail.Infrastructure.Mail;
using Miautrix.Mail.Infrastructure.Storage;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Protocols.Sieve;
using Miautrix.Mail.Protocols.Smtp;
using Miautrix.Mail.Queue;
using Miautrix.Mail.Security;
using Miautrix.Mail.Storage;
using Miautrix.Mail.Web.Contracts;
using Miautrix.Mail.Web.Infrastructure;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.RateLimiting;
using System.Threading.RateLimiting;

namespace Miautrix.Mail.Web;

/// <summary>
/// Entry point for the REST API host. Public so the integration test project can use
/// <c>WebApplicationFactory&lt;Program&gt;</c> to host the same pipeline against the
/// real PostgreSQL used by the rest of the test suite.
/// </summary>
public class Program
{
    public static void Main(string[] args)
    {
        var builder = WebApplication.CreateBuilder(args);
        builder.Logging.UseSensitiveDataRedaction();
        // Keep the default loopback-only trusted proxy list; production nginx is local to Kestrel.
        builder.Services.Configure<ForwardedHeadersOptions>(options =>
        {
            options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
        });
        builder.Services.AddSingleton(new ReleaseInfo(builder.Environment.ContentRootPath));
        if (!builder.Environment.IsDevelopment())
        {
            // Per-query SQL text is noise in production; EF warnings and errors still log (v2.2.1).
            builder.Logging.AddFilter("Microsoft.EntityFrameworkCore.Database.Command", LogLevel.Warning);
        }
        builder.Host.UseWindowsService();

        var inboundAuthOptions = InboundAuthenticationOptions.FromEnvironment();
        var licensingOptions = LicensingOptions.FromEnvironment();

        var connectionString = Environment.GetEnvironmentVariable("MIAUTRIX_DB_CONNECTION");
        if (string.IsNullOrWhiteSpace(connectionString))
        {
            throw new InvalidOperationException("MIAUTRIX_DB_CONNECTION environment variable is required.");
        }

        builder.Services.AddDbContext<AppDbContext>(options => options.UseNpgsql(connectionString));
        builder.Services.AddSingleton(licensingOptions);
        builder.Services.AddRateLimiter(options => options.AddPolicy("discovery", context =>
            RateLimitPartition.GetFixedWindowLimiter(DiscoveryClientKey.From(context), _ => new FixedWindowRateLimiterOptions
            { PermitLimit = 60, Window = TimeSpan.FromMinutes(1), QueueLimit = 0, AutoReplenishment = true })));
        builder.Services.Configure<Microsoft.AspNetCore.RateLimiting.RateLimiterOptions>(options => options.RejectionStatusCode = StatusCodes.Status429TooManyRequests);

        var backupDirectory = Environment.GetEnvironmentVariable("MIAUTRIX_BACKUP_DIR");
        if (string.IsNullOrWhiteSpace(backupDirectory))
        {
            backupDirectory = OperatingSystem.IsWindows()
                ? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), "Miautrix", "mail", "backups")
                : "/opt/miautrix-mail/backups";
        }

        // Content-addressed blob store. Must resolve to the same directory the IMAP/SMTP
        // pipeline writes to, or exports and blob cleanup operate on the wrong files.
        var storageDirectory = StorageDirectoryResolver.Resolve(
            Environment.GetEnvironmentVariable("MIAUTRIX_STORAGE_DIR"), builder.Environment.IsDevelopment(), AppContext.BaseDirectory);
        var keyRingPath = Path.Combine(storageDirectory, "data-protection-keyring");
        Directory.CreateDirectory(keyRingPath);
        builder.Services.AddSingleton(new StorageDirectoryOptions(storageDirectory));
        builder.Services.AddSingleton<WorkerHeartbeatStore>();
        builder.Services.AddSingleton<SystemHealthService>();
        builder.Services.AddDataProtection().SetApplicationName("Miautrix.Mail").PersistKeysToFileSystem(new DirectoryInfo(keyRingPath));

        builder.Services.AddSingleton<ISecurityEventSink, InMemorySecurityEventSink>();
        builder.Services.AddSingleton<IBackupService, BackupService>();
        builder.Services.AddSingleton(new BackupOptions(backupDirectory));
        builder.Services.AddSingleton<IMailStorage>(new FileSystemMailStorage(storageDirectory));
        builder.Services.AddSingleton<IMimeMessageParser, MimeKitMimeMessageParser>();
        builder.Services.AddSingleton<IMailboxArchiveService, MailboxArchiveService>();

        // Inbound webhook shared secret. Deliberately not fatal when absent: the controller fails
        // closed (rejects every request), which keeps a deployment that has not set up Cloudflare
        // serving the REST API and port 25 as before.
        var inboundToken = Environment.GetEnvironmentVariable("MIAUTRIX_INBOUND_TOKEN");
        builder.Services.AddSingleton(new InboundWebhookOptions { Token = inboundToken });

        // The inbound webhook feeds the same handler chain the SMTP listeners use, so a
        // Cloudflare-relayed message is validated, queued and stored identically.
        builder.Services.AddSingleton<IRetryPolicy, ExponentialBackoffWithJitterRetryPolicy>();
        builder.Services.AddSingleton(QueueRetryOptions.FromEnvironment());
        builder.Services.AddScoped<ISmtpQueueManager, SmtpQueueManager>();
        builder.Services.AddScoped<ISmtpDomainValidator, SmtpDomainValidator>();
        builder.Services.AddScoped<ISmtpInboundHandler, SmtpInboundHandler>();
        builder.Services.AddScoped<IRecipientResolver, RecipientResolver>();
        builder.Services.AddSingleton<IDnsResolver, DnsClientResolver>();
        builder.Services.AddSingleton(inboundAuthOptions);
        builder.Services.AddScoped<IInboundAuthenticationService, InboundAuthenticationService>();

        builder.Services.AddSingleton<IPasswordHasher, Argon2idPasswordHasher>();
        builder.Services.AddScoped<ICredentialValidator, CredentialValidator>();
        builder.Services.AddSingleton<CredentialLockoutPolicy>();
        builder.Services.AddScoped<DeviceCredentialService>();
        builder.Services.AddScoped<IDeviceCredentialService>(sp => sp.GetRequiredService<DeviceCredentialService>());
        builder.Services.AddScoped<IDeviceTokenVerifier>(sp => sp.GetRequiredService<DeviceCredentialService>());
        builder.Services.AddSingleton<ICredentialAttemptLimiter, InMemoryCredentialAttemptLimiter>();
        builder.Services.AddSingleton<ITotpService, TotpService>();
        builder.Services.AddSingleton<ISessionManager, SessionManager>();
        builder.Services.AddSingleton<LockoutOptions>();
        builder.Services.AddScoped<IPermissionRepository, EfPermissionRepository>();
        builder.Services.AddScoped<ITenantAuthorizationHelper, TenantAuthorizationHelper>();
        builder.Services.AddScoped<IMailQueueService, MailQueueService>();
        builder.Services.AddScoped<IMailboxService, MailboxService>();
        builder.Services.AddScoped<IMessageService, MessageService>();
        builder.Services.AddScoped<ISenderAuthorizationService, SenderAuthorizationService>();
        builder.Services.AddScoped<IMessageUidAllocator, MessageUidAllocator>();
        builder.Services.AddScoped<IContactService, ContactService>();
        builder.Services.AddSingleton(sp =>
        {
            var url = Environment.GetEnvironmentVariable("MIAUTRIX_PUBLIC_BASE_URL");
            if (string.IsNullOrWhiteSpace(url))
            {
                var context = sp.GetRequiredService<IHttpContextAccessor>().HttpContext;
                if (context != null)
                {
                    url = $"{context.Request.Scheme}://{context.Request.Host}";
                }
            }
            return new CalendarInvitationOptions { PublicBaseUrl = url ?? string.Empty };
        });
        builder.Services.AddScoped<ICalendarService, CalendarService>();
        builder.Services.AddScoped<ICalendarIcalMapper, IcalNetCalendarMapper>();
        builder.Services.AddScoped<ICalDavService, CalDavService>();
        builder.Services.Configure<DavRateLimitOptions>(builder.Configuration.GetSection("DavRateLimit"));
        builder.Services.AddScoped<ICalendarSyncService>(sp => (ICalendarSyncService)sp.GetRequiredService<ICalDavService>());
        builder.Services.AddScoped<ISieveRuleService, SieveRuleService>();
        builder.Services.AddScoped<ISieveScriptApiService, SieveScriptApiService>();
        builder.Services.AddScoped<SieveParser>();
        builder.Services.AddScoped<SieveCompiler>();
        builder.Services.AddScoped<SieveScriptService>();
        builder.Services.AddScoped<IAuthService, AuthService>();
        builder.Services.AddScoped<IMfaService, MfaService>();
        builder.Services.AddScoped<IAdminService, AdminService>();
        builder.Services.AddScoped<MailReviewService>();
        builder.Services.AddScoped<IRejectionStats, RejectionStats>();
        builder.Services.AddScoped<ILicenseQuotaService, LicenseQuotaEnforcer>();
        builder.Services.AddSingleton<IHardwareFingerprintProvider, LinuxHardwareFingerprintProvider>();
        builder.Services.AddSingleton<ILicensePublicKeyProvider, EmbeddedLicensePublicKeyProvider>();
        builder.Services.AddScoped<ILicensingApiClient, LicensingApiClient>();
        builder.Services.AddScoped<ILicenseService, LicenseService>();
        builder.Services.AddHostedService<LicenseCheckinHostedService>();
        builder.Services.AddHostedService<MailRejectionRetentionService>();
        builder.Services.AddScoped<MailFlowEngine>();
        builder.Services.AddScoped<IMailFlowEngine>(sp => sp.GetRequiredService<MailFlowEngine>());

        // Cloudflare verify probe. The web app never dispatches queued mail, so it registers only
        // the probe side of the transport, not IOutboundMailTransport.
        builder.Services.AddHttpClient();
        builder.Services.AddSingleton(CloudflareEmailOptions.FromEnvironment());
        builder.Services.AddSingleton<CloudflareApiMailTransport>();
        builder.Services.AddSingleton<ICloudflareTransport>(
            sp => sp.GetRequiredService<CloudflareApiMailTransport>());

        builder.Services.AddHttpContextAccessor();
        builder.Services.AddSingleton<IRequestContextAccessor, HeaderRequestContextAccessor>();
        builder.Services.AddSingleton<IIdempotencyStore, InMemoryIdempotencyStore>();

        builder.Services.AddControllers()
            .AddJsonOptions(options =>
            {
                var json = options.JsonSerializerOptions;
                json.PropertyNamingPolicy = ApiJson.Options.PropertyNamingPolicy;
                json.DictionaryKeyPolicy = ApiJson.Options.DictionaryKeyPolicy;
                json.DefaultIgnoreCondition = ApiJson.Options.DefaultIgnoreCondition;
                json.PropertyNameCaseInsensitive = ApiJson.Options.PropertyNameCaseInsensitive;
                json.UnmappedMemberHandling = ApiJson.Options.UnmappedMemberHandling;
                json.Converters.Clear();
                foreach (var converter in ApiJson.Options.Converters)
                {
                    json.Converters.Add(converter);
                }
            });
        builder.Services.AddAuthentication().AddScheme<Microsoft.AspNetCore.Authentication.AuthenticationSchemeOptions, DavBasicAuthenticationHandler>(DavBasicAuthenticationHandler.SchemeName, _ => { });

        builder.Services.Configure<ApiBehaviorOptions>(options =>
        {
            options.InvalidModelStateResponseFactory = context =>
            {
                var details = context.ModelState
                    .Where(kv => kv.Value is not null && kv.Value.Errors.Count > 0)
                    .ToDictionary(
                        kv => kv.Key,
                        kv => kv.Value!.Errors.Select(e => e.ErrorMessage).ToArray());

                var error = new ApiError(
                    "validation_failed",
                    "One or more required fields are missing or invalid.",
                    details,
                    context.HttpContext.TraceIdentifier);

                return new JsonResult(
                    new Dictionary<string, object> { ["error"] = error },
                    ApiJson.Options)
                {
                    StatusCode = StatusCodes.Status422UnprocessableEntity,
                };
            };
        });

        builder.Services.AddEndpointsApiExplorer();

        var app = builder.Build();

        app.UseForwardedHeaders();
        app.UseMiddleware<LicenseSuspensionGateMiddleware>();
        app.MapGet("/health", async (HttpContext context, SystemHealthService health) =>
        {
            context.Response.Headers.CacheControl = "no-store, no-cache, must-revalidate";
            var result = await health.CheckAsync(context.RequestAborted);
            return Results.Json(result.Body, ApiJson.Options, statusCode: result.HttpStatusCode);
        });

        // Windows packages expose the application directly over HTTPS. Keep HSTS scoped to
        // Windows so the existing Linux nginx deployment retains its current header policy.
        if (OperatingSystem.IsWindows() && !app.Environment.IsDevelopment())
        {
            app.UseHsts();
        }

        var adminDirectory = StaticFrontendHosting.ValidateOptionalDirectory("MIAUTRIX_ADMIN_DIR", builder.Configuration["MIAUTRIX_ADMIN_DIR"]);
        var webmailDirectory = StaticFrontendHosting.ValidateOptionalDirectory("MIAUTRIX_WEBMAIL_DIR", builder.Configuration["MIAUTRIX_WEBMAIL_DIR"]);
        StaticFrontendHosting.Configure(app, adminDirectory, webmailDirectory);

        app.UseRouting();
        app.UseMiddleware<DavAuthenticationMiddleware>();
        app.UseMiddleware<ApiExceptionMiddleware>();
        app.UseMiddleware<RequestIdMiddleware>();
        // v2.2 API authentication: every controller action requires a persisted bearer session unless reviewed anonymous.
        app.UseMiddleware<SessionAuthenticationMiddleware>();
        app.UseMiddleware<IdempotencyMiddleware>();
        app.UseRateLimiter();

        app.MapControllers();
        if (app.Environment.IsEnvironment("Testing"))
            app.MapGet("/dav/_auth-test", (HttpContext context) => Results.Ok(new { user = context.User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value }))
                .AllowAnonymous();
        if (app.Environment.IsDevelopment())
            app.MapGet("/openapi/v1.json", () => Results.Ok(new
            {
                openapi = "3.0.1",
                info = new { title = "Miautrix Mail API", version = "v1" },
                paths = new Dictionary<string, object>()
            }));

        app.Run();
    }
}
