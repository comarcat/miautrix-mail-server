using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Miautrix.Mail.Persistence.Migrations;

public partial class V24_MailFlow_RulesV1 : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder) => migrationBuilder.Sql("""
        ALTER TABLE mail_flow_rules ADD COLUMN IF NOT EXISTS description text NULL;
        ALTER TABLE mail_flow_rules ADD COLUMN IF NOT EXISTS domain_id uuid NULL;
        ALTER TABLE mail_flow_rules ADD COLUMN IF NOT EXISTS direction text NOT NULL DEFAULT 'inbound';
        ALTER TABLE mail_flow_rules ADD COLUMN IF NOT EXISTS match_mode text NOT NULL DEFAULT 'all';
        ALTER TABLE mail_flow_rules ADD COLUMN IF NOT EXISTS schema_version integer NOT NULL DEFAULT 1;
        ALTER TABLE mail_flow_rules ADD COLUMN IF NOT EXISTS stop_after_match boolean NOT NULL DEFAULT false;
        ALTER TABLE mail_flow_rules ADD COLUMN IF NOT EXISTS pending_review boolean NOT NULL DEFAULT false;
        ALTER TABLE mail_flow_rules ADD COLUMN IF NOT EXISTS updated_by uuid NULL;
        ALTER TABLE mail_flow_rules ADD COLUMN IF NOT EXISTS last_fired_at timestamptz NULL;
        ALTER TABLE mail_flow_rules ADD COLUMN IF NOT EXISTS fire_count bigint NOT NULL DEFAULT 0;
        ALTER TABLE smtp_queue ADD COLUMN IF NOT EXISTS source_ip text NULL;

        CREATE TABLE IF NOT EXISTS mail_flow_rule_traces (
            id uuid NOT NULL PRIMARY KEY,
            tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
            queue_item_id uuid NOT NULL,
            rule_id uuid NOT NULL REFERENCES mail_flow_rules(id) ON DELETE RESTRICT,
            actions_json text NOT NULL,
            fired_at timestamptz NOT NULL,
            created_at timestamptz NOT NULL,
            updated_at timestamptz NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_mail_flow_rules_tenant_domain_priority ON mail_flow_rules(tenant_id, domain_id, priority);
        CREATE INDEX IF NOT EXISTS idx_mail_flow_rules_domain_id ON mail_flow_rules(domain_id);
        CREATE INDEX IF NOT EXISTS idx_mail_flow_rule_traces_tenant_id ON mail_flow_rule_traces(tenant_id);
        CREATE INDEX IF NOT EXISTS idx_mail_flow_rule_traces_tenant_queue_item ON mail_flow_rule_traces(tenant_id, queue_item_id);
        CREATE INDEX IF NOT EXISTS idx_mail_flow_rule_traces_tenant_rule ON mail_flow_rule_traces(tenant_id, rule_id);
        CREATE INDEX IF NOT EXISTS idx_mail_flow_rule_traces_rule_id ON mail_flow_rule_traces(rule_id);

        DO $$ BEGIN
            IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FK_mail_flow_rules_domains_domain_id') THEN
                ALTER TABLE mail_flow_rules ADD CONSTRAINT "FK_mail_flow_rules_domains_domain_id"
                    FOREIGN KEY (domain_id) REFERENCES domains(id) ON DELETE RESTRICT;
            END IF;
        END $$;
        DO $$ BEGIN
            IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FK_mail_flow_rule_traces_tenants_tenant_id') THEN
                ALTER TABLE mail_flow_rule_traces ADD CONSTRAINT "FK_mail_flow_rule_traces_tenants_tenant_id"
                    FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE;
            END IF;
            IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FK_mail_flow_rule_traces_mail_flow_rules_rule_id') THEN
                ALTER TABLE mail_flow_rule_traces ADD CONSTRAINT "FK_mail_flow_rule_traces_mail_flow_rules_rule_id"
                    FOREIGN KEY (rule_id) REFERENCES mail_flow_rules(id) ON DELETE RESTRICT;
            END IF;
        END $$;

        -- Convert only rows still carrying the legacy PascalCase shape. Re-running this
        -- migration is safe and never rewrites already converted v1 documents.
        DO $$
        DECLARE r record; old_conditions jsonb; old_actions jsonb; new_conditions jsonb; new_actions jsonb;
        BEGIN
            FOR r IN SELECT id, name, conditions_json, actions_json, is_enabled FROM mail_flow_rules
                     WHERE conditions_json LIKE '%"Field"%' OR actions_json LIKE '%"ActionType"%'
            LOOP
                BEGIN
                    old_conditions := r.conditions_json::jsonb;
                    old_actions := r.actions_json::jsonb;
                    IF jsonb_typeof(old_conditions) <> 'array' OR jsonb_typeof(old_actions) <> 'array' THEN
                        RAISE EXCEPTION 'legacy rule JSON must be arrays';
                    END IF;
                    SELECT COALESCE(jsonb_agg(CASE
                        WHEN lower(c->>'Field') = 'sender' AND lower(c->>'Operator') = 'endswith' AND left(c->>'Value', 1) = '@'
                        THEN jsonb_build_object('field','sender_domain','operator','equals','value',substr(c->>'Value',2),'negate',false)
                        ELSE jsonb_build_object(
                            'field', CASE lower(c->>'Field') WHEN 'sender' THEN 'sender_address' WHEN 'recipient' THEN 'recipient_address'
                                WHEN 'hasattachment' THEN 'has_attachment' WHEN 'spamscore' THEN 'spam_score' ELSE lower(c->>'Field') END,
                            'operator', CASE lower(c->>'Operator') WHEN 'startswith' THEN 'starts_with' WHEN 'endswith' THEN 'ends_with'
                                WHEN 'greaterthan' THEN 'greater_than' ELSE lower(c->>'Operator') END,
                            'value', c->'Value', 'negate', false)
                        END), '[]'::jsonb) INTO new_conditions FROM jsonb_array_elements(old_conditions) c;
                    SELECT COALESCE(jsonb_agg(CASE lower(a->>'ActionType')
                        WHEN 'reject' THEN jsonb_build_object('type','reject','smtp_code',550,'enhanced_code','5.7.1','message',a->>'Parameter')
                        WHEN 'quarantine' THEN jsonb_build_object('type','quarantine')
                        WHEN 'stopprocessing' THEN jsonb_build_object('type','stop_processing')
                        WHEN 'prependsubject' THEN jsonb_build_object('type','prepend_subject','text',a->>'Parameter')
                        WHEN 'redirect' THEN jsonb_build_object('type','redirect','address',a->>'Parameter')
                        WHEN 'addheader' THEN jsonb_build_object('type','add_header','name',split_part(a->>'Parameter',':',1),'value',ltrim(substr(a->>'Parameter', strpos(a->>'Parameter',':')+1)))
                        ELSE jsonb_build_object('type',lower(a->>'ActionType'))
                    END), '[]'::jsonb) INTO new_actions FROM jsonb_array_elements(old_actions) a;
                    UPDATE mail_flow_rules SET conditions_json=new_conditions::text, actions_json=new_actions::text,
                        schema_version=1, pending_review=(r.name LIKE 'Block sender domain:%'),
                        is_enabled=CASE WHEN r.name LIKE 'Block sender domain:%' OR jsonb_array_length(new_conditions)=0 THEN false ELSE r.is_enabled END,
                        updated_at=now() WHERE id=r.id;
                EXCEPTION WHEN others THEN
                    -- Keep malformed source JSON readable, but never allow it to execute.
                    UPDATE mail_flow_rules SET is_enabled=false, pending_review=(r.name LIKE 'Block sender domain:%'), updated_at=now() WHERE id=r.id;
                END;
            END LOOP;
        END $$;
        """);

    protected override void Down(MigrationBuilder migrationBuilder) { }
}
