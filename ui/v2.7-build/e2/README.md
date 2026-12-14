# UI v2.7 E2 evidence

The PNGs below are Orca viewport captures of the E2 development UI at `http://127.0.0.1:5192/?mock=e2&view=mail`. The DEV fixture uses existing mailbox/message UI contracts; it does not add server endpoints.

Captured from branch `comarcat/v27-e2-mail`, based on source commit `9757443`; the E2 changes were in the worktree diff when captured. The implementation commit is recorded below after commit.

| Capture | Viewport | Language | Theme |
| --- | ---: | --- | --- |
| [desktop-light-es.png](desktop-light-es.png) | 1280 × 1024 | Spanish | Light |
| [desktop-dark-es.png](desktop-dark-es.png) | 1280 × 1024 | Spanish | Dark |
| [desktop-light-en.png](desktop-light-en.png) | 1280 × 1024 | English | Light |
| [desktop-dark-en.png](desktop-dark-en.png) | 1280 × 1024 | English | Dark |
| [mobile-light-es.png](mobile-light-es.png) | 390 × 884 | Spanish | Light |
| [mobile-dark-es.png](mobile-dark-es.png) | 390 × 884 | Spanish | Dark |
| [mobile-light-en.png](mobile-light-en.png) | 390 × 884 | English | Light |
| [mobile-dark-en.png](mobile-dark-en.png) | 390 × 884 | English | Dark |

The query string selects the DEV fixture, language, and theme. Each capture was checked against `document.documentElement.lang` and its dark-mode class. The message-reader iframe uses the corresponding theme colors as its default canvas; explicit message colors continue to take precedence.

## Stitch references

- [01 Inbox web](../../v2.7-stitch/01-inbox-web.html)
- [02 Inbox mobile](../../v2.7-stitch/02-inbox-mobile.html)
- [05 Inbox web dark](../../v2.7-stitch/05-inbox-web-dark.html)
- [06 Inbox mobile dark](../../v2.7-stitch/06-inbox-mobile-dark.html)
- [15 Read mobile](../../v2.7-stitch/15-read-mobile.html)
- [22 Search web](../../v2.7-stitch/22-search-web.html)
- [23 Attachment viewer web](../../v2.7-stitch/23-attachment-viewer-web.html)
- [24 Multiselect and move mobile](../../v2.7-stitch/24-multiselect-move-mobile.html)

E2 contains front-end composition, list/reader rendering, translations, responsive behavior, and local interaction coverage. Paging remains cursor-based with a 50-message limit and server-side search. Shared read-only mailboxes remain non-writable. This phase adds no server API, migration, or deployment change.

Validation: `pnpm --filter webmail test -- --run` (60 tests), `pnpm --filter webmail build`, and `pnpm --filter webmail lint` (exit 0; no lint findings in E2-touched files).
