using System;
using System.Threading.Tasks;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Identity;
using Miautrix.Mail.Persistence;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Miautrix.Mail.IntegrationTests.Cli;

[Trait("Category", "Cli")]
public sealed class CliTests
{
    private static string GetConnectionString()
    {
        var conn = Environment.GetEnvironmentVariable("MIAUTRIX_DB_CONNECTION");
        if (string.IsNullOrWhiteSpace(conn))
        {
            throw new InvalidOperationException("MIAUTRIX_DB_CONNECTION environment variable is required.");
        }
        return conn;
    }

    private static AppDbContext CreateContext()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseNpgsql(GetConnectionString())
            .Options;

        return new AppDbContext(options);
    }

    private static async Task<int> RunCliWithTestStorageAsync(string[] args)
    {
        var storageDirectory = Path.Combine(Path.GetTempPath(), $"miautrix-cli-test-{Guid.NewGuid():N}");

        try
        {
            return await Miautrix.Mail.Cli.Program.RunAsync(args, storageDirectory);
        }
        finally
        {
            for (var attempt = 0; attempt < 5; attempt++)
            {
                try
                {
                    if (Directory.Exists(storageDirectory))
                    {
                        Directory.Delete(storageDirectory, recursive: true);
                    }
                    break;
                }
                catch (IOException) when (attempt < 4)
                {
                    await Task.Delay(50 * (attempt + 1));
                }
                catch (UnauthorizedAccessException) when (attempt < 4)
                {
                    await Task.Delay(50 * (attempt + 1));
                }
                catch (IOException)
                {
                    break;
                }
                catch (UnauthorizedAccessException)
                {
                    break;
                }
            }
        }
    }

    [Fact]
    public async Task When_authorized_operator_lists_mailboxes_cli_exits_zero()
    {
        var tenantId = Guid.NewGuid();
        var authorizedUserId = Guid.NewGuid();
        var mailboxId = Guid.NewGuid();
        var domainId = Guid.NewGuid();
        var tenantSlug = $"tenant-cli-{Guid.NewGuid():N}";

        await SeedTenantAndUserAsync(tenantId, tenantSlug, authorizedUserId, mailboxId, domainId, "operator@clitest.org", "mailbox.read");

        try
        {
            var exitCode = await RunCliWithTestStorageAsync(new[]
            {
                "mailbox", "list",
                "--tenant", tenantSlug,
                "--user", authorizedUserId.ToString()
            });

            Assert.Equal(0, exitCode);
        }
        finally
        {
            await CleanupTenantAsync(tenantId);
        }
    }

    [Fact]
    public async Task When_unauthorized_user_lists_mailboxes_cli_exits_nonzero()
    {
        var tenantId = Guid.NewGuid();
        var unauthorizedUserId = Guid.NewGuid();
        var mailboxId = Guid.NewGuid();
        var domainId = Guid.NewGuid();
        var tenantSlug = $"tenant-cli-{Guid.NewGuid():N}";

        // Seed user without "mailbox.read" permission (e.g. only audit.read)
        await SeedTenantAndUserAsync(tenantId, tenantSlug, unauthorizedUserId, mailboxId, domainId, "unauth@clitest.org", "audit.read");

        try
        {
            var exitCode = await RunCliWithTestStorageAsync(new[]
            {
                "mailbox", "list",
                "--tenant", tenantSlug,
                "--user", unauthorizedUserId.ToString()
            });

            Assert.NotEqual(0, exitCode);
        }
        finally
        {
            await CleanupTenantAsync(tenantId);
        }
    }

    [Fact]
    public async Task Shared_custom_folder_move_transfers_messages_and_reassigns_target_uids()
    {
        var tenantId = Guid.NewGuid();
        var userId = Guid.NewGuid();
        var userMailboxId = Guid.NewGuid();
        var sharedMailboxId = Guid.NewGuid();
        var domainId = Guid.NewGuid();
        var sourceParentId = Guid.NewGuid();
        var rootFolderId = Guid.NewGuid();
        var childFolderId = Guid.NewGuid();
        uint oldParentValidity;
        uint oldValidity;
        uint oldChildValidity;
        uint targetExistingValidity;
        await SeedTenantAndUserAsync(tenantId, $"tenant-cli-{Guid.NewGuid():N}", userId, userMailboxId, domainId, "folder-move@clitest.org", "mailbox.read");
        await using (var context = CreateContext())
        {
            oldParentValidity = checked((uint)await context.Database.SqlQueryRaw<long>("SELECT nextval('imap_uid_validity_seq') AS \"Value\"").SingleAsync());
            oldValidity = checked((uint)await context.Database.SqlQueryRaw<long>("SELECT nextval('imap_uid_validity_seq') AS \"Value\"").SingleAsync());
            oldChildValidity = checked((uint)await context.Database.SqlQueryRaw<long>("SELECT nextval('imap_uid_validity_seq') AS \"Value\"").SingleAsync());
            targetExistingValidity = checked((uint)await context.Database.SqlQueryRaw<long>("SELECT nextval('imap_uid_validity_seq') AS \"Value\"").SingleAsync());
            context.Mailboxes.Add(new Mailbox { Id = sharedMailboxId, TenantId = tenantId, DomainId = domainId, Address = "shared@clitest.org", Name = "Shared", Kind = "shared", CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow });
            context.Folders.AddRange(
                new Folder { Id = Guid.NewGuid(), TenantId = tenantId, MailboxId = userMailboxId, Name = "INBOX", Role = "inbox", UidValidity = targetExistingValidity },
                new Folder { Id = sourceParentId, TenantId = tenantId, MailboxId = sharedMailboxId, Name = "Container", Role = "custom", UidValidity = oldParentValidity },
                new Folder { Id = rootFolderId, TenantId = tenantId, MailboxId = sharedMailboxId, Name = "Legacy", Role = "custom", ParentId = sourceParentId, UidValidity = oldValidity, UidNext = 3 },
                new Folder { Id = childFolderId, TenantId = tenantId, MailboxId = sharedMailboxId, Name = "Nested", Role = "custom", ParentId = rootFolderId, UidValidity = oldChildValidity, UidNext = 2 });
            context.Messages.AddRange(
                new Message { Id = Guid.NewGuid(), TenantId = tenantId, MailboxId = sharedMailboxId, FolderId = rootFolderId, Sender = "a@example.test", Recipient = "shared@clitest.org", Subject = "one", ContentHash = Guid.NewGuid().ToString("N"), StoragePath = "test/one", SizeBytes = 1, Uid = 10 },
                new Message { Id = Guid.NewGuid(), TenantId = tenantId, MailboxId = sharedMailboxId, FolderId = rootFolderId, Sender = "a@example.test", Recipient = "shared@clitest.org", Subject = "two", ContentHash = Guid.NewGuid().ToString("N"), StoragePath = "test/two", SizeBytes = 1, Uid = 11 },
                new Message { Id = Guid.NewGuid(), TenantId = tenantId, MailboxId = sharedMailboxId, FolderId = childFolderId, Sender = "a@example.test", Recipient = "shared@clitest.org", Subject = "three", ContentHash = Guid.NewGuid().ToString("N"), StoragePath = "test/three", SizeBytes = 1, Uid = 12 });
            await context.SaveChangesAsync();
        }

        try
        {
            Assert.Equal(0, await RunCliWithTestStorageAsync(new[] { "folders", "shared-custom", "move", "--folder", rootFolderId.ToString(), "--to-mailbox", userMailboxId.ToString(), "--dry-run" }));
            await using (var dryRunCheck = CreateContext())
                Assert.Equal(sharedMailboxId, (await dryRunCheck.Folders.SingleAsync(folder => folder.Id == rootFolderId)).MailboxId);

            Assert.Equal(0, await RunCliWithTestStorageAsync(new[] { "folders", "shared-custom", "move", "--folder", rootFolderId.ToString(), "--to-mailbox", userMailboxId.ToString() }));
            await using var verify = CreateContext();
            Assert.Equal(0, await verify.Messages.CountAsync(message => message.TenantId == tenantId && message.MailboxId == sharedMailboxId));
            Assert.Equal(3, await verify.Messages.CountAsync(message => message.TenantId == tenantId && message.MailboxId == userMailboxId));
            Assert.Equal(2, await verify.Folders.CountAsync(folder => folder.TenantId == tenantId && folder.MailboxId == userMailboxId && folder.Role == "custom"));
            Assert.Equal(1, await verify.Folders.CountAsync(folder => folder.TenantId == tenantId && folder.MailboxId == sharedMailboxId && folder.Role == "custom"));
            Assert.Equal(sharedMailboxId, (await verify.Folders.SingleAsync(folder => folder.Id == sourceParentId)).MailboxId);
            var root = await verify.Folders.SingleAsync(folder => folder.Id == rootFolderId);
            Assert.True(root.UidValidity > oldValidity);
            Assert.True(root.UidValidity > targetExistingValidity);
            Assert.Equal(3u, root.UidNext);
            Assert.Null(root.ParentId);
            var rootUids = await verify.Messages.Where(message => message.FolderId == rootFolderId).Select(message => message.Uid).OrderBy(uid => uid).ToListAsync();
            Assert.Equal(new uint[] { 1, 2 }, rootUids);
            var child = await verify.Folders.SingleAsync(folder => folder.Id == childFolderId);
            Assert.Equal(userMailboxId, child.MailboxId);
            Assert.Equal(rootFolderId, child.ParentId);
            Assert.True(child.UidValidity > oldChildValidity);
            Assert.True(child.UidValidity > targetExistingValidity);
            Assert.Equal(2u, child.UidNext);
            Assert.Equal(new uint[] { 1 }, await verify.Messages.Where(message => message.FolderId == childFolderId).Select(message => message.Uid).ToArrayAsync());
        }
        finally { await CleanupTenantAsync(tenantId); }
    }

    [Fact]
    public async Task When_system_info_command_executes_cli_exits_zero()
    {
        var exitCode = await RunCliWithTestStorageAsync(new[] { "system", "info" });
        Assert.Equal(0, exitCode);
    }

    private static async Task SeedTenantAndUserAsync(
        Guid tenantId,
        string tenantSlug,
        Guid userId,
        Guid mailboxId,
        Guid domainId,
        string email,
        string permissionCode)
    {
        await using var context = CreateContext();

        context.Tenants.Add(new Tenant
        {
            Id = tenantId,
            Slug = tenantSlug,
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        });

        context.Users.Add(new User
        {
            Id = userId,
            TenantId = tenantId,
            Email = email,
            Name = "CLI Test User",
            IsActive = true,
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        });

        context.Domains.Add(new Domain.Domain
        {
            Id = domainId,
            TenantId = tenantId,
            Name = email.Split('@')[1],
            IsVerified = true,
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        });

        context.Mailboxes.Add(new Mailbox
        {
            Id = mailboxId,
            TenantId = tenantId,
            DomainId = domainId,
            Address = email,
            QuotaBytes = 10737418240,
            UsedBytes = 1048576,
            IsActive = true,
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        });

        var roleId = Guid.NewGuid();
        var permissionId = Guid.NewGuid();

        context.Roles.Add(new Role
        {
            Id = roleId,
            TenantId = tenantId,
            Code = "cli_role",
            Name = "CLI Role",
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        });

        context.Permissions.Add(new Permission
        {
            Id = permissionId,
            TenantId = tenantId,
            Code = permissionCode,
            Name = permissionCode,
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        });

        context.RolePermissions.Add(new RolePermission
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            RoleId = roleId,
            PermissionId = permissionId,
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        });

        context.Memberships.Add(new Membership
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            UserId = userId,
            RoleId = roleId,
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        });

        await context.SaveChangesAsync();
    }

    private static async Task CleanupTenantAsync(Guid tenantId)
    {
        await using var context = CreateContext();

        await context.MessageRecipients.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
        await context.Messages.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
        await context.ImapFolderSubscriptions.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
        await context.Folders.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
        await context.Mailboxes.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
        await context.Domains.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
        await context.Memberships.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
        await context.RolePermissions.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
        await context.Permissions.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
        await context.Roles.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
        await context.Users.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
        await context.Tenants.Where(x => x.Id == tenantId).ExecuteDeleteAsync();
    }
}
