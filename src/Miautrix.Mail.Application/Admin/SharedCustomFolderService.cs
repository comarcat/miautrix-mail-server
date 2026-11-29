using System.Text.Json;
using Miautrix.Mail.Application.Mail;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Infrastructure.MailboxArchiving;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Security;
using Microsoft.EntityFrameworkCore;

namespace Miautrix.Mail.Application.Admin;

public sealed record SharedCustomFolderRow(Guid Id, Guid TenantId, Guid MailboxId,
    string MailboxAddress, string Name, Guid? ParentId, int MessageCount, string? Origin);

public sealed class SharedCustomFolderService(
    AppDbContext db, ITenantAuthorizationHelper auth, IMailboxArchiveService? archiveService = null)
{
    public async Task<IReadOnlyList<SharedCustomFolderRow>> ListAsync(
        Guid? tenantId, CancellationToken cancellationToken = default)
    {
        var query = from folder in db.Folders.AsNoTracking()
                    join mailbox in db.Mailboxes.AsNoTracking() on folder.MailboxId equals mailbox.Id
                    where folder.Role == "custom" && mailbox.Kind == "shared"
                    select new { folder, mailbox };
        if (tenantId.HasValue)
            query = query.Where(item => item.folder.TenantId == tenantId.Value && item.mailbox.TenantId == tenantId.Value);
        var data = await query.OrderBy(item => item.folder.TenantId)
            .ThenBy(item => item.folder.MailboxId).ThenBy(item => item.folder.Name)
            .Select(item => new SharedCustomFolderRow(item.folder.Id, item.folder.TenantId,
                item.folder.MailboxId, item.mailbox.Address, item.folder.Name, item.folder.ParentId,
                db.Messages.Count(message => message.TenantId == item.folder.TenantId && message.FolderId == item.folder.Id),
                item.folder.Origin))
            .ToListAsync(cancellationToken);
        return data;
    }

    public async Task<IReadOnlyList<SharedFolderDto>?> ListForAdminAsync(
        Guid tenantId, Guid userId, Guid mailboxId, CancellationToken cancellationToken = default)
    {
        auth.AssertPermission(tenantId, userId, "mailbox.update");
        var mailbox = await db.Mailboxes.FirstOrDefaultAsync(
            item => item.TenantId == tenantId && item.Id == mailboxId, cancellationToken);
        mailbox = auth.AuthorizeAccess(tenantId, userId, mailbox, "mailbox.update");
        if (mailbox.Kind != "shared") return null;

        var folders = await db.Folders.AsNoTracking()
            .Where(folder => folder.TenantId == tenantId && folder.MailboxId == mailboxId && folder.Role == "custom")
            .ToListAsync(cancellationToken);
        var paths = new Dictionary<Guid, string>();
        string GetPath(Folder folder)
        {
            if (paths.TryGetValue(folder.Id, out var known)) return known;
            var parent = folder.ParentId.HasValue
                ? folders.FirstOrDefault(candidate => candidate.Id == folder.ParentId.Value)
                : null;
            var path = parent is null ? folder.Name : GetPath(parent) + "/" + folder.Name;
            paths[folder.Id] = path;
            return path;
        }

        var counts = await db.Messages
            .Where(message => message.TenantId == tenantId && message.MailboxId == mailboxId)
            .GroupBy(message => message.FolderId)
            .Select(group => new { FolderId = group.Key, Count = group.Count() })
            .ToDictionaryAsync(item => item.FolderId, item => item.Count, cancellationToken);
        return folders.OrderBy(GetPath).Select(folder => new SharedFolderDto(
            folder.Id, folder.MailboxId, folder.Name, GetPath(folder), counts.GetValueOrDefault(folder.Id),
            folder.Origin, folder.ParentId)).ToList();
    }

    public async Task<SharedFolderMoveResult?> MoveForAdminAsync(
        Guid tenantId, Guid userId, Guid mailboxId, Guid folderId, MoveSharedFolderRequest request,
        CancellationToken cancellationToken = default)
    {
        auth.AssertPermission(tenantId, userId, "mailbox.update");
        var source = await db.Mailboxes.FirstOrDefaultAsync(
            item => item.TenantId == tenantId && item.Id == mailboxId, cancellationToken);
        source = auth.AuthorizeAccess(tenantId, userId, source, "mailbox.update");
        if (source.Kind != "shared") return null;
        var root = await db.Folders.FirstOrDefaultAsync(folder => folder.TenantId == tenantId
            && folder.MailboxId == mailboxId && folder.Id == folderId && folder.Role == "custom", cancellationToken);
        if (root is null) return null;
        var target = await db.Mailboxes.FirstOrDefaultAsync(mailbox => mailbox.TenantId == tenantId
            && mailbox.Id == request.TargetMailboxId && mailbox.Kind == "user", cancellationToken);
        if (target is null) return null;
        return await MoveCoreAsync(root, source, target, request.DryRun, tenantId, userId, cancellationToken);
    }

    public async Task<SharedFolderMoveResult?> MoveForCliAsync(
        Guid folderId, Guid targetMailboxId, bool dryRun, CancellationToken cancellationToken = default)
    {
        var root = await db.Folders.FirstOrDefaultAsync(
            folder => folder.Id == folderId && folder.Role == "custom", cancellationToken);
        if (root is null) return null;
        var source = await db.Mailboxes.FirstOrDefaultAsync(mailbox => mailbox.TenantId == root.TenantId
            && mailbox.Id == root.MailboxId && mailbox.Kind == "shared", cancellationToken);
        var target = await db.Mailboxes.FirstOrDefaultAsync(mailbox => mailbox.TenantId == root.TenantId
            && mailbox.Id == targetMailboxId && mailbox.Kind == "user", cancellationToken);
        if (source is null || target is null) return null;
        return await MoveCoreAsync(root, source, target, dryRun, null, null, cancellationToken);
    }

    private async Task<SharedFolderMoveResult> MoveCoreAsync(
        Folder root, Mailbox source, Mailbox target, bool dryRun, Guid? auditTenantId,
        Guid? actorId, CancellationToken cancellationToken)
    {
        var all = await db.Folders.Where(folder => folder.TenantId == root.TenantId
            && folder.MailboxId == source.Id && folder.Role == "custom").ToListAsync(cancellationToken);
        var movingIds = new HashSet<Guid> { root.Id };
        var changed = true;
        while (changed)
        {
            changed = false;
            foreach (var folder in all.Where(item => item.ParentId.HasValue && movingIds.Contains(item.ParentId.Value)))
                changed |= movingIds.Add(folder.Id);
        }
        var moving = all.Where(folder => movingIds.Contains(folder.Id)).ToList();
        var existingNames = new HashSet<string>(await db.Folders.Where(folder => folder.TenantId == root.TenantId
                && folder.MailboxId == target.Id && folder.Role == "custom")
            .Select(folder => (folder.ParentId.HasValue ? folder.ParentId.Value.ToString() : "root")
                + "/" + folder.Name.ToLower()).ToListAsync(cancellationToken));
        foreach (var folder in moving)
        {
            var parentKey = folder.Id == root.Id ? "root"
                : folder.ParentId.HasValue ? folder.ParentId.Value.ToString() : "root";
            if (!existingNames.Add(parentKey + "/" + folder.Name.ToLower()))
                throw new InvalidOperationException("Target mailbox already has a folder with the same name at the destination.");
        }
        var messages = await db.Messages.Where(message => message.TenantId == root.TenantId
            && message.MailboxId == source.Id && movingIds.Contains(message.FolderId)).ToListAsync(cancellationToken);
        if (!dryRun)
        {
            await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
            foreach (var folder in moving)
            {
                if (folder.Id == root.Id) folder.ParentId = null;
                folder.MailboxId = target.Id;
                folder.UidValidity = await AllocateUidValidityAsync(cancellationToken);
                var folderMessages = messages.Where(message => message.FolderId == folder.Id)
                    .OrderBy(message => message.Date).ThenBy(message => message.Id).ToList();
                uint uid = 1;
                foreach (var message in folderMessages) { message.MailboxId = target.Id; message.Uid = uid++; }
                folder.UidNext = uid;
            }
            if (auditTenantId.HasValue && actorId.HasValue)
            {
                var now = DateTimeOffset.UtcNow;
                db.AuditLogs.Add(new AuditLog { Id = Guid.NewGuid(), TenantId = auditTenantId.Value,
                    ActorId = actorId.Value, Action = "shared_folder.moved", TargetType = "folder",
                    TargetId = root.Id, DetailsJson = JsonSerializer.Serialize(new {
                        sourceMailboxId = source.Id, targetMailboxId = target.Id,
                        folders = moving.Count, messages = messages.Count }), CreatedAt = now, UpdatedAt = now });
            }
            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }
        return new SharedFolderMoveResult(moving.Count, messages.Count, dryRun);
    }

    public async Task<bool> DeleteForAdminAsync(Guid tenantId, Guid userId, Guid mailboxId,
        Guid folderId, string confirmName, CancellationToken cancellationToken = default)
    {
        auth.AssertPermission(tenantId, userId, "mailbox.update");
        var mailbox = await db.Mailboxes.FirstOrDefaultAsync(item => item.TenantId == tenantId
            && item.Id == mailboxId, cancellationToken);
        mailbox = auth.AuthorizeAccess(tenantId, userId, mailbox, "mailbox.update");
        if (mailbox.Kind != "shared") return false;
        var folder = await db.Folders.FirstOrDefaultAsync(item => item.TenantId == tenantId
            && item.MailboxId == mailboxId && item.Id == folderId && item.Role == "custom", cancellationToken);
        if (folder is null) return false;
        if (!string.Equals(folder.Name, confirmName?.Trim(), StringComparison.Ordinal))
            throw new InvalidOperationException("Confirmation name does not match the folder name.");
        if (await db.Folders.AnyAsync(item => item.TenantId == tenantId && item.ParentId == folderId, cancellationToken))
            throw new InvalidOperationException("Folder must have no child folders.");
        var messages = await db.Messages.Where(item => item.TenantId == tenantId
            && item.MailboxId == mailboxId && item.FolderId == folderId).ToListAsync(cancellationToken);
        var messageIds = messages.Select(item => item.Id).ToArray();
        var attachments = messageIds.Length == 0 ? [] : await db.Attachments
            .Where(item => item.TenantId == tenantId && messageIds.Contains(item.MessageId)).ToListAsync(cancellationToken);
        var recipients = messageIds.Length == 0 ? [] : await db.MessageRecipients
            .Where(item => item.TenantId == tenantId && messageIds.Contains(item.MessageId)).ToListAsync(cancellationToken);
        var flags = messageIds.Length == 0 ? [] : await db.MessageFlags
            .Where(item => item.TenantId == tenantId && messageIds.Contains(item.MessageId)).ToListAsync(cancellationToken);
        var contentHashes = messages.Select(item => item.ContentHash)
            .Concat(attachments.Select(item => item.ContentHash))
            .Where(item => !string.IsNullOrWhiteSpace(item))
            .Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        var now = DateTimeOffset.UtcNow;
        await using (var transaction = await db.Database.BeginTransactionAsync(cancellationToken))
        {
            db.AuditLogs.Add(new AuditLog { Id = Guid.NewGuid(), TenantId = tenantId, ActorId = userId,
                Action = "shared_folder.deleted", TargetType = "folder", TargetId = folderId,
                DetailsJson = JsonSerializer.Serialize(new { mailboxId, folder.Name, messages = messages.Count }),
                CreatedAt = now, UpdatedAt = now });
            db.MessageRecipients.RemoveRange(recipients);
            db.MessageFlags.RemoveRange(flags);
            db.Attachments.RemoveRange(attachments);
            db.Messages.RemoveRange(messages);
            db.ImapFolderSubscriptions.RemoveRange(db.ImapFolderSubscriptions.Where(item => item.TenantId == tenantId
                && item.FolderId == folderId));
            db.Folders.Remove(folder);
            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }
        if (archiveService is not null && contentHashes.Count > 0)
            await archiveService.DeleteBlobsIfUnreferencedAsync(db, contentHashes, cancellationToken);
        return true;
    }

    public async Task<bool> DeleteForCliAsync(Guid folderId, bool dryRun, CancellationToken cancellationToken = default)
    {
        var folder = await db.Folders.FirstOrDefaultAsync(item => item.Id == folderId && item.Role == "custom", cancellationToken);
        if (folder is null) return false;
        var count = await db.Messages.CountAsync(item => item.TenantId == folder.TenantId && item.FolderId == folderId, cancellationToken);
        var hasChildren = await db.Folders.AnyAsync(item => item.TenantId == folder.TenantId && item.ParentId == folderId, cancellationToken);
        if (count != 0 || hasChildren)
            throw new InvalidOperationException(
                $"Folder must be empty and have no child folders (messages={count}, children={hasChildren}).");
        if (dryRun) return true;
        db.ImapFolderSubscriptions.RemoveRange(db.ImapFolderSubscriptions.Where(item => item.TenantId == folder.TenantId
            && item.FolderId == folderId));
        db.Folders.Remove(folder);
        await db.SaveChangesAsync(cancellationToken);
        return true;
    }

    private async Task<uint> AllocateUidValidityAsync(CancellationToken cancellationToken)
    {
        var value = await db.Database.SqlQueryRaw<long>(
            "SELECT nextval('imap_uid_validity_seq') AS \"Value\"").SingleAsync(cancellationToken);
        return checked((uint)value);
    }
}
