# Dark theme contrast audit

Computed text and nearest effective ancestor background were checked at both desktop and mobile viewports. Threshold: 4.5:1, or 3:1 for large/bold text.

The audit was run before and after the dark-token fixes at the same mock routes and viewports. Before fixes, nine text nodes were below their applicable threshold; after fixes, all 16 route/viewport cases have zero offenders.

## Results

### Inbox 01 (1280×1080)

Visible text nodes: 79; offenders: 0.

No below-threshold text nodes found.

### Inbox 01 mobile (390×884)

Visible text nodes: 40; offenders: 0.

No below-threshold text nodes found.

### Inbox 05 (1280×1080)

Visible text nodes: 79; offenders: 0.

No below-threshold text nodes found.

### Inbox 05 mobile (390×884)

Visible text nodes: 40; offenders: 0.

No below-threshold text nodes found.

### Reader 15 (1280×1080)

Visible text nodes: 76; offenders: 0.

No below-threshold text nodes found.

### Reader 15 mobile (390×884)

Visible text nodes: 24; offenders: 0.

No below-threshold text nodes found.

### Contacts 13 (1280×1080)

Visible text nodes: 44; offenders: 0.

No below-threshold text nodes found.

### Contacts 14 (390×884)

Visible text nodes: 19; offenders: 0.

No below-threshold text nodes found.

### Settings 11 (1280×1080)

Visible text nodes: 49; offenders: 0.

No below-threshold text nodes found.

### Settings 12 (390×884)

Visible text nodes: 26; offenders: 0.

No below-threshold text nodes found.

### Calendar 09 (1280×1080)

Visible text nodes: 106; offenders: 0.

No below-threshold text nodes found.

### Calendar 10 (390×884)

Visible text nodes: 35; offenders: 0.

No below-threshold text nodes found.

### Login 03 (1280×1080)

Visible text nodes: 11; offenders: 0.

No below-threshold text nodes found.

### Login 04 (390×884)

Visible text nodes: 9; offenders: 0.

No below-threshold text nodes found.

### Install 27 (1280×1080)

Visible text nodes: 61; offenders: 0.

No below-threshold text nodes found.

### Install 27 mobile (390×884)

Visible text nodes: 32; offenders: 0.

No below-threshold text nodes found.

## Known before fixes

- Settings desktop: Delete and Revoke text measured 2.99:1.
- Settings mobile: the slash separator measured 2.06:1.
- Calendar desktop: 🌐 and EST measured 1.10:1.
- Calendar mobile: 🌐, EST, Maybe, and Other time measured 1.10:1.
- The install sheet used dark-on-dark domain, feature copy, and icon accents; the repaired audit reports no low-contrast visible nodes in either install viewport.
- The HTML reader canvas now uses white with dark text in both desktop and mobile dark-mode captures; the subject uses the brighter `dark-on-surface` token.
