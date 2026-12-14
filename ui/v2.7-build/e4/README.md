# E4 — Calendar captures

Calendar UI captures from the E4 worktree. The event titles, invitees, and busy blocks in the DEV preview are mock data and are not production fixtures.

- Worktree/branch: `v27-e4-calendar`, based on `1f52ce93779ebb25d0c208284facb9bf67b469c3`.
- Preview: `http://localhost:5178/?e4-preview&e4-view=month` (mobile uses `e4-view=agenda`). Set `miautrix.lang` to `es` or `en` and `miautrix.theme` to `light` or `dark` before loading.
- Matrix: desktop 1280×1024 and mobile 390×884, both languages and themes. Desktop captures the month view; mobile captures the agenda view.
- Extra representative screens: event creation and event details, desktop Spanish light theme.
- DEV preview data is enabled only under `import.meta.env.DEV`.

## Verification

- `pnpm --filter webmail test -- --run`: 51 tests passed across 15 files.
- `pnpm --filter webmail build`: passed.
- `pnpm --filter webmail lint`: passed; no warnings in E4-touched files. Existing warnings remain in `WebmailApiClient.test.ts`, Sieve components, `SanitizedMessageBody.tsx`, and `InboxView.tsx`.
- `git diff --check`: passed.

## Follow-up for 2.8

Non-organizers cannot remove an event from their personal calendar through the current API. `CalendarService.DeleteEventAsync` only deletes an event owned by the current user, and there is no API operation to remove an attendee's participation. E4 therefore omits that action. Add a dedicated, authorization-checked remove-participation capability before exposing it in a later release.
