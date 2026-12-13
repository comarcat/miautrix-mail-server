using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Miautrix.Mail.Persistence.Migrations;

/// <inheritdoc />
public partial class V26_DeviceCredentialsExpand : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            CREATE TABLE IF NOT EXISTS device_credentials (
                id uuid PRIMARY KEY,
                tenant_id uuid NOT NULL,
                user_id uuid NOT NULL,
                name text NOT NULL,
                token_hash text NOT NULL,
                created_at timestamptz NOT NULL,
                last_used_at timestamptz NULL,
                revoked_at timestamptz NULL);
            CREATE INDEX IF NOT EXISTS idx_device_credentials_user_active ON device_credentials (tenant_id, user_id, revoked_at);
            CREATE UNIQUE INDEX IF NOT EXISTS uq_device_credentials_tenant_token_hash ON device_credentials (tenant_id, token_hash);
            INSERT INTO permissions (id, tenant_id, code, name, created_at, updated_at)
            SELECT gen_random_uuid(), t.id, 'user.device.revoke', 'user.device.revoke', now(), now()
            FROM tenants t WHERE NOT EXISTS (SELECT 1 FROM permissions p WHERE p.tenant_id=t.id AND p.code='user.device.revoke');
            INSERT INTO role_permissions (id, tenant_id, role_id, permission_id, created_at, updated_at)
            SELECT gen_random_uuid(), r.tenant_id, r.id, p.id, now(), now()
            FROM roles r JOIN permissions p ON p.tenant_id=r.tenant_id AND p.code='user.device.revoke'
            WHERE r.code IN ('owner','admin') AND NOT EXISTS (SELECT 1 FROM role_permissions rp WHERE rp.tenant_id=r.tenant_id AND rp.role_id=r.id AND rp.permission_id=p.id);
            """);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        // Forward-only expansion; device credentials must not be deleted by rollback.
    }
}

