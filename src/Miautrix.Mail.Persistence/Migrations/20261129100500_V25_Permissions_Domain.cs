using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Miautrix.Mail.Persistence;

namespace Miautrix.Mail.Persistence.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20261129100500_V25_Permissions_Domain")]
public sealed class V25_Permissions_Domain : Migration
{
    public const string UpSql = """
        INSERT INTO permissions (id, tenant_id, code, name, created_at, updated_at)
        SELECT gen_random_uuid(), t.id, c.code, c.code, now(), now()
        FROM tenants t
        CROSS JOIN (VALUES
            ('mailbox.create'), ('mailbox.read'), ('mailbox.update'), ('mailbox.delete'),
            ('queue.retry'), ('queue.view'), ('queue.purge'), ('domain.add'), ('domain.delete'),
            ('domain.verify'), ('domain.view'), ('domain.manage'), ('user.invite'),
            ('user.manage'), ('user.view'), ('audit.read'), ('audit.view'), ('licence.manage'),
            ('license.manage'), ('rule.manage'), ('rule.view'), ('alias.view'), ('alias.manage'),
            ('sieve.edit'), ('antispam.manage'), ('backup.create'), ('backup.restore'),
            ('system.view'), ('system.configure'), ('quarantine.view'), ('quarantine.manage')
        ) AS c(code)
        WHERE NOT EXISTS (
            SELECT 1 FROM permissions p WHERE p.tenant_id = t.id AND p.code = c.code);

        INSERT INTO role_permissions (id, tenant_id, role_id, permission_id, created_at, updated_at)
        SELECT gen_random_uuid(), r.tenant_id, r.id, p.id, now(), now()
        FROM roles r
        JOIN permissions p ON p.tenant_id = r.tenant_id
        WHERE r.code = 'owner'
          AND NOT EXISTS (
              SELECT 1 FROM role_permissions rp
              WHERE rp.tenant_id = r.tenant_id AND rp.role_id = r.id AND rp.permission_id = p.id);

        INSERT INTO role_permissions (id, tenant_id, role_id, permission_id, created_at, updated_at)
        SELECT gen_random_uuid(), r.tenant_id, r.id, p.id, now(), now()
        FROM roles r
        JOIN (VALUES
            ('mailbox.read'), ('mailbox.update'), ('mailbox.create'), ('mailbox.delete'),
            ('user.view'), ('user.invite'), ('user.manage'), ('domain.view'), ('queue.view'),
            ('queue.retry'), ('audit.view'), ('quarantine.view'), ('quarantine.manage'),
            ('rule.view'), ('rule.manage'), ('alias.view'), ('alias.manage'), ('sieve.edit'),
            ('system.view')
        ) AS g(permission_code) ON r.code = 'admin'
        JOIN permissions p ON p.tenant_id = r.tenant_id AND p.code = g.permission_code
        WHERE NOT EXISTS (
            SELECT 1 FROM role_permissions rp
            WHERE rp.tenant_id = r.tenant_id AND rp.role_id = r.id AND rp.permission_id = p.id);
        """;

    protected override void Up(MigrationBuilder migrationBuilder) => migrationBuilder.Sql(UpSql);

    protected override void Down(MigrationBuilder migrationBuilder)
    {
    }
}
