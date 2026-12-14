---
name: "Miautrix Mail — Design System"
description: "Crisp, high-trust enterprise webmail and PWA design system pairing deep Miautrix navy with emerald security accents, tonal surface layering, and Work Sans / Manrope typography."
---

## Overview

Miautrix Mail is a secure, multi-tenant webmail and productivity platform designed for desktop browsers and installable mobile PWAs (Android and iOS). The interface balances corporate reliability with quiet confidence: clean tonal surfaces, sharp typographic hierarchy, and unmistakable security cues—without visual noise or decorative clutter.

The design style is **Corporate / Modern** with **Tonal Layering**: crisp ice-tinted surfaces in light mode, deep midnight navy surfaces in dark mode, and vibrant emerald green reserved for primary security actions, active states, and verified trust indicators.

## Colors

The palette anchors on Miautrix's deep navy (`#0A2540`) for authority and structure, paired with emerald green (`#006D30` in light mode, `#79DB8D` in dark mode) for primary actions, compose CTAs, and verified security status. Five semantic flag colors support message triage without relying on color alone.

- **Primary:** Deep navy for navigation anchors, active folder indicators, and primary headers.
- **Secondary:** Emerald green for primary compose/send actions, verified SPF/DKIM badges, and active toggles.
- **Tertiary:** Steel blue for links, calendar availability, and informational highlights.
- **Flags:** Five distinct semantic flag hues (`flag-red`, `flag-orange`, `flag-amber`, `flag-green`, `flag-blue`) paired with icons and labels.

```yaml
colors:
  light:
    primary: "#000F22"
    on-primary: "#FFFFFF"
    primary-container: "#0A2540"
    on-primary-container: "#768DAD"
    secondary: "#006D30"
    on-secondary: "#FFFFFF"
    secondary-container: "#92F5A4"
    on-secondary-container: "#007233"
    tertiary: "#00101D"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#00263E"
    on-tertiary-container: "#2792D5"
    error: "#BF0715"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000B"
    background: "#F8F9FF"
    on-background: "#0B1C30"
    surface: "#F8F9FF"
    surface-dim: "#CBDBF5"
    surface-bright: "#F8F9FF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#EFF4FF"
    surface-container: "#E5EEFF"
    surface-container-high: "#DCE9FF"
    surface-container-highest: "#D3E4FE"
    on-surface: "#0B1C30"
    surface-variant: "#E0E2EA"
    on-surface-variant: "#43474D"
    outline: "#74777E"
    outline-variant: "#C4C6CE"
    inverse-surface: "#213145"
    inverse-on-surface: "#EAF1FF"
    inverse-primary: "#B0C8EB"
    flag-red: "#BF0715"
    on-flag-red: "#FFFFFF"
    flag-red-container: "#FFDAD6"
    on-flag-red-container: "#410002"
    flag-orange: "#A73A00"
    on-flag-orange: "#FFFFFF"
    flag-orange-container: "#FFDBCE"
    on-flag-orange-container: "#370E00"
    flag-amber: "#904D00"
    on-flag-amber: "#FFFFFF"
    flag-amber-container: "#FFDCC3"
    on-flag-amber-container: "#2F1500"
    flag-green: "#006E2D"
    on-flag-green: "#FFFFFF"
    flag-green-container: "#7FFC97"
    on-flag-green-container: "#002109"
    flag-blue: "#0053DB"
    on-flag-blue: "#FFFFFF"
    flag-blue-container: "#DBE1FF"
    on-flag-blue-container: "#00174B"
  dark:
    primary: "#B0C8EB"
    on-primary: "#19324D"
    primary-container: "#0A2540"
    on-primary-container: "#768DAD"
    secondary: "#79DB8D"
    on-secondary: "#003916"
    secondary-container: "#007635"
    on-secondary-container: "#97FAA8"
    tertiary: "#93CCFF"
    on-tertiary: "#003351"
    tertiary-container: "#00263E"
    on-tertiary-container: "#2792D5"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000B"
    on-error-container: "#FFDAD6"
    background: "#031427"
    on-background: "#D3E4FE"
    surface: "#031427"
    surface-dim: "#031427"
    surface-bright: "#2A3A4F"
    surface-container-lowest: "#000F21"
    surface-container-low: "#0B1C30"
    surface-container: "#102034"
    surface-container-high: "#1B2B3F"
    surface-container-highest: "#26364A"
    on-surface: "#D3E4FE"
    surface-variant: "#43474D"
    on-surface-variant: "#C4C6CE"
    outline: "#8E9198"
    outline-variant: "#43474D"
    inverse-surface: "#D3E4FE"
    inverse-on-surface: "#213145"
    inverse-primary: "#49607E"
    flag-red: "#FFB4AB"
    on-flag-red: "#690005"
    flag-red-container: "#93000B"
    on-flag-red-container: "#FFDAD6"
    flag-orange: "#FFB599"
    on-flag-orange: "#5A1C00"
    flag-orange-container: "#7F2B00"
    on-flag-orange-container: "#FFDBCE"
    flag-amber: "#FFB77D"
    on-flag-amber: "#4D2600"
    flag-amber-container: "#6E3900"
    on-flag-amber-container: "#FFDCC3"
    flag-green: "#62DF7D"
    on-flag-green: "#003914"
    flag-green-container: "#005320"
    on-flag-green-container: "#7FFC97"
    flag-blue: "#B4C5FF"
    on-flag-blue: "#002A78"
    flag-blue-container: "#003EA8"
    on-flag-blue-container: "#DBE1FF"
```

## Typography

**Work Sans** leads headlines, navigation headers, and message subjects with geometric clarity. **Manrope** handles all reading panes, message list snippets, form labels, and controls for high-density legibility across desktop and mobile PWAs. **Source Code Pro** formats email addresses, timestamps, attachment sizes, and SPF/DKIM technical headers.

```yaml
typography:
  display-lg:
    fontFamily: "Work Sans"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 42px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Work Sans"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Work Sans"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Work Sans"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.15px
  title-lg:
    fontFamily: "Work Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  title-md:
    fontFamily: "Work Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  title-sm:
    fontFamily: "Manrope"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Manrope"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 23px
    letterSpacing: 0px
  body-md:
    fontFamily: "Manrope"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Manrope"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Manrope"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Manrope"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Manrope"
    fontSize: 11px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.3px
  mono-md:
    fontFamily: "Source Code Pro"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Source Code Pro"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 15px
    letterSpacing: 0px
```

## Layout & Spacing

Desktop webmail uses a **three-pane fluid workspace** (`240px` collapsible folder/mailbox sidebar, `360px–420px` resizable message list, and flexible reading pane) framed by a single `56px` global top bar with app navigation, server search, and user account menu. Mobile PWA (`390px`) collapses into a single-column stack with a slide-over folder drawer, sticky top search bar, floating compose action, and a `64px` bottom navigation dock (`Correo`, `Contactos`, `Calendario`, `Ajustes`) respecting safe-area insets.

A strict `4px` base grid (`8px` primary rhythm) governs all spacing.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  page-margin: 16px
```

## Elevation & Depth

Hierarchy relies on **tonal surface layering** (`surface` → `surface-container-low` → `surface-container-lowest`) paired with crisp `1px` `outline-variant` dividers rather than heavy drop shadows. The reading pane sits on `surface-container-lowest` (`#FFFFFF`) to maximize email body contrast, while the sidebar and list panes step subtly into `surface-container-low` and `surface`. Floating elements (compose FAB, context menus, modal dialogs) use subtle ambient elevation.

## Shapes

Corners are crisp and functional—modern enterprise precision without pill-heavy bloat. Action buttons and inputs use `8px` (`DEFAULT`), cards and message containers use `12px` (`md`), and modals/drawers use `16px` (`lg`). Status badges, avatars, and unread indicators use `full`.

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Transitions are immediate and restrained. List hover states, checkbox selections, and flag toggles complete in `100ms`. Mobile drawers, context menus, and reading pane transitions enter smoothly in `220ms` and exit in `150ms`. All motion honors `prefers-reduced-motion`.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Clear, direct, and trustworthy. Security states are always factual and verifiable (never show a blanket "valid" badge; report real SPF/DKIM/DMARC results or "Sin verificar").
- **Language:** Spanish (`lang="es"`) across the entire interface, with consistent terminology (`Correo`, `Contactos`, `Calendario`, `Ajustes`, `Bandeja de entrada`, `Borradores`, `Enviados`, `Archivo`, `Spam`, `Papelera`).
- **Capitalisation:** Sentence case for headings, buttons, folder names, and menu items (`Nuevo mensaje`, `Responder a todos`, `Cargar imágenes remotas`).
- **Button and action labels:** Action verbs naming the outcome (`Mover a la papelera`, `Vaciar carpeta`, `Responder a todos`, `Marcar como leído`).
- **Numbers & dates:** `tabular-nums` on all unread counts, timestamps, and storage quotas; relative time for today (`14:20`), short day/month for recent (`11 dic`), full date in message headers.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **List** → `@components/list.html` — `list-single`, `list-two-line`, `list-leading-icon`, `list-trailing-action`, `list-interactive`, `list-interactive-2`
- **Searchbar** → `@components/searchbar.html` — `searchbar-standard`, `searchbar-with-suggestions`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
