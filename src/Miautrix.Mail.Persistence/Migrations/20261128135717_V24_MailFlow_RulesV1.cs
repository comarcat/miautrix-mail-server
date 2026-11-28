using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Miautrix.Mail.Persistence.Migrations;

    /// <inheritdoc />
    public partial class V24_MailFlow_RulesV1 : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "description",
                table: "mail_flow_rules",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "direction",
                table: "mail_flow_rules",
                type: "text",
                nullable: false,
                defaultValue: "inbound");

            migrationBuilder.AddColumn<Guid>(
                name: "domain_id",
                table: "mail_flow_rules",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<long>(
                name: "fire_count",
                table: "mail_flow_rules",
                type: "bigint",
                nullable: false,
                defaultValue: 0L);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "last_fired_at",
                table: "mail_flow_rules",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "match_mode",
                table: "mail_flow_rules",
                type: "text",
                nullable: false,
                defaultValue: "all");

            migrationBuilder.AddColumn<bool>(
                name: "pending_review",
                table: "mail_flow_rules",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<int>(
                name: "schema_version",
                table: "mail_flow_rules",
                type: "integer",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<bool>(
                name: "stop_after_match",
                table: "mail_flow_rules",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<Guid>(
                name: "updated_by",
                table: "mail_flow_rules",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "mail_flow_rule_traces",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false),
                    queue_item_id = table.Column<Guid>(type: "uuid", nullable: false),
                    rule_id = table.Column<Guid>(type: "uuid", nullable: false),
                    actions_json = table.Column<string>(type: "text", nullable: false),
                    fired_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_mail_flow_rule_traces", x => x.id);
                    table.ForeignKey(
                        name: "FK_mail_flow_rule_traces_mail_flow_rules_rule_id",
                        column: x => x.rule_id,
                        principalTable: "mail_flow_rules",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_mail_flow_rule_traces_tenants_tenant_id",
                        column: x => x.tenant_id,
                        principalTable: "tenants",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "idx_mail_flow_rules_tenant_domain_priority",
                table: "mail_flow_rules",
                columns: new[] { "tenant_id", "domain_id", "priority" });

            migrationBuilder.CreateIndex(
                name: "idx_mail_flow_rules_domain_id",
                table: "mail_flow_rules",
                column: "domain_id");

            migrationBuilder.CreateIndex(
                name: "idx_mail_flow_rule_traces_tenant_id",
                table: "mail_flow_rule_traces",
                column: "tenant_id");

            migrationBuilder.CreateIndex(
                name: "idx_mail_flow_rule_traces_tenant_queue_item",
                table: "mail_flow_rule_traces",
                columns: new[] { "tenant_id", "queue_item_id" });

            migrationBuilder.CreateIndex(
                name: "idx_mail_flow_rule_traces_tenant_rule",
                table: "mail_flow_rule_traces",
                columns: new[] { "tenant_id", "rule_id" });

            migrationBuilder.CreateIndex(
                name: "idx_mail_flow_rule_traces_rule_id",
                table: "mail_flow_rule_traces",
                column: "rule_id");

            migrationBuilder.AddForeignKey(
                name: "FK_mail_flow_rules_domains_domain_id",
                table: "mail_flow_rules",
                column: "domain_id",
                principalTable: "domains",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.Sql("""
                UPDATE mail_flow_rules
                SET conditions_json = (
                    SELECT COALESCE(jsonb_agg(
                        CASE
                            WHEN lower(c->>'Field') = 'sender' AND lower(c->>'Operator') = 'endswith'
                                 AND left(c->>'Value', 1) = '@'
                            THEN jsonb_build_object('field','sender_domain','operator','equals','value',substr(c->>'Value',2),'negate',false)
                            ELSE jsonb_build_object(
                                'field', CASE lower(c->>'Field') WHEN 'sender' THEN 'sender_address' WHEN 'recipient' THEN 'recipient_address' WHEN 'hasattachment' THEN 'has_attachment' WHEN 'spamscore' THEN 'spam_score' ELSE lower(c->>'Field') END,
                                'operator', CASE lower(c->>'Operator') WHEN 'startswith' THEN 'starts_with' WHEN 'endswith' THEN 'ends_with' WHEN 'greaterthan' THEN 'greater_than' ELSE lower(c->>'Operator') END,
                                'value', c->'Value', 'negate', false)
                        END), '[]'::jsonb)::text
                    FROM jsonb_array_elements(conditions_json::jsonb) c
                ),
                actions_json = (
                    SELECT COALESCE(jsonb_agg(jsonb_build_object(
                        'type', CASE lower(a->>'ActionType') WHEN 'addheader' THEN 'add_header' WHEN 'prependsubject' THEN 'prepend_subject' WHEN 'stopprocessing' THEN 'stop_processing' ELSE lower(a->>'ActionType') END,
                        'value', a->'Parameter')), '[]'::jsonb)::text
                    FROM jsonb_array_elements(actions_json::jsonb) a
                ),
                schema_version = 1,
                pending_review = (name LIKE 'Block sender domain:%'),
                is_enabled = CASE WHEN name LIKE 'Block sender domain:%' THEN false ELSE is_enabled END,
                updated_at = now()
                WHERE schema_version = 1
                  AND (conditions_json LIKE '%"Field"%' OR actions_json LIKE '%"ActionType"%');
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder) { }
    }
