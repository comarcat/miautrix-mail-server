using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Miautrix.Mail.Persistence.Migrations;

/// <inheritdoc />
public partial class V26_UserMfa : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            CREATE TABLE IF NOT EXISTS user_mfa (
                tenant_id uuid NOT NULL,
                user_id uuid NOT NULL,
                totp_secret_encrypted text NOT NULL,
                enabled_at timestamp with time zone NULL,
                last_used_step bigint NOT NULL DEFAULT -1,
                CONSTRAINT pk_user_mfa PRIMARY KEY (tenant_id, user_id));

            CREATE TABLE IF NOT EXISTS user_mfa_recovery_codes (
                id uuid NOT NULL PRIMARY KEY,
                tenant_id uuid NOT NULL,
                user_id uuid NOT NULL,
                code_hash text NOT NULL,
                used_at timestamp with time zone NULL);

            CREATE INDEX IF NOT EXISTS idx_user_mfa_recovery_codes_tenant_id ON user_mfa_recovery_codes (tenant_id);
            CREATE INDEX IF NOT EXISTS idx_user_mfa_recovery_codes_user_used ON user_mfa_recovery_codes (tenant_id, user_id, used_at);
            """);

        migrationBuilder.Sql("""
                INSERT INTO permissions (id, tenant_id, code, name, created_at, updated_at)
                SELECT gen_random_uuid(), t.id, 'user.mfa.reset', 'user.mfa.reset', now(), now()
                FROM tenants t
                WHERE NOT EXISTS (SELECT 1 FROM permissions p WHERE p.tenant_id = t.id AND p.code = 'user.mfa.reset');

                INSERT INTO role_permissions (id, tenant_id, role_id, permission_id, created_at, updated_at)
                SELECT gen_random_uuid(), r.tenant_id, r.id, p.id, now(), now()
                FROM roles r JOIN permissions p ON p.tenant_id = r.tenant_id AND p.code = 'user.mfa.reset'
                WHERE r.code IN ('owner', 'admin') AND NOT EXISTS (
                    SELECT 1 FROM role_permissions rp WHERE rp.tenant_id = r.tenant_id AND rp.role_id = r.id AND rp.permission_id = p.id);
                """);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        // Forward-only expansion. Removing MFA state would be destructive.
    }
}
