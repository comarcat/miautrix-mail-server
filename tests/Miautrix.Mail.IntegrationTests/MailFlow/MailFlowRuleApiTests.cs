using System.Net;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Web;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;

namespace Miautrix.Mail.IntegrationTests.MailFlow;

public sealed class MailFlowRuleApiTests(WebApplicationFactory<Miautrix.Mail.Web.Program> factory) : IClassFixture<WebApplicationFactory<Miautrix.Mail.Web.Program>>
{
    [Fact]
    public async Task Cross_tenant_rule_id_returns_404()
    {
        var tenantId = Guid.NewGuid();
        var userId = Guid.NewGuid();
        var foreignTenantId = Guid.NewGuid();
        var ruleId = Guid.NewGuid();
        var now = DateTimeOffset.UtcNow;
        await using (var db = CreateContext())
        {
            db.Tenants.AddRange(new Tenant { Id = tenantId, Slug = "rules-api-" + Guid.NewGuid().ToString("N"), CreatedAt = now, UpdatedAt = now },
                new Tenant { Id = foreignTenantId, Slug = "rules-api-foreign-" + Guid.NewGuid().ToString("N"), CreatedAt = now, UpdatedAt = now });
            db.Users.Add(new User { Id = userId, TenantId = tenantId, CreatedAt = now, UpdatedAt = now });
            var roleId = Guid.NewGuid();
            var permissionId = Guid.NewGuid();
            db.Roles.Add(new Role { Id = roleId, TenantId = tenantId, Code = "owner", Name = "owner", CreatedAt = now, UpdatedAt = now });
            db.Permissions.Add(new Permission { Id = permissionId, TenantId = tenantId, Code = "rule.view", Name = "rule.view", CreatedAt = now, UpdatedAt = now });
            db.RolePermissions.Add(new RolePermission { Id = Guid.NewGuid(), TenantId = tenantId, RoleId = roleId, PermissionId = permissionId, CreatedAt = now, UpdatedAt = now });
            db.Memberships.Add(new Membership { Id = Guid.NewGuid(), TenantId = tenantId, UserId = userId, RoleId = roleId, CreatedAt = now, UpdatedAt = now });
            db.MailFlowRules.Add(new MailFlowRule
            {
                Id = ruleId, TenantId = foreignTenantId, Name = "foreign rule", Priority = 1,
                IsEnabled = true, Direction = "inbound", MatchMode = "all", SchemaVersion = 1,
                ConditionsJson = "[{\"field\":\"subject\",\"operator\":\"equals\",\"value\":\"private\"}]",
                ActionsJson = "[{\"type\":\"quarantine\"}]", CreatedAt = now, UpdatedAt = now
            });
            await db.SaveChangesAsync();
        }

        try
        {
            using var client = factory.CreateClient();
            using var request = new HttpRequestMessage(HttpMethod.Get, $"/api/v1/admin/mail/rules/{ruleId}");
            TestSessionHelper.Attach(request, tenantId, userId);
            using var response = await client.SendAsync(request);
            Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        }
        finally
        {
            await using var cleanup = CreateContext();
            await cleanup.Sessions.Where(session => session.TenantId == tenantId).ExecuteDeleteAsync();
            await cleanup.MailFlowRules.Where(rule => rule.TenantId == foreignTenantId).ExecuteDeleteAsync();
            await cleanup.Memberships.Where(membership => membership.TenantId == tenantId).ExecuteDeleteAsync();
            await cleanup.RolePermissions.Where(permission => permission.TenantId == tenantId).ExecuteDeleteAsync();
            await cleanup.Permissions.Where(permission => permission.TenantId == tenantId).ExecuteDeleteAsync();
            await cleanup.Roles.Where(role => role.TenantId == tenantId).ExecuteDeleteAsync();
            await cleanup.Users.Where(user => user.TenantId == tenantId).ExecuteDeleteAsync();
            await cleanup.Tenants.Where(tenant => tenant.Id == tenantId || tenant.Id == foreignTenantId).ExecuteDeleteAsync();
        }
    }

    private static AppDbContext CreateContext()
    {
        var connection = Environment.GetEnvironmentVariable("MIAUTRIX_DB_CONNECTION")
            ?? throw new InvalidOperationException("MIAUTRIX_DB_CONNECTION is required.");
        return new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(connection).Options);
    }
}
