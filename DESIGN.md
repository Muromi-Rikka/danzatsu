---
name: Danzatsu Agent UI
description: Four-framework agent interface primitives with a hairline, layered-surface visual system.
colors:
  ink: "rgba(0, 0, 0, 0.88)"
  muted: "rgba(0, 0, 0, 0.45)"
  placeholder: "rgba(0, 0, 0, 0.3)"
  surface: "#ffffff"
  subtle: "rgba(0, 0, 0, 0.03)"
  overlay: "#ffffff"
  border: "rgba(0, 0, 0, 0.08)"
  border-strong: "rgba(0, 0, 0, 0.13)"
  primary: "rgba(0, 0, 0, 0.88)"
  on-primary: "#ffffff"
  focus: "rgba(0, 96, 226, 0.7)"
  danger: "#c4320a"
  danger-soft: "rgba(240, 68, 56, 0.1)"
  warning: "#b25e00"
  warning-soft: "rgba(242, 138, 46, 0.12)"
  success: "#1e8a4f"
  success-soft: "rgba(95, 200, 138, 0.14)"
  info: "#0070d6"
  info-soft: "rgba(1, 144, 254, 0.1)"
  blue: "#0190fe"
  green: "#5fc88a"
  amber: "#e8b000"
  orange: "#f28a2e"
  red: "#f04438"
  pink: "#ee3e9e"
  purple: "#a651f0"
  teal: "#13b3a0"
  cyan: "#14b3f0"
typography:
  body:
    fontFamily: "Inter, InterVariable, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: "20px"
  body-dense:
    fontFamily: "Inter, InterVariable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: "18px"
  body-strong:
    fontFamily: "Inter, InterVariable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: "20px"
  title:
    fontFamily: "Inter, InterVariable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: "1"
  dialog-title:
    fontFamily: "Inter, InterVariable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: "1.125"
  label:
    fontFamily: "Inter, InterVariable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 500
    lineHeight: "14px"
  numeric:
    fontFamily: "Inter, InterVariable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 500
    lineHeight: "14px"
    fontFeature: "tnum"
  mono:
    fontFamily: "ui-monospace, SF Mono, Menlo, Consolas, monospace"
    fontSize: "12px"
    lineHeight: "16px"
rounded:
  sm: "5px"
  md: "7px"
  lg: "10px"
  control: "8px"
  list-item: "6px"
  container: "9px"
  surface: "12px"
  micro: "4px"
  arrow: "2px"
  pill: "9999px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.control}"
    padding: "8px 16px"
    height: "36px"
  button-primary-hover:
    backgroundColor: "color-mix(in oklab, {colors.primary} 90%, {colors.surface})"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.control}"
    padding: "8px 16px"
    height: "36px"
  button-outline:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "8px 16px"
    height: "36px"
  button-outline-hover:
    backgroundColor: "{colors.subtle}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "8px 16px"
    height: "36px"
  button-ghost-hover:
    backgroundColor: "{colors.subtle}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "8px 16px"
    height: "36px"
  input:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "4px 12px"
    height: "36px"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.surface}"
    padding: "24px"
  popover:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.surface}"
    padding: "4px"
  select-item:
    backgroundColor: "{colors.subtle}"
    textColor: "{colors.ink}"
    rounded: "{rounded.list-item}"
    padding: "6px 8px 6px 28px"
  badge:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.pill}"
    padding: "2px 6px"
  tabs-list:
    backgroundColor: "{colors.subtle}"
    textColor: "{colors.muted}"
    rounded: "{rounded.container}"
    padding: "3px"
---

# Design System: Danzatsu Agent UI

## Overview

**Creative North Star: "The Hairline Instrument"**

Danzatsu is a working instrument, not a poster. Surfaces sit on paper-white (or `#1c1c1e` in the dark palette) and are separated by hairline edges a half pixel wide, with soft, low-opacity shadows that read as depth rather than decoration. The 0.5px hairline is the system's signature: every block card, popover and inset control carries it, so a dense agent timeline stays legible without heavy borders.

The personality is precise, dense and quiet. Agent blocks speak in 13–20px body text, 11px micro labels and tabular numerals for anything that counts; primitives follow the same rhythm. Motion is one decelerating curve (`cubic-bezier(0.22, 1, 0.36, 1)`) applied to color, shadow and transform, with press feedback capped at a 3% scale so the interface feels tactile without bouncing. Color is almost entirely monochrome; the single chromatic voice is a blue focus/accent ladder around `rgba(0, 96, 226, …)`, used for focus rings and live indicators, never as a wash.

**Key Characteristics:**

- Hairline `0 0 0 0.5px` edges on cards, popovers, avatars and floating controls.
- Layered, low-opacity shadow stacks; no glow, no colored halo, no gradient text.
- Blue reserved for focus and live state; status colors used as soft tinted surfaces.
- One easing curve for all state transitions; press feedback is `scale(0.97)` at most.
- Body 14/20, micro labels 11px, tabular numerals for metrics.
- Radii scale by surface role, not by a single global radius.

## Colors

The palette is a monochrome ink-on-paper system with four soft status tints and a blue focus ladder.

### Primary

- **Ink Black** (`rgba(0, 0, 0, 0.88)`): default text, primary button fill, selected icons.
- **Deep Paper** (`#ffffff`): card, popover and dialog surface; `#1c1c1e` in the dark palette.

### Secondary

- **Signal Blue** (`#0190fe`, focus at `rgba(0, 96, 226, 0.7)`): focus rings, live indicators, the agent accent ladder (`rgba(0, 96, 226, 0.78)`).

### Tertiary

- **Status Tints** (`#c4320a` danger, `#b25e00` warning, `#1e8a4f` success, `#0070d6` info) with soft fills at 10–14% opacity: alerts, badges and toast surfaces.

### Neutral

- **Paper** (`#ffffff` / `#1c1c1e` dark): base surface.
- **Subtle Wash** (`rgba(0, 0, 0, 0.03)` / `rgba(255, 255, 255, 0.04)` dark): secondary and ghost hover fills, muted table headers.
- **Hairline Border** (`rgba(0, 0, 0, 0.08)` / `rgba(255, 255, 255, 0.14)` dark): every 1px border and inset edge.
- **Strong Border** (`rgba(0, 0, 0, 0.13)` / `rgba(255, 255, 255, 0.2)` dark): hover borders and separators.
- **Muted Text** (`rgba(0, 0, 0, 0.45)` / `rgba(255, 255, 255, 0.46)` dark): labels, placeholders, secondary copy.
- **Console Ground** (`#f5f5f5` light / `#0c0c0d` dark): gallery and docs page background; components never paint it themselves, they sit on Paper.

### Named Rules

**The One Blue Rule.** Signal blue marks focus, liveness or selection. It never fills a card, a header, or a decorative gradient.

**The Hairline Over Border Rule.** Prefer a 0.5px ring or a transparent 1px border with an inset hairline over a solid 1px outline; the lighter edge is what makes dense surfaces read as layers.

## Typography

**Display Font:** none — the system has no display scale.
**Body Font:** Inter (with `InterVariable`, then `ui-sans-serif`, `system-ui`, `-apple-system`, `Segoe UI`, `Roboto`, `sans-serif`).
**Label/Mono Font:** `ui-monospace`, `SF Mono`, `Menlo`, `Consolas`, `monospace`.

**Character:** Inter at 13–20px carries all prose; the interface never shouts. Micro labels at 11px and tabular numerals do the instrumentation work, and monospace appears only inside code or tool output.

### Hierarchy

- **Body** (400–500, 14px/20px): buttons, inputs, table cells, dialog copy. 13px/18px in dense agent blocks.
- **Body Strong** (600, 14px/20px): dialog footers, alert titles.
- **Title** (600, 16px/1): card titles.
- **Dialog Title** (600, 18px/1.125–1.55): dialog and alert-dialog headings.
- **Label** (500, 11px/14px): metadata, counts, model names, token totals; often paired with `font-variant-numeric: tabular-nums`.
- **Mono** (400, 12px/16px): tool-call payloads and code snippets.

### Named Rules

**The Tabular Rule.** Any number that changes, aligns or compares — token counts, costs, durations, pagination — uses `font-variant-numeric: tabular-nums`.

## Layout

Density is compact and consistent: 36px control height, 8px internal gaps, 12px horizontal padding, 24px card padding, and 16px section rhythm. Lists use 6px vertical padding per item with 8px horizontal insets. Content widths are owned by the consuming app; components are `width: 100%` inside their container and only floating surfaces carry a min-width (`8rem` for select/combobox content). The gallery isolates every demo at `?bare=1&c=<slug>&example=<name>`; screenshots run at the gallery's fixed viewport.

## Elevation & Depth

Depth is layered and quiet: a hairline ring plus one or two low-opacity shadows that read as ambient occlusion, never as a colored glow. Resting cards and popovers separate themselves with `--dz-shadow-card` / `--dz-shadow-popover`; interactive controls add a 1px contact shadow; hover lifts with a wider, softer shadow. Dark mode swaps the ring to white at 10–12% and deepens the ambient shadow instead of lightening the surface.

### Shadow Vocabulary

- **Card** (`0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05)`): cards, avatars, static surfaces.
- **Popover** (`0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 8px 24px -6px rgba(0, 0, 0, 0.14), 0 2px 6px -2px rgba(0, 0, 0, 0.06)`): dialogs, menus, select and date-picker content.
- **Input Rest** (`0 1px 2px rgba(0, 0, 0, 0.05), inset 0 1px 1px rgba(0, 0, 0, 0.03)`): inputs, textareas, select triggers.
- **Hover Lift** (`0 1px 2px rgba(0, 0, 0, 0.06), 0 4px 12px -6px rgba(0, 0, 0, 0.16)`): button and control hover.
- **Inset Hairline** (`inset 0 0 0 0.5px var(--ui-border)`): avatars, tab lists.
- **Inset Track** (`inset 0 1px 2px rgba(0, 0, 0, 0.08)`): slider and progress tracks.

### Named Rules

**The No-Glow Rule.** Shadows are neutral black at low opacity. A zero-offset chromatic halo, a colored blur, or a drop shadow on dark surfaces is out of system.

**The State-Only Elevation Rule.** Surfaces are flat-ish at rest. A shadow grows only in response to hover, drag or focus; it does not escalate on every nesting level.

## Shapes

Corners are role-scaled. The palette defines `--dz-radius-sm: 5px`, `--dz-radius: 7px`, `--dz-radius-lg: 10px`, resolved as `--ui-radius: 7px` in the gallery and `10px` as the standalone fallback. Primitives derive from `--ui-radius` with their own offsets and now resolve to this scale:

- **R0 — Pill** (`9999px`): badges, avatars, switches, sliders, radio dots.
- **R1 — Control** (`calc(var(--ui-radius) + 1px)` → 8px): buttons, inputs, triggers, calendar cells, pagination, toggles.
- **R2 — List Item** (`calc(var(--ui-radius) - 1px)` → 6px): menu and select items, chips, small icon buttons.
- **R3 — Container** (`calc(var(--ui-radius) + 2px)` → 9px): tab list shells.
- **R4 — Surface** (`calc(var(--ui-radius) + 5px)` → 12px): cards, popovers, dialogs, sheets, drawers.
- **R5 — Micro** (`4px`): 20–24px icon buttons inside floating surfaces, sheet/drawer close controls.
- **R6 — Notch** (`2px`): tooltip arrow geometry only — a triangle-adjacent shape, not a control radius.

Borders are 1px hairlines drawn with transparent color plus a 0.5px inset ring where the design calls for an edge without weight. Press feedback is `scale(0.97)` (buttons, toggles, interactive badges); hover is a muted color wash plus a border shift toward the strong border.

### Named Rules

**The Role Radius Rule.** A control is not a card. Radii come from the role table above, never from a single global value.

## Components

### Buttons

- **Shape:** rounded control (8px), 36px default height, 8px gap, 16px inline padding.
- **Primary:** ink-black fill, paper text; hover mixes 10% paper into the fill and adds the hover-lift shadow.
- **Hover / Focus:** 150ms color/shadow transition; focus-visible keeps the blue ring halo at 3px 50%.
- **Secondary / Ghost / Outline:** subtle wash fill or 1px border with a 1px contact shadow; hover deepens the wash and outline border.
- **Press:** `:active { transform: scale(0.97) }`, link variant excluded.

### Chips

- **Style:** 22px height, 6px radius, subtle wash fill, 12px/500 text, optional 16px remove button at 50% opacity.
- **State:** hover raises opacity; selected chips carry ink text on the same wash.

### Cards / Containers

- **Corner Style:** rounded surface (12px), transparent 1px border.
- **Background:** paper.
- **Shadow Strategy:** `--dz-shadow-card` at rest; no hover elevation on static cards.
- **Internal Padding:** 24px (16px in dense blocks), 8px internal gaps.

### Inputs / Fields

- **Style:** transparent fill, 1px hairline border, control radius, input-rest shadow.
- **Focus:** border shifts to the blue ring plus a 3px 50% halo; invalid uses the destructive border and a 20% destructive halo.
- **Hover:** border mixes 72% input token with 28% ink.
- **Disabled:** 50% opacity, `pointer-events: none`, `not-allowed` cursor.

### Navigation

- **Tabs:** container radius 9px with inset hairline; trigger radius 7px; selected trigger uses paper fill with `0 1px 2px` and an inset 0.5px border.
- **Menus / Selects:** surface radius 12px, 4px content padding, 6px item radius, muted-wash highlight, 12px micro labels.

### Agent Blocks (signature)

- **Style:** hairline ring + layered shadow; 13/20 body copy; 11px micro labels; tabular numerals; blue live accent; `:active` scale 0.94–0.97; mask-image fades for scroll edges. Blocks are the reference language primitives must match.

### Named Rules

**The Floating Surface Rule.** Every floating surface — popover, dialog, menu, select, sheet, drawer — takes the R4 radius plus the popover shadow; every inline control — button, input, trigger, tab — takes R1 plus the input-rest or hover-lift shadow. Depth is assigned by role once, never stacked per nesting level.

## Do's and Don'ts

### Do:

- **Do** use `--dz-*` tokens or their `--ui-*` fallbacks for every color, radius, shadow and duration.
- **Do** derive radii from the R0–R4 role scale.
- **Do** keep focus rings at the existing 3px 50% `--ui-ring` halo and the global 2px/2px-offset outline.
- **Do** pair hover with both a background wash and a border shift; pair press with `scale(0.97)` only on clickable controls.
- **Do** use `font-variant-numeric: tabular-nums` for counts, costs and timestamps.
- **Do** honor `prefers-reduced-motion` and `[data-motion="off"]`; shimmer and other infinite animations must stop.

### Don't:

- **Don't** change `ui-*` class names, `data-*`/`aria-*` attributes, `--ui-*` property names, slugs, directories, `exportName` or `<ExportName>Props`.
- **Don't** edit `design-system.css` radius or shadow tokens; 128 block slugs share them.
- **Don't** add colored glows, gradient text, purple/cyan AI gradients or cream page backgrounds.
- **Don't** use a single radius for controls and surfaces; the role scale is the system.
- **Don't** increase press scale above 0.97 or apply transform press feedback to elements that already use `transform` for positioning (carousel controls).
- **Don't** stack card inside card when spacing, type and dividers can express the hierarchy.
