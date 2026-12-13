using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Miautrix.Mail.Persistence.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20261212120000_V26_CalendarDavExpand")]
public sealed class V26_CalendarDavExpand : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder) => migrationBuilder.Sql("""
        ALTER TABLE calendar_events ADD COLUMN IF NOT EXISTS uid text;
        ALTER TABLE calendar_events ADD COLUMN IF NOT EXISTS etag text;
        ALTER TABLE calendar_events ADD COLUMN IF NOT EXISTS ical_raw text;
        ALTER TABLE calendar_events ADD COLUMN IF NOT EXISTS recurrence_id timestamptz;
        ALTER TABLE calendar_events ADD COLUMN IF NOT EXISTS parent_event_id uuid;
        ALTER TABLE calendar_events ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
        UPDATE calendar_events SET uid = id::text || '@miautrix.mail' WHERE uid IS NULL;
        UPDATE calendar_events SET etag = '"' || md5(id::text || clock_timestamp()::text) || '"' WHERE etag IS NULL;
        ALTER TABLE calendar_events ALTER COLUMN uid SET NOT NULL;
        ALTER TABLE calendar_events ALTER COLUMN etag SET NOT NULL;
        CREATE UNIQUE INDEX IF NOT EXISTS uq_calendar_events_tenant_user_uid ON calendar_events(tenant_id,user_id,uid);
        CREATE INDEX IF NOT EXISTS idx_calendar_events_tenant_user_parent_recurrence ON calendar_events(tenant_id,user_id,parent_event_id,recurrence_id);
        CREATE INDEX IF NOT EXISTS idx_calendar_events_tenant_user_deleted ON calendar_events(tenant_id,user_id,deleted_at) WHERE deleted_at IS NOT NULL;
        DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='fk_calendar_events_parent_event_id') THEN ALTER TABLE calendar_events ADD CONSTRAINT fk_calendar_events_parent_event_id FOREIGN KEY(parent_event_id) REFERENCES calendar_events(id) ON DELETE RESTRICT; END IF; END $$;
        CREATE TABLE IF NOT EXISTS calendar_changes(id bigserial PRIMARY KEY, tenant_id uuid NOT NULL, owner_user_id uuid NOT NULL, collection text NOT NULL, uid text NOT NULL, change_type text NOT NULL, changed_at timestamptz NOT NULL);
        CREATE INDEX IF NOT EXISTS idx_calendar_changes_owner_collection_id ON calendar_changes(tenant_id,owner_user_id,collection,id);
        CREATE INDEX IF NOT EXISTS idx_calendar_changes_changed_at ON calendar_changes(changed_at);
        CREATE TABLE IF NOT EXISTS calendar_collection_settings(tenant_id uuid NOT NULL,user_id uuid NOT NULL,collection text NOT NULL,display_name text NULL,color text NULL,updated_at timestamptz NOT NULL,CONSTRAINT pk_calendar_collection_settings PRIMARY KEY(tenant_id,user_id,collection));
        CREATE UNIQUE INDEX IF NOT EXISTS uq_calendar_collection_settings_tenant_user_collection ON calendar_collection_settings(tenant_id,user_id,collection);
        """);

    protected override void Down(MigrationBuilder migrationBuilder) => throw new NotSupportedException("V26 migrations are forward-only.");
}
