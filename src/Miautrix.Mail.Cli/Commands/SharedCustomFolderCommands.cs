using System.ComponentModel;
using Miautrix.Mail.Application.Mail;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Persistence;
using Microsoft.EntityFrameworkCore;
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

public sealed class SharedCustomFolderListCommand(AppDbContext db) : AsyncCommand<SharedCustomFolderListSettings>
{
    protected override async Task<int> ExecuteAsync(CommandContext context, SharedCustomFolderListSettings settings, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(settings.Tenant)) { AnsiConsole.MarkupLine("[red]--tenant is required.[/]"); return 1; }
        var query = db.Folders.AsNoTracking().Where(folder => folder.Role == "custom" && db.Mailboxes.Any(mailbox => mailbox.Id == folder.MailboxId && mailbox.Kind == "shared"));
        if (!settings.Tenant.Equals("all", StringComparison.OrdinalIgnoreCase))
        {
            if (!Guid.TryParse(settings.Tenant, out var tenantId)) { AnsiConsole.MarkupLine("[red]--tenant must be a tenant GUID or all.[/]"); return 1; }
            query = query.Where(folder => folder.TenantId == tenantId);
        }
        var rows = await query.OrderBy(folder => folder.TenantId).ThenBy(folder => folder.MailboxId).ThenBy(folder => folder.Name)
            .Select(folder => new { folder.Id, folder.TenantId, folder.MailboxId, folder.Name, folder.ParentId, Count = db.Messages.Count(message => message.FolderId == folder.Id && message.TenantId == folder.TenantId) })
            .ToListAsync(cancellationToken);
        foreach (var row in rows) AnsiConsole.WriteLine($"{row.Id}\t{row.TenantId}\t{row.MailboxId}\t{row.Name}\tparent={row.ParentId?.ToString() ?? "root"}\tmessages={row.Count}");
        AnsiConsole.MarkupLine($"Folders: {rows.Count}; messages: {rows.Sum(row => row.Count)}; dry-run={settings.DryRun}");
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

public sealed class SharedCustomFolderMoveCommand(AppDbContext db, MailboxService mailboxService) : AsyncCommand<SharedCustomFolderMoveSettings>
{
    protected override async Task<int> ExecuteAsync(CommandContext context, SharedCustomFolderMoveSettings settings, CancellationToken cancellationToken)
    {
        var root = await db.Folders.FirstOrDefaultAsync(folder => folder.Id == settings.FolderId && folder.Role == "custom", cancellationToken);
        if (root is null) { AnsiConsole.MarkupLine("[red]Custom folder not found.[/]"); return 1; }
        var source = await db.Mailboxes.FirstOrDefaultAsync(mailbox => mailbox.Id == root.MailboxId && mailbox.TenantId == root.TenantId && mailbox.Kind == "shared", cancellationToken);
        var target = await db.Mailboxes.FirstOrDefaultAsync(mailbox => mailbox.Id == settings.ToMailboxId && mailbox.TenantId == root.TenantId && mailbox.Kind == "user", cancellationToken);
        if (source is null || target is null) { AnsiConsole.MarkupLine("[red]Source must be shared and target must be a user mailbox in the same tenant.[/]"); return 1; }

        var all = await db.Folders.Where(folder => folder.TenantId == root.TenantId && folder.MailboxId == source.Id && folder.Role == "custom").ToListAsync(cancellationToken);
        var moving = new HashSet<Guid> { root.Id };
        var changed = true;
        while (changed)
        {
            changed = false;
            foreach (var folder in all.Where(folder => folder.ParentId.HasValue && moving.Contains(folder.ParentId.Value)))
                changed |= moving.Add(folder.Id);
        }
        var movingFolders = all.Where(folder => moving.Contains(folder.Id)).ToList();
        var nameSet = new HashSet<string>(await db.Folders.Where(folder => folder.TenantId == root.TenantId && folder.MailboxId == target.Id && folder.Role == "custom").Select(folder => (folder.ParentId.HasValue ? folder.ParentId.Value.ToString() : "root") + "/" + folder.Name.ToLower()).ToListAsync(cancellationToken));
        foreach (var folder in movingFolders)
        {
            var parentKey = folder.Id == root.Id ? "root" : (folder.ParentId.HasValue ? folder.ParentId.Value.ToString() : "root");
            if (!nameSet.Add(parentKey + "/" + folder.Name.ToLower())) { AnsiConsole.MarkupLine("[red]Target mailbox already has a folder with the same name at the destination.[/]"); return 1; }
        }
        var messages = await db.Messages.Where(message => message.TenantId == root.TenantId && message.MailboxId == source.Id && moving.Contains(message.FolderId)).ToListAsync(cancellationToken);
        AnsiConsole.MarkupLine($"Move {movingFolders.Count} folders and {messages.Count} messages from {source.Address} to {target.Address}; dry-run={settings.DryRun}.");
        if (settings.DryRun) return 0;

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        foreach (var folder in movingFolders)
        {
            if (folder.Id == root.Id) folder.ParentId = null;
            folder.MailboxId = target.Id;
            folder.UidValidity = await mailboxService.AllocateUidValidityAsync(cancellationToken);
            var inFolder = messages.Where(message => message.FolderId == folder.Id).OrderBy(message => message.Date).ThenBy(message => message.Id).ToList();
            uint uid = 1;
            foreach (var message in inFolder) { message.MailboxId = target.Id; message.Uid = uid++; }
            folder.UidNext = uid;
        }
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return 0;
    }
}

public sealed class SharedCustomFolderDeleteSettings : CommandSettings
{
    [CommandOption("--folder <ID>")]
    public Guid FolderId { get; set; }
    [CommandOption("--dry-run")]
    public bool DryRun { get; set; }
}

public sealed class SharedCustomFolderDeleteCommand(AppDbContext db) : AsyncCommand<SharedCustomFolderDeleteSettings>
{
    protected override async Task<int> ExecuteAsync(CommandContext context, SharedCustomFolderDeleteSettings settings, CancellationToken cancellationToken)
    {
        var folder = await db.Folders.FirstOrDefaultAsync(item => item.Id == settings.FolderId && item.Role == "custom", cancellationToken);
        if (folder is null) { AnsiConsole.MarkupLine("[red]Custom folder not found.[/]"); return 1; }
        var count = await db.Messages.CountAsync(message => message.TenantId == folder.TenantId && message.FolderId == folder.Id, cancellationToken);
        var hasChildren = await db.Folders.AnyAsync(child => child.TenantId == folder.TenantId && child.ParentId == folder.Id, cancellationToken);
        if (count != 0 || hasChildren) { AnsiConsole.MarkupLine($"[red]Folder must be empty and have no child folders (messages={count}, children={hasChildren}).[/]"); return 1; }
        AnsiConsole.MarkupLine($"Delete empty custom folder {folder.Id} ({folder.Name}); dry-run={settings.DryRun}.");
        if (settings.DryRun) return 0;
        db.ImapFolderSubscriptions.RemoveRange(db.ImapFolderSubscriptions.Where(subscription => subscription.TenantId == folder.TenantId && subscription.FolderId == folder.Id));
        db.Folders.Remove(folder);
        await db.SaveChangesAsync(cancellationToken);
        return 0;
    }
}
