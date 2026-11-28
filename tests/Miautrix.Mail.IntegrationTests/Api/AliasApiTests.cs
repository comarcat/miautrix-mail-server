using System;
using System.Net;
using System.Net.Http;
using System.Text.Json;
using System.Threading.Tasks;
using Miautrix.Mail.IntegrationTests.Calendar;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Miautrix.Mail.IntegrationTests.Api;

[Trait("Category", "Aliases")]
public sealed class AliasApiTests : IClassFixture<WebApplicationFactory<Miautrix.Mail.Web.Program>>
{
    private readonly WebApplicationFactory<Miautrix.Mail.Web.Program> _factory;

    public AliasApiTests(WebApplicationFactory<Miautrix.Mail.Web.Program> factory) => _factory = factory;

    [Fact]
    public async Task Admin_alias_api_validates_hosting_clashes_wildcards_and_tenant_boundaries()
    {
        var tenantId = Guid.NewGuid();
        var otherTenantId = Guid.NewGuid();
        var admin = CalendarTestHelpers.NewUser(email: $"admin@{tenantId:N}.test.local");
        var otherAdmin = CalendarTestHelpers.NewUser(email: $"admin@{otherTenantId:N}.test.local");
        await CalendarTestHelpers.SeedTenantAsync(tenantId, "admin", [admin], "alias.view", "alias.manage");
        await CalendarTestHelpers.SeedTenantAsync(otherTenantId, "admin", [otherAdmin], "alias.view", "alias.manage");

        try
        {
            var targetMailboxId = await CalendarTestHelpers.SeedMailboxAsync(tenantId, admin.Email);
            var foreignMailboxId = await CalendarTestHelpers.SeedMailboxAsync(otherTenantId, otherAdmin.Email);
            await using var db = CalendarTestHelpers.CreateContext();
            var domain = await db.Domains.SingleAsync(item => item.TenantId == tenantId);
            var foreignDomain = await db.Domains.SingleAsync(item => item.TenantId == otherTenantId);
            var groupAddress = $"group-{Guid.NewGuid():N}@{domain.Name}";
            await CalendarTestHelpers.SeedGroupAsync(tenantId, groupAddress);

            using var client = _factory.CreateClient();
            async Task<HttpResponseMessage> Create(string address, Guid mailboxId) => await client.SendAsync(
                CalendarTestHelpers.Request(HttpMethod.Post, "/api/v1/admin/aliases", tenantId, admin.Id,
                    new { address, mailbox_id = mailboxId, is_enabled = true }));

            using var created = await Create($"alias-{Guid.NewGuid():N}@{domain.Name}", targetMailboxId);
            Assert.Equal(HttpStatusCode.Created, created.StatusCode);
            var createdData = await CalendarTestHelpers.ReadDataAsync(created);
            var aliasId = createdData.GetProperty("id").GetGuid();
            using var identitiesResponse = await client.SendAsync(CalendarTestHelpers.Request(
                HttpMethod.Get, $"/api/v1/mailboxes/{targetMailboxId}/send-identities", tenantId, admin.Id));
            Assert.Equal(HttpStatusCode.OK, identitiesResponse.StatusCode);
            var identities = await CalendarTestHelpers.ReadDataAsync(identitiesResponse);
            Assert.Contains(identities.EnumerateArray(), identity =>
                identity.GetProperty("address").GetString() == createdData.GetProperty("address").GetString());
            Assert.Contains(identities.EnumerateArray(), identity =>
                identity.GetProperty("address").GetString() == admin.Email);

            using var mailboxClash = await Create(admin.Email, targetMailboxId);
            Assert.Equal(HttpStatusCode.Conflict, mailboxClash.StatusCode);
            using var groupClash = await Create(groupAddress, targetMailboxId);
            Assert.Equal(HttpStatusCode.Conflict, groupClash.StatusCode);
            using var aliasClash = await Create(createdData.GetProperty("address").GetString()!, targetMailboxId);
            Assert.Equal(HttpStatusCode.Conflict, aliasClash.StatusCode);
            var disabledDuplicateId = Guid.NewGuid();
            var disabledDuplicateAddress = createdData.GetProperty("address").GetString()!;
            await using (var aliasSeed = CalendarTestHelpers.CreateContext())
            {
                aliasSeed.Aliases.Add(new Miautrix.Mail.Domain.Alias
                {
                    Id = disabledDuplicateId,
                    TenantId = tenantId,
                    DomainId = domain.Id,
                    MailboxId = targetMailboxId,
                    Address = disabledDuplicateAddress,
                    TargetAddress = admin.Email,
                    IsEnabled = false,
                    CreatedAt = DateTimeOffset.UtcNow,
                    UpdatedAt = DateTimeOffset.UtcNow
                });
                await aliasSeed.SaveChangesAsync();
            }
            using var disabledClash = await Create(disabledDuplicateAddress, targetMailboxId);
            Assert.Equal(HttpStatusCode.Conflict, disabledClash.StatusCode);
            using var enablingDuplicate = await client.SendAsync(CalendarTestHelpers.Request(
                HttpMethod.Put,
                $"/api/v1/admin/aliases/{disabledDuplicateId}",
                tenantId,
                admin.Id,
                new { mailbox_id = targetMailboxId, is_enabled = true }));
            Assert.Equal(HttpStatusCode.Conflict, enablingDuplicate.StatusCode);
            using var wildcard = await Create($"*@{domain.Name}", targetMailboxId);
            Assert.Equal(HttpStatusCode.BadRequest, wildcard.StatusCode);
            using var foreignDomainCreate = await Create($"foreign-{Guid.NewGuid():N}@{foreignDomain.Name}", targetMailboxId);
            Assert.Equal(HttpStatusCode.BadRequest, foreignDomainCreate.StatusCode);
            using var unhostedDomainCreate = await Create($"unhosted-{Guid.NewGuid():N}@unhosted.invalid", targetMailboxId);
            Assert.Equal(HttpStatusCode.BadRequest, unhostedDomainCreate.StatusCode);
            using var crossTenantTarget = await Create($"cross-{Guid.NewGuid():N}@{domain.Name}", foreignMailboxId);
            Assert.Equal(HttpStatusCode.NotFound, crossTenantTarget.StatusCode);
            using var crossTenantAlias = await client.SendAsync(CalendarTestHelpers.Request(
                HttpMethod.Delete, $"/api/v1/admin/aliases/{aliasId}", otherTenantId, otherAdmin.Id));
            Assert.Equal(HttpStatusCode.NotFound, crossTenantAlias.StatusCode);

            var memberTenantId = Guid.NewGuid();
            var member = CalendarTestHelpers.NewUser();
            await CalendarTestHelpers.SeedTenantAsync(memberTenantId, "member", [member]);
            try
            {
                using var denied = await client.SendAsync(CalendarTestHelpers.Request(
                    HttpMethod.Get, "/api/v1/admin/aliases", memberTenantId, member.Id));
                Assert.Equal(HttpStatusCode.NotFound, denied.StatusCode);
            }
            finally
            {
                await CalendarTestHelpers.CleanupTenantAsync(memberTenantId);
            }

            var operatorTenantId = Guid.NewGuid();
            var operatorUser = CalendarTestHelpers.NewUser();
            await CalendarTestHelpers.SeedTenantAsync(operatorTenantId, "operator", [operatorUser]);
            try
            {
                using var denied = await client.SendAsync(CalendarTestHelpers.Request(
                    HttpMethod.Get, "/api/v1/admin/aliases", operatorTenantId, operatorUser.Id));
                Assert.Equal(HttpStatusCode.NotFound, denied.StatusCode);
            }
            finally
            {
                await CalendarTestHelpers.CleanupTenantAsync(operatorTenantId);
            }
        }
        finally
        {
            await CalendarTestHelpers.CleanupTenantAsync(tenantId);
            await CalendarTestHelpers.CleanupTenantAsync(otherTenantId);
        }
    }
}
