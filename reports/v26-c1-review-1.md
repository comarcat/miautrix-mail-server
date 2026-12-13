# C1 review 1 report

## Changes

- Added an EF snapshot and target model for `V26_CalendarDavExpand`, keeping the migration SQL idempotent and EXPAND-only on `Up`.
- Added PostgreSQL tests for empty-database migration, upgrade from `20261129120000_V25_Folders_Origin` with an existing event, UID/ETag backfill, and replaying the migration SQL.
- Added integration coverage for exactly one change row on create/update/delete, ETag changes, tombstones, settings defaults/upsert, cross-user 404, and read-only delegate denial.
- Corrected event creation to use the same GUID for the row ID and `CalendarIcalBuilder.BuildUid(id)`.

## Tombstone query audit

`rg -n "CalendarEvents" src` finds calendar-event access in `CalendarService.cs` and DbSet/stamping declarations in `AppDbContext.cs`. No query intentionally includes tombstones; there is no sync reader in `src` yet.

Every read query in `CalendarService.cs` filters `DeletedAt == null`:

- Line 89: event list.
- Line 126: availability.
- Line 164: availability comparison.
- Line 216: update lookup.
- Line 246: delete lookup.
- Line 265: mirrored event lookup before mirror cleanup.
- Line 281: attendee-list event lookup.
- Line 418: invitation resend event lookup.
- Line 444: proposal acceptance event lookup.
- Line 470: mirrored event lookup during proposal acceptance.
- Line 487: proposal decline event lookup.
- Line 558: event lookup during token-based proposal resolution.
- Line 643: webmail/API RSVP event lookup.
- Line 999: invitation token resolution.
- Line 1022: mirrored event lookup during mirror upsert.
- Line 1055: mirror lookup before mirror cleanup.
- Line 1070: mirror lookup during mirror upsert.

Non-read accesses are event creation at line 197, mirror creation at lines 1033 and 1081, and mirror removals at lines 266 and 1058. `AppDbContext.cs` lines 17–19 stamp added event UIDs/ETags; line 53 is the DbSet declaration.

## Verification

All suites ran with process-only values from `%USERPROFILE%\.miautrix-test.env` and a newly created `miautrix_v26c1_<UTC timestamp>` database; it was dropped and both connection variables cleared afterward.

- `dotnet build Miautrix.Mail.sln -warnaserror`: passed, 0 warnings and 0 errors.
- UnitTests: 327 passed, 0 failed.
- SecurityTests: 9 passed, 0 failed.
- IntegrationTests: 202 passed, 0 failed.
- ProtocolTests: 44 passed, 0 failed.
- Focused `CalendarDavMigrationTests` after adding the parent FK index: 2 passed, 0 failed.
- `dotnet ef migrations has-pending-model-changes`: no model changes pending.

The EF Migration Up adds the parent FK support index with the convention-generated name in addition to the explicitly named contract indexes. The contract's required indexes are present and the raw Up SQL replay is idempotent.
