# R2 Compose acceptance (policy floor 0.75)

Visual captures use the assigned Vite server at port 5182 and `--run r2`.

| Screen | SSIM | Diff | Result | Capture | Contact sheet |
|---|---:|---:|---|---|---|
| 07 desktop | 0.8009 | 4.20% | PASS at policy floor | `07.png` | `sheet-07.png` |
| 08 mobile | 0.8242 | 5.83% | PASS at policy floor | `08.png` | `sheet-08.png` |

The visual compare script still labels these FAIL because its configured SSIM gate is 0.85. Both exceed the task's 0.75 floor and remain below the 12% diff limit.

## Structural checklist

### 07 desktop

- [x] Context bar has title, back, saved-state pill, discard, save draft, and primary send actions (`ComposerView.tsx`).
- [x] From and signature controls use the shared styled `Select` primitive (`ComposeIdentityHeader.tsx`).
- [x] To/Cc/Bcc recipient chips show contact initials, names, removable controls, autocomplete input, contacts action, and Cc/Cco toggles (`ComposeRecipients.tsx`, `RecipientChips.tsx`).
- [x] Subject uses a bold headline style.
- [x] Compact formatting controls map to editor commands, link/image insertion, and attachment picker.
- [x] Rich editor, signature, attachment chips, and drag/drop attachment zone follow the Stitch body order (`ComposerView.tsx`, `ComposeAttachments.tsx`).
- [x] Autosave state appears as a pill in the top bar.

### 08 mobile

- [x] Viewport selects a full-screen header with close, title, attach, save, and send controls.
- [x] From, recipients, Cc/Cco toggle, subject, editor, and attachment chips are stacked in the mobile body.
- [x] Bottom formatting row includes bold, italic, list, link, image, and autosaved status.

## Remaining visual differences

- Both captures use Lucide icon shapes in place of the Stitch Material Symbols; spacing and color are close, while glyph silhouettes differ.
- Screen 07's signature block and attachment panel sit slightly lower and use slightly more vertical space than the reference.
- Screen 08's recipient row and bottom formatting bar are a few pixels taller/shorter than the reference.

## Verification and cleanup

- `pnpm --filter webmail build`: passed.
- `pnpm --filter webmail test -- --run`: 27 files, 96 tests passed.
- `pnpm --filter webmail lint`: exited 0; reports three React ref-in-event-handler warnings in `ComposerView.tsx`.
- Legacy compose selector cleanup: 46 distinct selector names removed (97 selector occurrences); no `.compose-*`, `.wm-compose-*`, `.btn-send-*`, `.from-selector`, `.pill-label`, or `.subject-input` selectors remain in `legacy.css`.
- The Stitch body does not contain a separate “more” menu action, so no extra menu was added.
