using System;
using System.Collections.Generic;
using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;
using Miautrix.Mail.Application.Mail;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Identity;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Web;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Miautrix.Mail.IntegrationTests.Api;

[Trait("Category", "Api")]
public sealed class MailApiTests : IClassFixture<WebApplicationFactory<Miautrix.Mail.Web.Program>>
{
    private readonly WebApplicationFactory<Miautrix.Mail.Web.Program> _factory;

    public MailApiTests(WebApplicationFactory<Miautrix.Mail.Web.Program> factory)
    {
        _factory = factory;
    }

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

    [Fact]
    public async Task When_listing_mailboxes_returns_tenant_mailboxes()
    {
        var tenantId = Guid.NewGuid();
        var userId = Guid.NewGuid();
        var mailboxId = Guid.NewGuid();
        var domainId = Guid.NewGuid();

        await SeedTenantAndMailboxAsync(tenantId, userId, mailboxId, domainId, "user@testdomain.com");

        try
        {
            using var client = _factory.CreateClient();
            using var request = new HttpRequestMessage(HttpMethod.Get, "/api/v1/mailboxes");
            global::Miautrix.Mail.IntegrationTests.TestSessionHelper.Attach(request, tenantId, userId);

            var response = await client.SendAsync(request);
            var body = await response.Content.ReadAsStringAsync();

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);

            using var json = JsonDocument.Parse(body);
            var data = json.RootElement.GetProperty("data");
            Assert.True(data.GetArrayLength() > 0);
            Assert.Equal("user@testdomain.com", data[0].GetProperty("address").GetString());
        }
        finally
        {
            await CleanupTenantAsync(tenantId);
        }
    }

    [Fact]
    public async Task When_get_mailbox_folders_returns_folders_and_provisions_defaults()
    {
        var tenantId = Guid.NewGuid();
        var userId = Guid.NewGuid();
        var mailboxId = Guid.NewGuid();
        var domainId = Guid.NewGuid();

        await SeedTenantAndMailboxAsync(tenantId, userId, mailboxId, domainId, "inbox-test@testdomain.com");

        try
        {
            using var client = _factory.CreateClient();
            using var request = new HttpRequestMessage(HttpMethod.Get, $"/api/v1/mailboxes/{mailboxId}/folders");
            global::Miautrix.Mail.IntegrationTests.TestSessionHelper.Attach(request, tenantId, userId);

            var response = await client.SendAsync(request);
            var body = await response.Content.ReadAsStringAsync();

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);

            using var json = JsonDocument.Parse(body);
            var data = json.RootElement.GetProperty("data");
            Assert.True(data.GetArrayLength() >= 5); // inbox, sent, drafts, trash, junk, archive
        }
        finally
        {
            await CleanupTenantAsync(tenantId);
        }
    }

    [Fact]
    public async Task Personal_folders_are_nested_listed_and_refused_on_shared_mailboxes()
    {
        var tenantId = Guid.NewGuid();
        var userId = Guid.NewGuid();
        var mailboxId = Guid.NewGuid();
        var sharedMailboxId = Guid.NewGuid();
        var domainId = Guid.NewGuid();
        await SeedTenantAndMailboxAsync(tenantId, userId, mailboxId, domainId, "folders-test@testdomain.com");
        var legacySharedFolderId = Guid.NewGuid();
        await using (var context = CreateContext())
        {
            var roleId = await context.Memberships.Where(membership => membership.TenantId == tenantId && membership.UserId == userId).Select(membership => membership.RoleId).SingleAsync();
            var updatePermission = new Permission { Id = Guid.NewGuid(), TenantId = tenantId, Code = "mailbox.update", Name = "Update mailbox", CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow };
            context.Permissions.Add(updatePermission);
            context.RolePermissions.Add(new RolePermission { Id = Guid.NewGuid(), TenantId = tenantId, RoleId = roleId, PermissionId = updatePermission.Id, CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow });
            context.Mailboxes.Add(new Mailbox { Id = sharedMailboxId, TenantId = tenantId, DomainId = domainId, Address = "shared-folders@testdomain.com", Name = "Shared", Kind = "shared", CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow });
            context.MailboxDelegates.Add(new MailboxDelegate { Id = Guid.NewGuid(), TenantId = tenantId, MailboxId = sharedMailboxId, UserId = userId, AccessLevel = "write", CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow });
            context.Folders.Add(new Folder { Id = legacySharedFolderId, TenantId = tenantId, MailboxId = sharedMailboxId, Name = "Legacy", Role = "custom", CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow });
            await context.SaveChangesAsync();
        }

        try
        {
            using var client = _factory.CreateClient();
            using (var provision = new HttpRequestMessage(HttpMethod.Get, $"/api/v1/mailboxes/{mailboxId}/folders"))
            {
                global::Miautrix.Mail.IntegrationTests.TestSessionHelper.Attach(provision, tenantId, userId);
                using var provisionResponse = await client.SendAsync(provision);
                Assert.Equal(HttpStatusCode.OK, provisionResponse.StatusCode);
            }
            async Task<HttpResponseMessage> Create(Guid targetMailboxId, string name, Guid? parent = null)
            {
                var request = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/mailboxes/{targetMailboxId}/folders")
                {
                    Content = new StringContent(JsonSerializer.Serialize(new { name, parent_id = parent }), Encoding.UTF8, "application/json")
                };
                request.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());
                global::Miautrix.Mail.IntegrationTests.TestSessionHelper.Attach(request, tenantId, userId);
                return await client.SendAsync(request);
            }

            using var rootResponse = await Create(mailboxId, "Projects");
            var rootBody = await rootResponse.Content.ReadAsStringAsync();
            Assert.True(rootResponse.StatusCode == HttpStatusCode.OK, rootBody);
            using var rootJson = JsonDocument.Parse(rootBody);
            var rootId = rootJson.RootElement.GetProperty("data").GetProperty("id").GetGuid();

            var sharedMessageId = Guid.NewGuid();
            await using (var seedSharedMessage = CreateContext())
            {
                seedSharedMessage.Messages.Add(new Message
                {
                    Id = sharedMessageId, TenantId = tenantId, MailboxId = sharedMailboxId,
                    FolderId = legacySharedFolderId, Sender = "sender@example.test",
                    Recipient = "shared-folders@testdomain.com", Subject = "Move from shared",
                    Date = DateTimeOffset.UtcNow, ContentHash = Guid.NewGuid().ToString("N"),
                    StoragePath = "test/shared-move", SizeBytes = 1, Uid = 11,
                    CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow
                });
                await seedSharedMessage.SaveChangesAsync();
            }
            using (var moveFromShared = new HttpRequestMessage(HttpMethod.Post,
                $"/api/v1/mailboxes/{sharedMailboxId}/messages/{sharedMessageId}/move-to-mailbox")
            {
                Content = new StringContent(JsonSerializer.Serialize(new
                {
                    target_mailbox_id = mailboxId,
                    target_folder_id = rootId
                }), Encoding.UTF8, "application/json")
            })
            {
                moveFromShared.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());
                global::Miautrix.Mail.IntegrationTests.TestSessionHelper.Attach(moveFromShared, tenantId, userId);
                using var moveResponse = await client.SendAsync(moveFromShared);
                Assert.Equal(HttpStatusCode.OK, moveResponse.StatusCode);
            }

            using var nestedResponse = await Create(mailboxId, "Nested", rootId);
            Assert.Equal(HttpStatusCode.OK, nestedResponse.StatusCode);
            using var nestedJson = JsonDocument.Parse(await nestedResponse.Content.ReadAsStringAsync());
            var nestedId = nestedJson.RootElement.GetProperty("data").GetProperty("id").GetGuid();
            Assert.Equal(rootId, nestedJson.RootElement.GetProperty("data").GetProperty("parent_id").GetGuid());

            using (var renameRequest = new HttpRequestMessage(HttpMethod.Patch, $"/api/v1/mailboxes/{mailboxId}/folders/{nestedId}/name")
            {
                Content = new StringContent(JsonSerializer.Serialize(new { name = "RenamedNested" }), Encoding.UTF8, "application/json")
            })
            {
                renameRequest.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());
                global::Miautrix.Mail.IntegrationTests.TestSessionHelper.Attach(renameRequest, tenantId, userId);
                using var renameResponse = await client.SendAsync(renameRequest);
                Assert.Equal(HttpStatusCode.OK, renameResponse.StatusCode);
            }

            using (var moveRequest = new HttpRequestMessage(HttpMethod.Patch, $"/api/v1/mailboxes/{mailboxId}/folders/{nestedId}/parent")
            {
                Content = new StringContent(JsonSerializer.Serialize(new { parent_id = (Guid?)null }), Encoding.UTF8, "application/json")
            })
            {
                moveRequest.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());
                global::Miautrix.Mail.IntegrationTests.TestSessionHelper.Attach(moveRequest, tenantId, userId);
                using var moveResponse = await client.SendAsync(moveRequest);
                Assert.Equal(HttpStatusCode.OK, moveResponse.StatusCode);
            }

            var emptyFolderResponse = await Create(mailboxId, "EmptyDelete");
            using (emptyFolderResponse)
            {
                using var emptyJson = JsonDocument.Parse(await emptyFolderResponse.Content.ReadAsStringAsync());
                var emptyId = emptyJson.RootElement.GetProperty("data").GetProperty("id").GetGuid();
                using var deleteRequest = new HttpRequestMessage(HttpMethod.Delete, $"/api/v1/mailboxes/{mailboxId}/folders/{emptyId}");
                deleteRequest.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());
                global::Miautrix.Mail.IntegrationTests.TestSessionHelper.Attach(deleteRequest, tenantId, userId);
                using var deleteResponse = await client.SendAsync(deleteRequest);
                Assert.Equal(HttpStatusCode.NoContent, deleteResponse.StatusCode);
            }

            var populatedFolderResponse = await Create(mailboxId, "DeleteWithMessages");
            using (populatedFolderResponse)
            {
                using var populatedJson = JsonDocument.Parse(await populatedFolderResponse.Content.ReadAsStringAsync());
                var populatedId = populatedJson.RootElement.GetProperty("data").GetProperty("id").GetGuid();
                var messageId = Guid.NewGuid();
                Guid inboxId;
                await using (var seed = CreateContext())
                {
                    inboxId = await seed.Folders.Where(folder => folder.TenantId == tenantId && folder.MailboxId == mailboxId && folder.Role == "inbox")
                        .Select(folder => folder.Id).SingleAsync();
                    seed.Messages.Add(new Message
                    {
                        Id = messageId, TenantId = tenantId, MailboxId = mailboxId, FolderId = inboxId,
                        Sender = "sender@example.test", Recipient = "folders-test@testdomain.com", Subject = "Folder delete",
                        Date = DateTimeOffset.UtcNow, ContentHash = Guid.NewGuid().ToString("N"), StoragePath = "test/folder-delete",
                        SizeBytes = 1, Uid = 1, CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow
                    });
                    await seed.SaveChangesAsync();
                }
                using (var moveMessage = new HttpRequestMessage(HttpMethod.Post,
                    $"/api/v1/mailboxes/{mailboxId}/messages/{messageId}/move")
                {
                    Content = new StringContent(JsonSerializer.Serialize(new { target_folder_id = populatedId }),
                        Encoding.UTF8, "application/json")
                })
                {
                    moveMessage.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());
                    global::Miautrix.Mail.IntegrationTests.TestSessionHelper.Attach(moveMessage, tenantId, userId);
                    using var moveResponse = await client.SendAsync(moveMessage);
                    Assert.Equal(HttpStatusCode.OK, moveResponse.StatusCode);
                }
                using var deleteRequest = new HttpRequestMessage(HttpMethod.Delete, $"/api/v1/mailboxes/{mailboxId}/folders/{populatedId}");
                deleteRequest.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());
                global::Miautrix.Mail.IntegrationTests.TestSessionHelper.Attach(deleteRequest, tenantId, userId);
                using var deleteResponse = await client.SendAsync(deleteRequest);
                Assert.Equal(HttpStatusCode.NoContent, deleteResponse.StatusCode);
            }

            using var duplicateResponse = await Create(mailboxId, "Projects");
            Assert.Equal(HttpStatusCode.BadRequest, duplicateResponse.StatusCode);

            using var sharedResponse = await Create(sharedMailboxId, "Blocked");
            Assert.Equal(HttpStatusCode.BadRequest, sharedResponse.StatusCode);
            Assert.Contains("Personal folders can only be created in your own mailbox", await sharedResponse.Content.ReadAsStringAsync());

            using var parentRequest = new HttpRequestMessage(HttpMethod.Patch, $"/api/v1/mailboxes/{sharedMailboxId}/folders/{legacySharedFolderId}/parent")
            {
                Content = new StringContent(JsonSerializer.Serialize(new { parent_id = (Guid?)null }), Encoding.UTF8, "application/json")
            };
            parentRequest.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());
            global::Miautrix.Mail.IntegrationTests.TestSessionHelper.Attach(parentRequest, tenantId, userId);
            using var parentResponse = await client.SendAsync(parentRequest);
            Assert.Equal(HttpStatusCode.BadRequest, parentResponse.StatusCode);

            using var sharedDelete = new HttpRequestMessage(HttpMethod.Delete, $"/api/v1/mailboxes/{sharedMailboxId}/folders/{legacySharedFolderId}");
            sharedDelete.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());
            global::Miautrix.Mail.IntegrationTests.TestSessionHelper.Attach(sharedDelete, tenantId, userId);
            using var sharedDeleteResponse = await client.SendAsync(sharedDelete);
            Assert.Equal(HttpStatusCode.BadRequest, sharedDeleteResponse.StatusCode);

            using var listRequest = new HttpRequestMessage(HttpMethod.Get, $"/api/v1/mailboxes/{mailboxId}/folders");
            global::Miautrix.Mail.IntegrationTests.TestSessionHelper.Attach(listRequest, tenantId, userId);
            using var listResponse = await client.SendAsync(listRequest);
            Assert.Equal(HttpStatusCode.OK, listResponse.StatusCode);
            using var listJson = JsonDocument.Parse(await listResponse.Content.ReadAsStringAsync());
            var foldersAfterReload = listJson.RootElement.GetProperty("data").EnumerateArray().ToArray();
            Assert.Contains(foldersAfterReload, item => item.GetProperty("id").GetGuid() == rootId);
            var reloadedNested = Assert.Single(foldersAfterReload, item => item.GetProperty("id").GetGuid() == nestedId);
            Assert.Equal("RenamedNested", reloadedNested.GetProperty("name").GetString());
            Assert.True(!reloadedNested.TryGetProperty("parent_id", out var parentId)
                || parentId.ValueKind == JsonValueKind.Null);
        }
        finally
        {
            await CleanupTenantAsync(tenantId);
        }
    }

    [Fact]
    public async Task When_sending_message_stores_message_and_enqueues_outbound()
    {
        var tenantId = Guid.NewGuid();
        var userId = Guid.NewGuid();
        var mailboxId = Guid.NewGuid();
        var domainId = Guid.NewGuid();

        await SeedTenantAndMailboxAsync(tenantId, userId, mailboxId, domainId, "sender@testdomain.com");

        try
        {
            using var client = _factory.CreateClient();
            using (var provisionRequest = new HttpRequestMessage(HttpMethod.Get, $"/api/v1/mailboxes/{mailboxId}/folders"))
            {
                global::Miautrix.Mail.IntegrationTests.TestSessionHelper.Attach(provisionRequest, tenantId, userId);
                using var provisionResponse = await client.SendAsync(provisionRequest);
                Assert.Equal(HttpStatusCode.OK, provisionResponse.StatusCode);
            }
            var sendPayload = new
            {
                from = "sender@testdomain.com",
                to = new[] { "comarcat@gmail.com" },
                subject = "Test Live Email Message",
                body_text = "Hello from Miautrix Mail Server automated test!"
            };

            using var request = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/mailboxes/{mailboxId}/messages/send")
            {
                Content = new StringContent(JsonSerializer.Serialize(sendPayload), Encoding.UTF8, "application/json")
            };
            request.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());
            global::Miautrix.Mail.IntegrationTests.TestSessionHelper.Attach(request, tenantId, userId);

            var response = await client.SendAsync(request);
            var body = await response.Content.ReadAsStringAsync();

            if (response.StatusCode != HttpStatusCode.OK)
            {
                throw new Exception($"Send failed: {response.StatusCode} - {body}");
            }

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);

            using var json = JsonDocument.Parse(body);
            var data = json.RootElement.GetProperty("data");
            Assert.True(data.GetProperty("success").GetBoolean());
            Assert.True(data.TryGetProperty("message_id", out var msgId));
            Assert.NotNull(msgId.GetString());

            // Check messages listing
            using var listRequest = new HttpRequestMessage(HttpMethod.Get, $"/api/v1/mailboxes/{mailboxId}/messages?folder_role=sent");
            global::Miautrix.Mail.IntegrationTests.TestSessionHelper.Attach(listRequest, tenantId, userId);

            var listResponse = await client.SendAsync(listRequest);
            var listBody = await listResponse.Content.ReadAsStringAsync();
            Assert.Equal(HttpStatusCode.OK, listResponse.StatusCode);

            using var listJson = JsonDocument.Parse(listBody);
            var items = listJson.RootElement.GetProperty("data");
            Assert.True(items.GetArrayLength() > 0);
            Assert.Equal("Test Live Email Message", items[0].GetProperty("subject").GetString());
        }
        finally
        {
            await CleanupTenantAsync(tenantId);
        }
    }

    private static async Task SeedTenantAndMailboxAsync(
        Guid tenantId,
        Guid userId,
        Guid mailboxId,
        Guid domainId,
        string email)
    {
        await using var context = CreateContext();

        context.Tenants.Add(new Tenant
        {
            Id = tenantId,
            Slug = $"tenant-{Guid.NewGuid():N}",
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        });

        context.Users.Add(new User
        {
            Id = userId,
            TenantId = tenantId,
            Email = email,
            Name = "Test Mail User",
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
            UsedBytes = 0,
            IsActive = true,
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        });

        // Add mailbox.read permission
        var roleId = Guid.NewGuid();
        var permissionId = Guid.NewGuid();

        context.Roles.Add(new Role
        {
            Id = roleId,
            TenantId = tenantId,
            Code = "mail_user",
            Name = "Mail User",
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        });

        context.Permissions.Add(new Permission
        {
            Id = permissionId,
            TenantId = tenantId,
            Code = "mailbox.read",
            Name = "View Mailboxes",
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

        await context.SmtpQueue.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
        await context.Attachments.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
        await context.MessageRecipients.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
        await context.Messages.Where(x => x.TenantId == tenantId).ExecuteDeleteAsync();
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
