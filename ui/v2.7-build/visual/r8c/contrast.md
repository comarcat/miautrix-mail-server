# Dark theme contrast audit

Computed text and nearest effective ancestor background were checked at both desktop and mobile viewports. Threshold: 4.5:1, or 3:1 for large/bold text.

This is the current (after) audit output. The before run was not retained as a structured per-node audit; the original token defects are recorded in the bug notes below.

## Results

### Inbox 01 (1280×1080)

Visible text nodes: 79; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

### Inbox 01 mobile (390×884)

Visible text nodes: 40; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

### Inbox 05 (1280×1080)

Visible text nodes: 79; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

### Inbox 05 mobile (390×884)

Visible text nodes: 40; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

### Reader 15 (1280×1080)

Visible text nodes: 76; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

### Reader 15 mobile (390×884)

Visible text nodes: 24; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

### Contacts 13 (1280×1080)

Visible text nodes: 44; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

### Contacts 14 (390×884)

Visible text nodes: 19; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

### Settings generalLanguage desktop (1280×1080)

Visible text nodes: 43; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

### Settings generalLanguage mobile (390×884)

Visible text nodes: 35; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

### Settings folders desktop (1280×1080)

Visible text nodes: 43; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

### Settings folders mobile (390×884)

Visible text nodes: 35; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

### Settings security desktop (1280×1080)

Visible text nodes: 43; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

### Settings security mobile (390×884)

Visible text nodes: 35; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

### Settings devices desktop (1280×1080)

Visible text nodes: 43; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

### Settings devices mobile (390×884)

Visible text nodes: 35; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

### Settings rules desktop (1280×1080)

Visible text nodes: 43; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

### Settings rules mobile (390×884)

Visible text nodes: 35; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

### Settings signatures desktop (1280×1080)

Visible text nodes: 43; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

### Settings signatures mobile (390×884)

Visible text nodes: 35; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

### Settings flagAlerts desktop (1280×1080)

Visible text nodes: 43; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

### Settings flagAlerts mobile (390×884)

Visible text nodes: 35; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

### Calendar 09 (1280×1080)

Visible text nodes: 106; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

### Calendar 10 (390×884)

Visible text nodes: 35; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

### Login 03 (1280×1080)

Visible text nodes: 11; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

### Login 04 (390×884)

Visible text nodes: 9; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

### Install 27 (1280×1080)

Visible text nodes: 24; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

### Install 27 mobile (390×884)

Visible text nodes: 21; contrast offenders: 0; large light panels: 0.

No below-threshold text nodes found.

## Known before fixes

- Install sheet domain, feature copy, and icon accents inherited dark-on-dark/low contrast classes.
- HTML email canvas inherited dark navy and light blue defaults, reducing readability for light-background email markup.
- Reader subject used the pale `dark-primary` token.
