using System.Net;
using System.Net.Http;
using System.Text.Json;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Identity;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Web;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Miautrix.Mail.IntegrationTests.Calendar;

[Trait("Category", "Contacts")]
public sealed class ContactAuthorizationTests : IClassFixture<WebApplicationFactory<Miautrix.Mail.Web.Program>>
{
    private readonly WebApplicationFactory<Miautrix.Mail.Web.Program> _factory;

    public ContactAuthorizationTests(WebApplicationFactory<Miautrix.Mail.Web.Program> factory) => _factory = factory;

    [Fact]
    public async Task Personal_contacts_are_owned_and_require_active_membership()
    {
        var tenantId = Guid.NewGuid();
        var otherTenantId = Guid.NewGuid();
        var owner = CalendarTestHelpers.NewUser();
        var second = CalendarTestHelpers.NewUser();
        var removed = CalendarTestHelpers.NewUser();
        var outside = CalendarTestHelpers.NewUser();
        await CalendarTestHelpers.SeedTenantAsync(tenantId, "member", new[] { owner, second, removed });
        await CalendarTestHelpers.SeedTenantAsync(otherTenantId, "member", new[] { outside });

        try
        {
            using var client = _factory.CreateClient();
            using var create = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Post, "/api/v1/contacts", tenantId, owner.Id,
                new { name = "Test Contact", email = "contact@example.test", organization = (string?)null, department = (string?)null, phone = (string?)null }));
            await CalendarTestHelpers.AssertStatusAsync(create, HttpStatusCode.Created);
            using var createdData = JsonDocument.Parse(await create.Content.ReadAsStringAsync());
            var id = createdData.RootElement.GetProperty("data").GetProperty("id").GetGuid();

            using var list = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Get, "/api/v1/contacts", tenantId, owner.Id));
            await CalendarTestHelpers.AssertStatusAsync(list, HttpStatusCode.OK);
            using var otherRead = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Put, $"/api/v1/contacts/{id}", tenantId, second.Id,
                new { name = "Intruder", email = "intruder@example.test" }));
            Assert.Equal(HttpStatusCode.NotFound, otherRead.StatusCode);
            using var hiddenFromOtherList = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Get, "/api/v1/contacts", tenantId, second.Id));
            await CalendarTestHelpers.AssertStatusAsync(hiddenFromOtherList, HttpStatusCode.OK);
            using var hiddenData = JsonDocument.Parse(await hiddenFromOtherList.Content.ReadAsStringAsync());
            Assert.DoesNotContain(hiddenData.RootElement.GetProperty("data").EnumerateArray(), entry => entry.GetProperty("id").GetGuid() == id);
            using var otherDelete = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Delete, $"/api/v1/contacts/{id}", tenantId, second.Id));
            Assert.Equal(HttpStatusCode.NotFound, otherDelete.StatusCode);

            using var update = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Put, $"/api/v1/contacts/{id}", tenantId, owner.Id,
                new { name = "Updated Contact", email = "contact@example.test" }));
            await CalendarTestHelpers.AssertStatusAsync(update, HttpStatusCode.OK);

            using var crossTenantUpdate = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Put, $"/api/v1/contacts/{id}", otherTenantId, outside.Id,
                new { name = "Cross Tenant", email = "cross@example.test" }));
            Assert.Equal(HttpStatusCode.NotFound, crossTenantUpdate.StatusCode);
            using var crossTenantDelete = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Delete, $"/api/v1/contacts/{id}", otherTenantId, outside.Id));
            Assert.Equal(HttpStatusCode.NotFound, crossTenantDelete.StatusCode);

            using var delete = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Delete, $"/api/v1/contacts/{id}", tenantId, owner.Id));
            await CalendarTestHelpers.AssertStatusAsync(delete, HttpStatusCode.NoContent);

            using var crossTenant = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Get, "/api/v1/contacts", otherTenantId, owner.Id));
            Assert.Equal(HttpStatusCode.NotFound, crossTenant.StatusCode);
            using (var db = CalendarTestHelpers.CreateContext())
            {
                await db.Users.Where(u => u.TenantId == tenantId && u.Id == second.Id).ExecuteUpdateAsync(s => s.SetProperty(u => u.IsActive, false));
                await db.Memberships.Where(m => m.TenantId == tenantId && m.UserId == removed.Id).ExecuteDeleteAsync();
            }
            using var inactive = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Get, "/api/v1/contacts", tenantId, second.Id));
            Assert.Equal(HttpStatusCode.NotFound, inactive.StatusCode);
            using var removedMembership = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Get, "/api/v1/contacts", tenantId, removed.Id));
            Assert.Equal(HttpStatusCode.NotFound, removedMembership.StatusCode);
            Assert.Contains(_factory.Services.GetRequiredService<ISecurityEventSink>().GetEvents(), e =>
                (e.TenantId == tenantId && (e.UserId == second.Id || e.UserId == removed.Id) || e.TenantId == otherTenantId && e.UserId == owner.Id) &&
                e.EventCode == SecurityEventCodes.AuthPrivilegeEscalation);
        }
        finally
        {
            await CalendarTestHelpers.CleanupTenantAsync(tenantId);
            await CalendarTestHelpers.CleanupTenantAsync(otherTenantId);
        }
    }

    [Fact]
    public async Task Directory_contact_update_requires_owner_or_admin()
    {
        var memberTenant = Guid.NewGuid();
        var ownerTenant = Guid.NewGuid();
        var member = CalendarTestHelpers.NewUser();
        var owner = CalendarTestHelpers.NewUser();
        await CalendarTestHelpers.SeedTenantAsync(memberTenant, "member", new[] { member });
        await CalendarTestHelpers.SeedTenantAsync(ownerTenant, "owner", new[] { owner });

        try
        {
            var memberMailbox = await CalendarTestHelpers.SeedMailboxAsync(memberTenant, member.Email);
            var ownerMailbox = await CalendarTestHelpers.SeedMailboxAsync(ownerTenant, owner.Email);
            using var client = _factory.CreateClient();
            var body = new { name = "Renamed Directory Entry", email = member.Email };
            using var denied = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Put, $"/api/v1/contacts/directory/{memberMailbox}", memberTenant, member.Id, body));
            Assert.Equal(HttpStatusCode.NotFound, denied.StatusCode);
            using var allowed = await client.SendAsync(CalendarTestHelpers.Request(HttpMethod.Put, $"/api/v1/contacts/directory/{ownerMailbox}", ownerTenant, owner.Id,
                new { name = "Renamed Directory Entry", email = owner.Email }));
            await CalendarTestHelpers.AssertStatusAsync(allowed, HttpStatusCode.OK);
        }
        finally
        {
            await CalendarTestHelpers.CleanupTenantAsync(memberTenant);
            await CalendarTestHelpers.CleanupTenantAsync(ownerTenant);
        }
    }
}
