# v2.6 C5 worker report

## Changes

- Implemented CalDAV GET, PUT, DELETE, calendar-query, calendar-multiget, and sync-collection through `ICalDavService` and `ICalendarSyncService`.
- DAV writes use `CalendarService` persistence methods and the centralized `AppDbContext` change log; DAV paths bypass the application API idempotency-key requirement.
- Added ETag precondition handling, typed iCalendar error mapping, 1 MiB request enforcement, query limit responses, sync-token validation/paging, and per-user process-local request limiting.
- Added protocol coverage for DAV/webmail round-trip, ETag 412 behavior, calendar-query, sync initial/incremental deletion and invalid token, mixed multiget, read-only delegated PUT, and 413.
- Added a C5 changelog entry.

## Verification

- `dotnet build Miautrix.Mail.sln -warnaserror`: passed, 0 warnings and 0 errors.
- Focused DAV C5 protocol test on a freshly migrated PostgreSQL database: 1 passed, 0 failed.
- Unit: 341 passed; Security: 9 passed; Protocol: 56 passed.
- Integration: 214 passed, 1 failed. Existing `Api.AdminReportsApiTests.Reports_are_range_filtered_tenant_scoped_and_export_csv_columns` expected 2 and received 1; this test is outside C5.
- `git diff --check`: passed.

## Contract deviation to review

Contract §4 requires a unique `(tenant_id, user_id, uid)` index, while §6 describes separate exception rows for recurring VEVENTs that share the parent's UID. C5 retains the full resource in `ical_raw` and recurrence expansion uses the mapper's parsed exception data; it does not persist duplicate-UID exception rows because those conflict with the unique index. The schema contract needs a decision if separate exception rows are mandatory.

## Commit

`075d0a5` — Implement CalDAV resource operations and sync.
