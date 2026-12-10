**弾札 ～ Danzatsu**

Agent-ready React 19, Solid 2, Angular and Vue 3 components for AI products, plus a gallery that
previews every one
of them live — 128 components, one subpath each.

## What is here

- `packages/agent-ui` — `@danzatsu/agent-ui`, the React primitives: 47 components
  (`src/button/`, `src/dialog/`, `src/select/`…). Each directory holds the component, a vitest +
  Testing Library test and an `index.ts`; the stylesheet lives in `agent-ui-core/css/<slug>/`.
  `src/manifest.ts` lists the 47 primitives with a one-sentence summary and a lazy `load`.
- `packages/agent-ui-blocks` — `@danzatsu/agent-ui-blocks`, the React composite blocks: 81 agent-UI
  components (`src/agent-monitor/`, `src/agent-tree/`, `src/code-block/`…), each composing the
  primitives from `@danzatsu/agent-ui`. Same shape: one directory, one test, one `index.ts`.
- `packages/agent-ui-solid` — `@danzatsu/agent-ui-solid`, the Solid 2 port of the 47 primitives,
  byte-identical `index.ts` files and the same `ui-*` capture contract.
- `packages/agent-ui-blocks-solid` — `@danzatsu/agent-ui-blocks-solid`, the Solid 2 port of the 81
  blocks, plus the demo pages and examples the gallery renders.
- `packages/agent-ui-angular` / `packages/agent-ui-blocks-angular` — the Angular ports of the 47
  primitives and 81 blocks, with their own demo pages and examples.
- `packages/agent-ui-vue` — `@danzatsu/agent-ui-vue`, the Vue 3 port of the 47 primitives, written as
  TypeScript render functions (`defineComponent` + `h`) on `@ui-sdk/vue`, with byte-identical
  `index.ts` files and the same `ui-*` capture contract.
- `packages/agent-ui-blocks-vue` — `@danzatsu/agent-ui-blocks-vue`, the Vue 3 port of the 81 blocks,
  plus the demo pages and examples the gallery renders.
- `packages/agent-ui-core` — the shared `--dz-*` palette (`css/design-system.css`), the per-component
  CSS, the manifest, the `cn` and other pure helpers. Primitive stylesheets carry their own `--ui-*`
  values with `--dz-*` fallbacks, so a primitive themes on its own.
- `packages/site` — `@danzatsu/site`, the shared site runtime both apps use: the React `App`
  (`/components/<slug>` documentation pages and the library/landing/design-system/docs routes), the
  i18n catalogs, content JSON, demo pages and examples, `site.css`, the merged route tables and the
  Astro `SiteLayout`/`SiteIsland`.
- `apps/gallery` — the Astro comparison site: the landing page, component index and design-system/docs
  routes from `@danzatsu/site`, plus the Component comparison pages that render every component in
  React, Solid, Angular and Vue side by side.
- `apps/website` — the Astro documentation site; the shared island renders the same routes and
  `@danzatsu/site`'s documentation pages.
- `scripts/` — `compare.mjs` diffs a gallery page against its capture in `.reference/`, class
  by class and property by property; `smoke-gallery.mjs` opens all 128 pages plus the design-system
  pages in Chromium; `build-docs.mjs` and `build-design-system.mjs` generate the gallery content;
  `naming-map.mjs` + `naming-guard.mjs` keep the vocabulary stable.

## Layers

Every primitive exports shadcn's composition API on top of `@ui-sdk/react`, `@ui-sdk/solid`,
`@ui-sdk/angular` or `@ui-sdk/vue`:
`Button`, `Dialog`/`DialogContent`/`DialogTrigger`, `Select*`, `Menu*`, and so on. Behavior —
keyboard, focus, popups, forms, announcements — comes from ui-sdk; the look comes from the shared CSS
driven by `data-variant`/`data-size`. `unstyled` removes every `ui-*` class so a block keeps its
exact shipped markup and styling. React parts take `asChild`; Solid parts take `render`; the Vue
ports keep React's prop names and forward `render` through the ui-sdk slot.

## Getting started

```sh
bun install
bun run dev          # gallery at the printed localhost URL
```

```sh
bun run build             # tsc --noEmit + vite build for the gallery
bun run docs              # regenerate the component and design-system content
bun run build:package     # build the five npm packages
bun run check             # format:check, lint, typecheck, test, doctor, examples, naming, solid-port
bun run test:visual       # element screenshots of every gallery example, both themes and frameworks
bun run smoke             # needs a running preview server (bun run preview)
```

Component pages live at `/components/<slug>`, e.g. `/components/button` or
`/components/agent-tree`; `/?c=<slug>` opens the same page, and
`?c=<slug>&bare=1&w=<px>&theme=<theme>` is the bare frame the capture gate and smoke use. Reference
captures live in `.reference/` (gitignored) and only cover the 81 blocks.

## Deploy

The gallery and the website are served by docker-compose (`docker-compose.yml` → nginx, ports
`GALLERY_PORT`/`WEBSITE_PORT`, defaults `47080`/`47081`).

```sh
bun run deploy       # build both images, restart, visual tests, gate + smoke against the containers
```

Rule: every change to shipped code is deployed before it counts as done — `bun run deploy` must
exit 0, and the running container must never lag the working tree. See `AGENTS.md`.
