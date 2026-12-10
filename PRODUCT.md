# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Bun workspace monorepo. React primitives (`packages/agent-ui`), agent blocks (`packages/agent-ui-blocks`), Solid/Angular/Vue ports sharing one CSS source in `packages/agent-ui-core/css`. Gallery app on port 47080, Astro documentation site on port 47081.

## Users

Engineers building AI agent interfaces: chat surfaces, tool-call timelines, approval flows, reasoning views, context panels. They consume the component packages inside their own React, Solid, Angular or Vue products, or browse the gallery to compare states before adopting a slug.

## Product Purpose

Danzatsu is a four-framework component library for agent products. It ships 47 React primitives (`@danzatsu/agent-ui`) and 81 agent blocks (`@danzatsu/agent-ui-blocks`) with an identical CSS contract across frameworks. Success means any framework renders the same computed styles for the same slug, and the gallery and website show exactly what consumers ship.

## Positioning

One CSS source, four frameworks, and a capture gate that compares computed styles, custom properties and theme tokens per slug. A neighboring component library can copy the markup, but the gate ties identity (slug, directory, `exportName`, `<ExportName>Props`, `ui-*` class names) to rendered output across all framework ports.

## Operating Context

- `packages/agent-ui-core/css/<slug>/<slug>.css` is the single stylesheet for all four ports; block CSS lives beside it in `agent-*/`, `ai-answer/`, `chat-composer/`, etc. No second copy exists in the repo.
- The gallery (`apps/gallery`, `GALLERY_PORT` default 47080) renders every slug with `?bare=1&c=<slug>&example=<name>` for isolated demos and screenshot tests.
- The website (`apps/website`, `WEBSITE_PORT` default 47081) documents the same components.
- Verification is a chain: `bun run check` (format, lint, typecheck, test, doctor), `bun run test:visual` (612 screenshots shared by React, Solid, Angular and Vue), `bun run compare` (capture gate against `GALLERY_URL`), `bun run deploy` (both images, both containers, readiness only), `bun run verify` (visual suite, four-framework gate, both smokes against the containers; `--changed` only the slugs a git diff maps to — shared styles or unknown paths fall back to full).

## Capabilities and Constraints

- **Capture contract, never change:** component slug, directory, `exportName`, `<ExportName>Props`, `ui-*` class names, `data-*`/`aria-*` attributes, `--ui-*` custom property names.
- **Palette:** only `--dz-*` tokens; components keep their own fallbacks. `scripts/naming-guard.mjs` fails on stale identifiers.
- **Single CSS source:** primitive styling edits happen in `packages/agent-ui-core/css/<slug>/<slug>.css` and reach React, Solid, Angular and Vue ports at once.
- **Block styles are a frozen surface for primitive work:** `packages/agent-ui-core/css/design-system.css` tokens (`--dz-shadow-card`, `--dz-shadow-popover`, `--dz-radius`) are shared by 128 block slugs; changing them moves block screenshots.
- **Framework ports are generated from the same contract:** `packages/agent-ui-solid`, `packages/agent-ui-angular`, `packages/agent-ui-vue` import the same CSS files literally.
- **Docs and gallery are part of the deliverable:** a shipped CSS change is only complete after `bun run deploy` and `bun run verify` are green.

## Evidence on Hand

- `packages/agent-ui-core/css/design-system.css`: the actual palette, radius, shadow and easing tokens.
- `packages/agent-ui-core/css/tokens.css`: global `:focus-visible`, reduced-motion and `data-motion="off"` behavior.
- `packages/agent-ui-core/src/manifest.ts`: the 128-slug registry with `layer: "primitive" | "block"`.
- `apps/gallery/test/__screenshots__`: the shared visual baseline for React, Solid and Angular.
- `scripts/compare.mjs`, `scripts/smoke-gallery.mjs`, `scripts/smoke-website.mjs`: the executable contract for computed styles, tokens and runtime behavior.

## Product Principles

1. **Same contract, every framework.** Identity and computed styles are the product; a change that only lands in one port is a bug.
2. **One CSS source.** Never fork styling per framework; fix the shared primitive file.
3. **Blocks are the visual reference.** Primitives must feel like the agent blocks they sit inside: hairline edges, layered soft shadow, restrained press feedback.
4. **Evidence over taste.** Read the design-system tokens and live computed styles before changing values; verify rendered output, not intentions.
5. **Green chain or not done.** Format, lint, types, tests, visual suite, capture gate and smoke all pass before completion is claimed.

## Accessibility & Inclusion

Global `:focus-visible` is a 2px `rgba(0, 96, 226, 0.7)` outline with 2px offset; component focus rings add a 3px `color-mix(in oklab, var(--ui-ring) 50%, transparent)` halo. Reduced motion is honored globally and through `[data-motion="off"]`, which collapses animation and transition durations to 0.01ms. Disabled states use `opacity: 0.5` plus `pointer-events: none`; invalid states pair a destructive border with a 3px halo.
