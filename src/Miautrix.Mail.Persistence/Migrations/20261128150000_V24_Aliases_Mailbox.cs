using Microsoft.EntityFrameworkCore.Migrations;

namespace Miautrix.Mail.Persistence.Migrations;

public sealed partial class V24_Aliases_Mailbox : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder) => migrationBuilder.Sql("""
        ALTER TABLE aliases ADD COLUMN IF NOT EXISTS mailbox_id uuid NULL;
        ALTER TABLE aliases ADD COLUMN IF NOT EXISTS domain_id uuid NULL;
        ALTER TABLE aliases ADD COLUMN IF NOT EXISTS is_enabled boolean NOT NULL DEFAULT true;
        ALTER TABLE aliases ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

        UPDATE aliases a SET mailbox_id=m.id
          FROM mailboxes m
         WHERE a.mailbox_id IS NULL AND a.tenant_id=m.tenant_id
           AND lower(a.target_address)=lower(m.address);
        UPDATE aliases a SET domain_id=d.id
          FROM domains d
         WHERE a.domain_id IS NULL AND a.tenant_id=d.tenant_id
           AND lower(split_part(a.address, '@', 2))=lower(d.name);
        UPDATE aliases SET is_enabled=false WHERE mailbox_id IS NULL;

        DO $$ DECLARE missing_count integer; BEGIN
          SELECT count(*) INTO missing_count FROM aliases WHERE mailbox_id IS NULL;
          IF missing_count > 0 THEN RAISE NOTICE 'V24_Aliases_Mailbox: % legacy aliases have no matching mailbox; retained disabled', missing_count; END IF;
        END $$;

        DO $$ BEGIN
          IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='FK_aliases_mailboxes_mailbox_id') THEN
            ALTER TABLE aliases ADD CONSTRAINT "FK_aliases_mailboxes_mailbox_id" FOREIGN KEY (mailbox_id) REFERENCES mailboxes(id) ON DELETE RESTRICT;
          END IF;
          IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='FK_aliases_domains_domain_id') THEN
            ALTER TABLE aliases ADD CONSTRAINT "FK_aliases_domains_domain_id" FOREIGN KEY (domain_id) REFERENCES domains(id) ON DELETE RESTRICT;
          END IF;
        END $$;

        DO $$ DECLARE resolved_count integer; BEGIN
          WITH ranked_aliases AS (
            SELECT id,
                   row_number() OVER (PARTITION BY lower(address) ORDER BY created_at, id) AS address_rank,
                   count(*) OVER (PARTITION BY lower(address)) AS address_count
              FROM aliases
          ), resolved AS (
            UPDATE aliases a
               SET is_enabled = (ranked.address_rank = 1)
              FROM ranked_aliases ranked
             WHERE a.id = ranked.id
               AND ranked.address_count > 1
               AND a.is_enabled IS DISTINCT FROM (ranked.address_rank = 1)
            RETURNING a.id
          )
          SELECT count(*) INTO resolved_count FROM resolved;
          RAISE NOTICE 'V24_Aliases_Mailbox: resolved % duplicate alias rows; retained earliest address rows enabled', resolved_count;
        END $$;

        CREATE UNIQUE INDEX IF NOT EXISTS ix_aliases_address_lower
          ON aliases (lower(address)) WHERE is_enabled;

        DO $$ DECLARE t record; p record; r record; grant_id uuid; inserted_count integer; BEGIN
          FOR t IN SELECT id FROM tenants LOOP
            FOR p IN SELECT code FROM (VALUES ('alias.view'), ('alias.manage')) v(code) LOOP
              INSERT INTO permissions(id, tenant_id, code, name, created_at, updated_at)
              SELECT gen_random_uuid(), t.id, p.code, p.code, now(), now()
              WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE tenant_id=t.id AND code=p.code);
              GET DIAGNOSTICS inserted_count = ROW_COUNT;
              SELECT id INTO STRICT grant_id FROM permissions WHERE tenant_id=t.id AND code=p.code LIMIT 1;
              IF inserted_count > 0 THEN
                INSERT INTO audit_logs(id, tenant_id, actor_id, action, target_type, target_id, details_json, created_at, updated_at)
                VALUES (gen_random_uuid(), t.id, NULL, 'permission.catalogue.seeded', 'permission', grant_id,
                  json_build_object('permission', p.code)::text, now(), now());
              END IF;
              FOR r IN SELECT id FROM roles WHERE tenant_id=t.id AND code IN ('owner','admin') LOOP
                IF NOT EXISTS (SELECT 1 FROM role_permissions WHERE tenant_id=t.id AND role_id=r.id AND permission_id=grant_id) THEN
                  INSERT INTO role_permissions(id, tenant_id, role_id, permission_id, created_at, updated_at)
                  VALUES (gen_random_uuid(), t.id, r.id, grant_id, now(), now());
                  INSERT INTO audit_logs(id, tenant_id, actor_id, action, target_type, target_id, details_json, created_at, updated_at)
                  VALUES (gen_random_uuid(), t.id, NULL, 'permission.grant.seeded', 'role', r.id,
                    json_build_object('permission', p.code)::text, now(), now());
                END IF;
              END LOOP;
            END LOOP;
          END LOOP;
        END $$;
        """);

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        // Forward-only expand migration.
    }
}
