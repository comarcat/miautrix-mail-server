using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Miautrix.Mail.Persistence.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20261128090000_V24_Access_RoleGrants")]
public sealed class V24_Access_RoleGrants : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            DELETE FROM role_permissions rp
            USING roles r, permissions p
            WHERE rp.role_id = r.id
              AND rp.permission_id = p.id
              AND rp.tenant_id = r.tenant_id
              AND rp.tenant_id = p.tenant_id
              AND r.code IN ('member', 'operator')
              AND p.code IN ('mailbox.read', 'mailbox.update');
            """);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        // Forward-only: removed tenant-wide content grants must not be restored.
    }
}
