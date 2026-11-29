using System.ComponentModel;
using Miautrix.Mail.Application.Admin;
using Spectre.Console;
using Spectre.Console.Cli;

namespace Miautrix.Mail.Cli.Commands;

public sealed class SharedCustomFolderListSettings : CommandSettings
{
    [CommandOption("--tenant <TENANT>")]
    [Description("Tenant GUID or all")]
    public string Tenant { get; set; } = string.Empty;
    [CommandOption("--dry-run")]
    [Description("Show the report without changing data")]
    public bool DryRun { get; set; }
}

public sealed class SharedCustomFolderListCommand(SharedCustomFolderService service) : AsyncCommand<SharedCustomFolderListSettings>
{
    protected override async Task<int> ExecuteAsync(CommandContext context, SharedCustomFolderListSettings settings, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(settings.Tenant)) { AnsiConsole.MarkupLine("[red]--tenant is required.[/]"); return 1; }
        Guid? tenantId = null;
        if (!settings.Tenant.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            if (!Guid.TryParse(settings.Tenant, out var parsedTenantId)) { AnsiConsole.MarkupLine("[red]--tenant must be a tenant GUID or all.[/]"); return 1; }
            tenantId = parsedTenantId;
        }
        var rows = await service.ListAsync(tenantId, cancellationToken);
        foreach (var row in rows)
            AnsiConsole.WriteLine($"{row.Id}\t{row.TenantId}\t{row.MailboxId}\t{row.Name}"
                + $"\tparent={row.ParentId?.ToString() ?? "root"}\tmessages={row.MessageCount}");
        AnsiConsole.MarkupLine($"Folders: {rows.Count}; messages: {rows.Sum(row => row.MessageCount)}; dry-run={settings.DryRun}");
        return 0;
    }
}

public sealed class SharedCustomFolderMoveSettings : CommandSettings
{
    [CommandOption("--folder <ID>")]
    public Guid FolderId { get; set; }
    [CommandOption("--to-mailbox <ID>")]
    public Guid ToMailboxId { get; set; }
    [CommandOption("--dry-run")]
    public bool DryRun { get; set; }
}

public sealed class SharedCustomFolderMoveCommand(SharedCustomFolderService service) : AsyncCommand<SharedCustomFolderMoveSettings>
{
    protected override async Task<int> ExecuteAsync(CommandContext context, SharedCustomFolderMoveSettings settings, CancellationToken cancellationToken)
    {
        try
        {
            var result = await service.MoveForCliAsync(settings.FolderId, settings.ToMailboxId,
                settings.DryRun, cancellationToken);
            if (result is null) { AnsiConsole.MarkupLine("[red]Source must be shared and target must be a user mailbox in the same tenant.[/]"); return 1; }
            AnsiConsole.MarkupLine($"Move {result.FolderCount} folders and {result.MessageCount} messages; dry-run={settings.DryRun}.");
            return 0;
        }
        catch (InvalidOperationException ex) { AnsiConsole.MarkupLine($"[red]{ex.Message}[/]"); return 1; }
    }
}

public sealed class SharedCustomFolderDeleteSettings : CommandSettings
{
    [CommandOption("--folder <ID>")]
    public Guid FolderId { get; set; }
    [CommandOption("--dry-run")]
    public bool DryRun { get; set; }
}

public sealed class SharedCustomFolderDeleteCommand(SharedCustomFolderService service) : AsyncCommand<SharedCustomFolderDeleteSettings>
{
    protected override async Task<int> ExecuteAsync(CommandContext context, SharedCustomFolderDeleteSettings settings, CancellationToken cancellationToken)
    {
        try
        {
            var deleted = await service.DeleteForCliAsync(settings.FolderId, settings.DryRun, cancellationToken);
            if (!deleted) { AnsiConsole.MarkupLine("[red]Custom folder not found.[/]"); return 1; }
            AnsiConsole.MarkupLine($"Deleted custom folder {settings.FolderId}; dry-run={settings.DryRun}.");
            return 0;
        }
        catch (InvalidOperationException ex) { AnsiConsole.MarkupLine($"[red]{ex.Message}[/]"); return 1; }
    }
}
