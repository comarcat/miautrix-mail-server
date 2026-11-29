using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Miautrix.Mail.Persistence.Migrations;

/// <inheritdoc />
public partial class V25_Contract_LegacyLicenses : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            DROP TABLE IF EXISTS license_activations;
            DROP TABLE IF EXISTS license_entitlements;
            DROP TABLE IF EXISTS license_usage;
            DROP TABLE IF EXISTS license_events;
            DROP TABLE IF EXISTS licenses;
            """);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
    }
}