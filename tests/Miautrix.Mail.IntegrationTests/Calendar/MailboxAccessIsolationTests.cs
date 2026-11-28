using System.Net;
using System.Net.Http;
using System.Text.Json;
using System.Threading.Tasks;
using Miautrix.Mail.Identity;
using Miautrix.Mail.Web;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Miautrix.Mail.IntegrationTests.Calendar;

[Trait("Category", "Isolation")]
public sealed class MailboxAccessIsolationTests : IClassFixture<WebApplicationFactory<Miautrix.Mail.Web.Program>>
{
    private readonly WebApplicationFactory<Miautrix.Mail.Web.Program> _factory;

    public MailboxAccessIsolationTests(WebApplicationFactory<Miautrix.Mail.Web.Program> factory) => _factory = factory;

    [Theory]
    [InlineData("admin")]
    [InlineData("owner")]
    public async Task Admin_and_owner_roles_cannot_read_another_users_mail_without_delegation(string role)
    {
        var tenantId = System.Guid.NewGuid();
        var caller = CalendarTestHelpers.NewUser();
        var other = CalendarTestHelpers.NewUser();
        await CalendarTestHelpers.SeedTenantAsync(tenantId, role, new[] { caller, other });

        try
        {
            await CalendarTestHelpers.SeedMailboxAsync(tenantId, caller.Email);
            var otherMailbox = await CalendarTestHelpers.SeedMailboxAsync(tenantId, other.Email);
            using var client = _factory.CreateClient();
            using var response = await client.SendAsync(CalendarTestHelpers.Request(
                HttpMethod.Get, $"/api/v1/mailboxes/{otherMailbox}/messages", tenantId, caller.Id));
            Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        }
        finally
        {
            await CalendarTestHelpers.CleanupTenantAsync(tenantId);
        }
    }

    [Fact]
    public async Task Member_with_tenant_mailbox_read_sees_only_own_mailbox_and_gets_404_for_other_mail()
    {
        var tenantId = System.Guid.NewGuid();
        var caller = CalendarTestHelpers.NewUser();
        var other = CalendarTestHelpers.NewUser();
        await CalendarTestHelpers.SeedTenantAsync(tenantId, "member", new[] { caller, other });

        try
        {
            var ownMailbox = await CalendarTestHelpers.SeedMailboxAsync(tenantId, caller.Email);
            var otherMailbox = await CalendarTestHelpers.SeedMailboxAsync(tenantId, other.Email);
            using var client = _factory.CreateClient();

            using var listResponse = await client.SendAsync(
                CalendarTestHelpers.Request(HttpMethod.Get, "/api/v1/mailboxes", tenantId, caller.Id));
            await CalendarTestHelpers.AssertStatusAsync(listResponse, HttpStatusCode.OK);
            using var listBody = JsonDocument.Parse(await listResponse.Content.ReadAsStringAsync());
            var data = listBody.RootElement.GetProperty("data");
            Assert.Equal(1, data.GetArrayLength());
            Assert.Equal(ownMailbox, data[0].GetProperty("id").GetGuid());
            Assert.Equal("write", data[0].GetProperty("access_level").GetString());

            using var ownMessages = await client.SendAsync(CalendarTestHelpers.Request(
                HttpMethod.Get, $"/api/v1/mailboxes/{ownMailbox}/messages", tenantId, caller.Id));
            Assert.Equal(HttpStatusCode.OK, ownMessages.StatusCode);

            using var ownCreateFolder = await client.SendAsync(CalendarTestHelpers.Request(
                HttpMethod.Post, $"/api/v1/mailboxes/{ownMailbox}/folders", tenantId, caller.Id,
                new { name = "Personal" }));
            Assert.Equal(HttpStatusCode.OK, ownCreateFolder.StatusCode);

            using var otherMessages = await client.SendAsync(CalendarTestHelpers.Request(
                HttpMethod.Get, $"/api/v1/mailboxes/{otherMailbox}/messages", tenantId, caller.Id));
            Assert.Equal(HttpStatusCode.NotFound, otherMessages.StatusCode);

            using var otherMessage = await client.SendAsync(CalendarTestHelpers.Request(
                HttpMethod.Get, $"/api/v1/mailboxes/{otherMailbox}/messages/{System.Guid.NewGuid()}", tenantId, caller.Id));
            Assert.Equal(HttpStatusCode.NotFound, otherMessage.StatusCode);

            using var otherFolders = await client.SendAsync(CalendarTestHelpers.Request(
                HttpMethod.Get, $"/api/v1/mailboxes/{otherMailbox}/folders", tenantId, caller.Id));
            Assert.Equal(HttpStatusCode.NotFound, otherFolders.StatusCode);

            using var createFolder = await client.SendAsync(CalendarTestHelpers.Request(
                HttpMethod.Post, $"/api/v1/mailboxes/{otherMailbox}/folders", tenantId, caller.Id,
                new { name = "Unauthorized" }));
            Assert.Equal(HttpStatusCode.NotFound, createFolder.StatusCode);

            var messageId = System.Guid.NewGuid();
            using var move = await client.SendAsync(CalendarTestHelpers.Request(
                HttpMethod.Post, $"/api/v1/mailboxes/{otherMailbox}/messages/{messageId}/move", tenantId, caller.Id,
                new { target_folder_id = System.Guid.NewGuid() }));
            Assert.Equal(HttpStatusCode.NotFound, move.StatusCode);

            using var delete = await client.SendAsync(CalendarTestHelpers.Request(
                HttpMethod.Delete, $"/api/v1/mailboxes/{otherMailbox}/messages/{messageId}?permanent=true", tenantId, caller.Id));
            Assert.Equal(HttpStatusCode.NotFound, delete.StatusCode);

            var send = new { from = caller.Email, to = new[] { "person@example.test" }, subject = "test", body_text = "test" };
            using var sendResponse = await client.SendAsync(CalendarTestHelpers.Request(
                HttpMethod.Post, $"/api/v1/mailboxes/{otherMailbox}/messages/send", tenantId, caller.Id,
                send));
            Assert.Equal(HttpStatusCode.NotFound, sendResponse.StatusCode);

            var draft = new { from = caller.Email, to = new[] { "person@example.test" }, subject = "test", body_text = "test" };
            using var saveDraft = await client.SendAsync(CalendarTestHelpers.Request(
                HttpMethod.Post, $"/api/v1/mailboxes/{otherMailbox}/drafts", tenantId, caller.Id,
                draft));
            Assert.Equal(HttpStatusCode.NotFound, saveDraft.StatusCode);

            var events = _factory.Services.GetRequiredService<ISecurityEventSink>().GetEvents();
            Assert.Contains(events, e => e.TenantId == tenantId && e.UserId == caller.Id && e.EventCode == SecurityEventCodes.AuthLoginFailed);
        }
        finally
        {
            await CalendarTestHelpers.CleanupTenantAsync(tenantId);
        }
    }
}
