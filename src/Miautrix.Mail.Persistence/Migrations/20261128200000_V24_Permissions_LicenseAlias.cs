using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Miautrix.Mail.Persistence.Migrations;

/// <summary>
/// v2.4 added the <c>license.manage</c>, <c>alias.view</c> and <c>alias.manage</c> permissions
/// to the seeder catalogue only. Deploys run migrations, not the seeder, so existing tenants
/// never received them and the Licensing and Aliases screens answered 404. This migration
/// creates the missing permissions for every tenant and grants them as the seeder does:
/// the owner gets all three, the admin gets the alias permissions. Idempotent.
/// </summary>
[DbContext(typeof(AppDbContext))]
[Migration("20261128200000_V24_Permissions_LicenseAlias")]
public sealed class V24_Permissions_LicenseAlias : Migration
{
    public const string UpSql = """
        INSERT INTO permissions (id, tenant_id, code, name, created_at, updated_at)
        SELECT gen_random_uuid(), t.id, c.code, c.code, now(), now()
        FROM tenants t
        CROSS JOIN (VALUES ('license.manage'), ('alias.view'), ('alias.manage')) AS c(code)
        WHERE NOT EXISTS (
            SELECT 1 FROM permissions p WHERE p.tenant_id = t.id AND p.code = c.code);

        INSERT INTO role_permissions (id, tenant_id, role_id, permission_id, created_at, updated_at)
        SELECT gen_random_uuid(), r.tenant_id, r.id, p.id, now(), now()
        FROM roles r
        JOIN (VALUES
                ('owner', 'license.manage'),
                ('owner', 'alias.view'),
                ('owner', 'alias.manage'),
                ('admin', 'alias.view'),
                ('admin', 'alias.manage')) AS g(role_code, permission_code)
          ON g.role_code = r.code
        JOIN permissions p ON p.tenant_id = r.tenant_id AND p.code = g.permission_code
        WHERE NOT EXISTS (
            SELECT 1 FROM role_permissions rp
            WHERE rp.tenant_id = r.tenant_id AND rp.role_id = r.id AND rp.permission_id = p.id);
        """;

    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql(UpSql);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        // Forward-only.
    }
}
