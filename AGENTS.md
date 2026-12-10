# Danzatsu — agent rules

## Deploy rule (mandatory)

The gallery ships as the docker-compose service `gallery` (`docker-compose.yml`, nginx, `GALLERY_PORT`, default `47080`) and the Astro site as the `website` service (the same `Dockerfile`, target `website-serve`, `docker/nginx-website.conf`, `WEBSITE_PORT`, default `47081`). A running container must never be older than the working tree.

After **any** change to shipped code — `packages/agent-ui/src/**`, `packages/agent-ui-blocks/src/**`, `packages/agent-ui-solid/src/**`, `packages/agent-ui-blocks-solid/src/**`, `packages/agent-ui-angular/src/**`, `packages/agent-ui-blocks-angular/src/**`, `packages/agent-ui-solid/examples/**`, `packages/agent-ui-blocks-solid/examples/**`, `packages/agent-ui-angular/examples/**`, `packages/agent-ui-blocks-angular/examples/**`, `packages/agent-ui-solid/pages/**`, `packages/agent-ui-blocks-solid/pages/**`, `packages/agent-ui-angular/pages/**`, `packages/agent-ui-blocks-angular/pages/**`, `packages/site/src/**`, `apps/gallery/src/**`, `apps/gallery/index.html`, `apps/gallery/vite.config.*`, `apps/website/src/**`, `apps/website/astro.config.mjs`, `docker-compose.yml`, `Dockerfile`, `docker/nginx*.conf` — and before claiming the work is done:

```sh
bun run deploy
```

It builds both images and restarts both services, then waits for them to answer on `http://127.0.0.1:47080` (gallery) and `http://127.0.0.1:47081` (website). It runs **no test** — that is what keeps it fast — so shipping is finished when the containers answer, and the proof is a separate step:

```sh
bun run verify
```

`scripts/verify.mjs` runs the visual suite (`bun run test:visual`, `apps/gallery/test/**` screenshots for React, Solid, Angular and Vue), the capture gate (`scripts/compare.mjs`) in all four frameworks against both containers, the gallery smoke (`scripts/smoke-gallery.mjs`) against the gallery container only, and `scripts/smoke-website.mjs` against the website. A red suite, gate or smoke means the deploy is not proven: fix, redeploy and re-run `bun run verify`, do not report completion.

Changes that touch no shipped file (`readme.md`, `scripts/`, `AGENTS.md`, `.reference/` captures) do not need a deploy — say so explicitly when skipping.

## Changeset rule (mandatory)

Every change that lands on master ships with a changeset entry — no exceptions: dependency upgrades, fixes, refactors, tests, scripts, docs and this file included. Create one with `bun run changeset`, or add `.changeset/<slug>.md` directly. The nine `@danzatsu/*` packages are a changeset `fixed` group, so one bump moves all of them together: `patch` for fixes, dependency refreshes, docs and internal refactors; `minor` for new components or exports; `major` for breaking changes. The entry body says what changed in user terms. A branch without a pending changeset is not finished.

## Naming

The vocabulary tables live in `scripts/naming-map.mjs`; `scripts/naming-guard.mjs` fails on any stale identifier. Component identity (slug, directory, `exportName`, `<ExportName>Props`), `ui-*` class names, `data-*`/`aria-*` attributes and `--ui-*` properties are capture contract and never change. The palette is `--dz-*`; components keep their own fallbacks.

## Verification chain

```sh
bun run check        # format:check, lint, typecheck, test, doctor
bun run deploy       # image + compose restart + readiness (no tests)
bun run verify       # visual suite, capture gate, smokes against the containers
                     # incremental: bun run verify -- --changed[=<ref>]
```

`bun run compare [slug…]` is the capture gate alone, against `GALLERY_URL` (default `http://localhost:4173`); every slug must report `missing 0 styles 0 vars 0 ok` in both themes. `bun run verify` is full by default; `--changed` only verifies the slugs a git diff maps to (shared CSS, stylesheets or unknown paths fall back to full).
