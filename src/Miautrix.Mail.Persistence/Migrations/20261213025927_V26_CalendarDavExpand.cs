using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Miautrix.Mail.Persistence.Migrations;

public sealed partial class V26_CalendarDavExpand : Migration
{
    public const string UpSql = """
        ALTER TABLE calendar_events ADD COLUMN IF NOT EXISTS uid text;
        ALTER TABLE calendar_events ADD COLUMN IF NOT EXISTS etag text;
        ALTER TABLE calendar_events ADD COLUMN IF NOT EXISTS ical_raw text;
        ALTER TABLE calendar_events ADD COLUMN IF NOT EXISTS recurrence_id timestamptz;
        ALTER TABLE calendar_events ADD COLUMN IF NOT EXISTS parent_event_id uuid;
        ALTER TABLE calendar_events ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
        UPDATE calendar_events SET uid = id::text || '@miautrix.mail' WHERE uid IS NULL;
        UPDATE calendar_events SET etag = '"' || md5(id::text || clock_timestamp()::text) || '"' WHERE etag IS NULL;
        ALTER TABLE calendar_events ALTER COLUMN etag SET DEFAULT ('"' || md5(random()::text || clock_timestamp()::text) || '"');
        CREATE OR REPLACE FUNCTION fn_calendar_events_default_uid()
        RETURNS trigger
        LANGUAGE plpgsql
        AS $$
        BEGIN
            IF NEW.uid IS NULL THEN
                NEW.uid := NEW.id::text || '@miautrix.mail';
            END IF;
            RETURN NEW;
        END;
        $$;
        DROP TRIGGER IF EXISTS trg_calendar_events_default_uid ON calendar_events;
        CREATE TRIGGER trg_calendar_events_default_uid
            BEFORE INSERT ON calendar_events
            FOR EACH ROW
            EXECUTE FUNCTION fn_calendar_events_default_uid();
        UPDATE calendar_events mirror
        SET uid = organizer.uid
        FROM calendar_event_attendees attendee
        JOIN calendar_events organizer ON organizer.tenant_id = attendee.tenant_id AND organizer.id = attendee.event_id
        WHERE mirror.tenant_id = attendee.tenant_id
          AND mirror.id = attendee.mirrored_event_id
          AND mirror.uid IS DISTINCT FROM organizer.uid;
        ALTER TABLE calendar_events ALTER COLUMN uid SET NOT NULL;
        ALTER TABLE calendar_events ALTER COLUMN etag SET NOT NULL;
        CREATE UNIQUE INDEX IF NOT EXISTS uq_calendar_events_tenant_user_uid ON calendar_events(tenant_id,user_id,uid);
        CREATE INDEX IF NOT EXISTS idx_calendar_events_tenant_user_parent_recurrence ON calendar_events(tenant_id,user_id,parent_event_id,recurrence_id);
        CREATE INDEX IF NOT EXISTS "IX_calendar_events_parent_event_id" ON calendar_events(parent_event_id);
        CREATE INDEX IF NOT EXISTS idx_calendar_events_tenant_user_deleted ON calendar_events(tenant_id,user_id,deleted_at) WHERE deleted_at IS NOT NULL;
        DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='fk_calendar_events_parent_event_id') THEN ALTER TABLE calendar_events ADD CONSTRAINT fk_calendar_events_parent_event_id FOREIGN KEY(parent_event_id) REFERENCES calendar_events(id) ON DELETE RESTRICT; END IF; END $$;
        CREATE TABLE IF NOT EXISTS calendar_changes(id bigserial PRIMARY KEY, tenant_id uuid NOT NULL, owner_user_id uuid NOT NULL, collection text NOT NULL, uid text NOT NULL, change_type text NOT NULL, changed_at timestamptz NOT NULL);
        CREATE INDEX IF NOT EXISTS idx_calendar_changes_owner_collection_id ON calendar_changes(tenant_id,owner_user_id,collection,id);
        CREATE INDEX IF NOT EXISTS idx_calendar_changes_changed_at ON calendar_changes(changed_at);
        CREATE TABLE IF NOT EXISTS calendar_collection_settings(tenant_id uuid NOT NULL,user_id uuid NOT NULL,collection text NOT NULL,display_name text NULL,color text NULL,updated_at timestamptz NOT NULL,CONSTRAINT pk_calendar_collection_settings PRIMARY KEY(tenant_id,user_id,collection));
        CREATE UNIQUE INDEX IF NOT EXISTS uq_calendar_collection_settings_tenant_user_collection ON calendar_collection_settings(tenant_id,user_id,collection);
        """;

    protected override void Up(MigrationBuilder migrationBuilder) => migrationBuilder.Sql(UpSql);
    protected override void Down(MigrationBuilder migrationBuilder) => migrationBuilder.Sql("""
        DROP TRIGGER IF EXISTS trg_calendar_events_default_uid ON calendar_events;
        DROP FUNCTION IF EXISTS fn_calendar_events_default_uid();
        ALTER TABLE calendar_events DROP CONSTRAINT IF EXISTS fk_calendar_events_parent_event_id;
        DROP TABLE IF EXISTS calendar_changes;
        DROP TABLE IF EXISTS calendar_collection_settings;
        DROP INDEX IF EXISTS idx_calendar_events_tenant_user_deleted;
        DROP INDEX IF EXISTS idx_calendar_events_tenant_user_parent_recurrence;
        DROP INDEX IF EXISTS uq_calendar_events_tenant_user_uid;
        DROP INDEX IF EXISTS "IX_calendar_events_parent_event_id";
        ALTER TABLE calendar_events DROP COLUMN IF EXISTS deleted_at;
        ALTER TABLE calendar_events DROP COLUMN IF EXISTS parent_event_id;
        ALTER TABLE calendar_events DROP COLUMN IF EXISTS recurrence_id;
        ALTER TABLE calendar_events DROP COLUMN IF EXISTS ical_raw;
        ALTER TABLE calendar_events DROP COLUMN IF EXISTS etag;
        ALTER TABLE calendar_events DROP COLUMN IF EXISTS uid;
        """);
}
