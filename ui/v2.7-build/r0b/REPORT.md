# v2.7 shell rebuild — R0b review fix

Branch: `comarcat/v27r-r0b`. This review fix follows the original R0b commit `dd6530c`.

## Checklist

- [x] Personal folders, nested folders, folder creation/rename/delete, and shared mailboxes remain available. The shell Sidebar reuses `InboxFoldersSidebar` and its existing data and handlers; the duplicate inbox sidebar is omitted from the inbox view.
- [x] The compose action formerly in `.wm-ribbon-group:first-child` is in the sidebar CTA. Mobile folder management is in the hamburger drawer. The old `.wm-mobile-compose` action is the extended `Redactar` pill.
- [x] Mobile top bar has a search icon button; its search field opens on demand.
- [x] Search query is React state lifted into the route and passed to the inbox view; changing folders clears it.
- [x] PWA chip opens the install prompt when available and displays installed/online/offline status otherwise.
- [x] Desktop brand logo has spacing before the `Correo` navigation tab.
- [x] Virtual `No leídos` and `Con bandera` filters show counts. Unread counts use folder metadata; flagged counts use API metadata when present, with loaded message data as the fallback.
- [x] Shell is split into `TopBar`, `Sidebar`, `BottomNav`, and `MobileDrawer` under `webmail/src/app/shell/`, using Tailwind utilities and Stitch sizing/spacing.

## Capture evidence

PNG references were checked at 1280×1080 desktop and 390×884 mobile. Each image is `reference | build`:

- [Desktop light](side-by-side/web-light.png)
- [Mobile light](side-by-side/mobile-light.png)
- [Desktop dark](side-by-side/web-dark.png)
- [Mobile dark](side-by-side/mobile-dark.png)

Individual build captures are in `build/`; `capture-list.json` records the four harness inputs.

## Verification

- `pnpm --filter webmail build` — passed; main JavaScript bundle `index-*.js` is 387.38 kB, with the existing warning threshold unchanged and no size warning emitted.
- `pnpm --filter webmail test` — passed: 27 files, 96 tests.
- `pnpm --filter webmail lint` — passed: `oxlint`.

## Current API limits

Message search remains scoped to the selected mailbox and folder. The API exposes no dedicated cross-mailbox flagged count; the UI uses `flagged_count` when returned and otherwise counts flagged messages in the currently loaded result set.
