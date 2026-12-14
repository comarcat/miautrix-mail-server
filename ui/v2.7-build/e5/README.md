# E5 — Contact captures

Captures for the E5 contacts UI. Contact names and values in the preview are synthetic DEV fixtures; they are not production contact records.

- Worktree: `v27-e5-contacts`, based on `1f52ce93779ebb25d0c208284facb9bf67b469c3`.
- Dedicated Vite preview: `http://localhost:5195/?e5-preview&e1-theme=light`.
- The preview uses `ContactsScreenshotMock.tsx` only in Development. Theme comes from `e1-theme`; language is set through `miautrix.lang` in local storage.
- The eight-image matrix covers desktop 1280×1024 and mobile 390×884 in ES/EN and light/dark. There are extra create form (desktop ES light) and selected detail (mobile ES light) captures.

## API scope

- The existing `/contacts` client returns personal and directory entries with book/kind/editability metadata.
- Personal contacts use the existing create, update, and delete operations. Delete always asks for confirmation.
- Directory edit appears only when the existing `canEdit` permission is true and uses the existing directory update route. Directory entries cannot be deleted here.
- The client has no vCard export method or route, so no export action is shown. Groups and other future address-book features remain out of scope for 2.8.
- No server, migration, or API contract changes were made.

## Verification

- `pnpm --filter webmail test -- --run`: 54 tests passed across 16 files.
- `pnpm --filter webmail build`: passed.
- `pnpm --filter webmail lint`: passed; no warnings in E5-touched files. Existing warnings remain in unrelated mail/Sieve files.
- Production bundle check: DEV fixture email and `e5-preview` route are absent from built JavaScript.
- PNG dimensions checked: 1280×1024 desktop and 390×884 mobile.
