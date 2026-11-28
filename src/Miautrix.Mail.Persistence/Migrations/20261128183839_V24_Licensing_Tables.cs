using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Miautrix.Mail.Persistence.Migrations;

/// <summary>Creates global installation-level licensing state without altering legacy tenant shells.</summary>
public partial class V24_Licensing_Tables : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            CREATE TABLE IF NOT EXISTS installation_licenses (
                id uuid NOT NULL PRIMARY KEY,
                singleton_key integer NOT NULL DEFAULT 1 CONSTRAINT ck_installation_licenses_singleton_key CHECK (singleton_key = 1),
                license_key_encrypted text NULL,
                license_key_hash text NULL,
                masked_key text NULL,
                activation_id uuid NULL,
                install_guid uuid NOT NULL,
                edition text NOT NULL DEFAULT 'Community',
                version_id uuid NULL,
                product_id uuid NULL,
                max_users integer NULL,
                status text NOT NULL DEFAULT 'Community',
                subscription_expiry_utc timestamptz NULL,
                last_checkin_at timestamptz NULL,
                next_checkin_at timestamptz NULL,
                last_result_code text NULL,
                license_file text NULL,
                created_at timestamptz NOT NULL,
                updated_at timestamptz NOT NULL
            );
            CREATE TABLE IF NOT EXISTS installation_license_events (
                id uuid NOT NULL PRIMARY KEY,
                occurred_at timestamptz NOT NULL,
                kind text NOT NULL,
                result_code text NULL,
                message text NOT NULL,
                created_at timestamptz NOT NULL,
                updated_at timestamptz NOT NULL
            );
            CREATE UNIQUE INDEX IF NOT EXISTS uq_installation_licenses_singleton_key ON installation_licenses (singleton_key);
            CREATE INDEX IF NOT EXISTS idx_installation_license_events_occurred_at ON installation_license_events (occurred_at);
            """);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        // Forward-only EXPAND migration. Keep installation data available to rollback binaries.
    }
}
