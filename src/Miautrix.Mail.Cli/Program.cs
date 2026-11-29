using Miautrix.Mail.Cli.Commands;
using Miautrix.Mail.Cli.Infrastructure;
using Miautrix.Mail.Identity;
using Miautrix.Mail.Application.Mail;
using Miautrix.Mail.Application.Mail.Mime;
using Miautrix.Mail.Infrastructure.Backup;
using Miautrix.Mail.Infrastructure.Mail;
using Miautrix.Mail.Infrastructure.Storage;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Security;
using Miautrix.Mail.Storage;
using Miautrix.Mail.Licensing;
using Miautrix.Mail.Application.Admin;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Spectre.Console.Cli;

namespace Miautrix.Mail.Cli;

public class Program
{
    public static Task<int> Main(string[] args) => RunAsync(args, storageDirectoryOverride: null);

    public static async Task<int> RunAsync(string[] args, string? storageDirectoryOverride = null)
    {
        var services = new ServiceCollection();

        var connectionString = Environment.GetEnvironmentVariable("MIAUTRIX_DB_CONNECTION");
        if (string.IsNullOrWhiteSpace(connectionString))
        {
            Console.Error.WriteLine("[CLI] FATAL: MIAUTRIX_DB_CONNECTION environment variable is required.");
            return 1;
        }

        services.AddDbContext<AppDbContext>(options =>
        {
            options.UseNpgsql(connectionString);
        });
        services.AddSingleton<IPasswordHasher, Argon2idPasswordHasher>();
        var environment = Environment.GetEnvironmentVariable("DOTNET_ENVIRONMENT")
            ?? Environment.GetEnvironmentVariable("ASPNETCORE_ENVIRONMENT") ?? "Production";
        var isDevelopment = environment.Equals("Development", StringComparison.OrdinalIgnoreCase);
        var storageDirectory = StorageDirectoryResolver.Resolve(
            storageDirectoryOverride ?? Environment.GetEnvironmentVariable("MIAUTRIX_STORAGE_DIR"), isDevelopment, AppContext.BaseDirectory);
        services.AddSingleton<IMailStorage>(new FileSystemMailStorage(storageDirectory));

        services.AddSingleton<ISecurityEventSink, InMemorySecurityEventSink>();
        services.AddScoped<IPermissionRepository, EfPermissionRepository>();
        services.AddScoped<ITenantAuthorizationHelper, TenantAuthorizationHelper>();
        services.AddScoped<MailboxService>();
        services.AddScoped<SharedCustomFolderService>();
        services.AddSingleton(LicensingOptions.FromEnvironment());
        services.AddScoped<ILicenseQuotaService, LicenseQuotaEnforcer>();
        services.AddScoped<IBackupService, BackupService>();
        services.AddScoped<MessageReparseService>();
        services.AddSingleton<IMimeMessageParser, MimeKitMimeMessageParser>();

        using var registrar = new TypeRegistrar(services);
        var app = new CommandApp(registrar);

        app.Configure(config =>
        {
            config.SetApplicationName("miautrix-mail");

            // Root level backup and restore commands
            config.AddCommand<BackupCommand>("backup")
                .WithDescription("Create a full system backup archive");
            config.AddCommand<RestoreCommand>("restore")
                .WithDescription("Restore system state from a backup archive");

            config.AddBranch("mailbox", mailbox =>
            {
                mailbox.SetDescription("Manage mailboxes");
                mailbox.AddCommand<MailboxListCommand>("list")
                    .WithDescription("List mailboxes for a tenant");
                mailbox.AddCommand<MailboxCreateCommand>("create")
                    .WithDescription("Create a new mailbox for a tenant");
                mailbox.AddCommand<MailboxDeleteCommand>("delete")
                    .WithDescription("Delete a mailbox for a tenant");
            });

            config.AddBranch("users", users =>
            {
                users.SetDescription("Manage user credentials");
                users.AddCommand<BootstrapAdminCommand>("bootstrap-admin")
                    .WithDescription("Securely create the initial admin credential");
            });

            config.AddBranch("messages", messages =>
            {
                messages.SetDescription("Manage stored mail messages");
                messages.AddCommand<MessageReparseCommand>("reparse")
                    .WithDescription("Reparse stored raw mail content (without --user, trusts the local shell operator)");
            });

            config.AddBranch("folders", folders =>
            {
                folders.SetDescription("Manage folders");
                folders.AddBranch("shared-custom", sharedCustom =>
                {
                    sharedCustom.SetDescription("Inspect or repair custom folders on shared mailboxes");
                    sharedCustom.AddCommand<SharedCustomFolderListCommand>("list");
                    sharedCustom.AddCommand<SharedCustomFolderMoveCommand>("move");
                    sharedCustom.AddCommand<SharedCustomFolderDeleteCommand>("delete");
                });
            });

            config.AddBranch("domain", domain =>
            {
                domain.SetDescription("Manage domains");
                domain.AddCommand<DomainListCommand>("list")
                    .WithDescription("List domains for a tenant");
            });

            config.AddBranch("queue", queue =>
            {
                queue.SetDescription("Manage outbound mail queue");
                queue.AddCommand<QueueListCommand>("list")
                    .WithDescription("List items in the outbound SMTP queue");
                queue.AddCommand<QueueRetryCommand>("retry")
                    .WithDescription("Retry delivering a queue item");
            });

            config.AddBranch("quarantine", quarantine =>
            {
                quarantine.SetDescription("Manage quarantined messages");
                quarantine.AddCommand<QuarantineListCommand>("list")
                    .WithDescription("List quarantined messages");
                quarantine.AddCommand<QuarantineReleaseCommand>("release")
                    .WithDescription("Release a quarantined message for delivery");
            });

            config.AddBranch("system", sys =>
            {
                sys.SetDescription("System management and diagnostics");
                sys.AddCommand<SystemInfoCommand>("info")
                    .WithDescription("Show system information and version");
                sys.AddCommand<BackupCommand>("backup")
                    .WithDescription("Create a full system backup archive");
                sys.AddCommand<RestoreCommand>("restore")
                    .WithDescription("Restore system state from a backup archive");
            });
        });

        return await app.RunAsync(args);
    }
}
