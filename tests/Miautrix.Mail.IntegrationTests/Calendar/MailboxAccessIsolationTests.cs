using System.Net;
using System.Net.Http;
using System.Text.Json;
using System.Threading.Tasks;
using Miautrix.Mail.Web;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Miautrix.Mail.IntegrationTests.Calendar;

[Trait("Category", "Isolation")]
public sealed class MailboxAccessIsolationTests : IClassFixture<WebApplicationFactory<Miautrix.Mail.Web.Program>>
{
    private readonly WebApplicationFactory<Miautrix.Mail.Web.Program> _factory;

    public MailboxAccessIsolationTests(WebApplicationFactory<Miautrix.Mail.Web.Program> factory) => _factory = factory;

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

            using var otherMessages = await client.SendAsync(CalendarTestHelpers.Request(
                HttpMethod.Get, $"/api/v1/mailboxes/{otherMailbox}/messages", tenantId, caller.Id));
            Assert.Equal(HttpStatusCode.NotFound, otherMessages.StatusCode);
        }
        finally
        {
            await CalendarTestHelpers.CleanupTenantAsync(tenantId);
        }
    }
}
