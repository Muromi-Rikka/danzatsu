# @danzatsu/agent-ui

React 19 base components for AI products: 47 primitives — `button`, `dialog`, `select`, `tabs` and
the rest, one directory each (`src/<slug>/`). One subpath each; there is no barrel export. The 81
composite blocks are published separately as `@danzatsu/agent-ui-blocks`.

## Install

```sh
npm install @danzatsu/agent-ui @danzatsu/agent-ui-core @ui-sdk/core @ui-sdk/react react react-dom
```

`react` and `react-dom` are peer dependencies (`^19.3.1`). The primitives are behavior built on
`@ui-sdk/react`; the blocks compose them.

## Styles

Import the palette once, at your app root:

```ts
import "@danzatsu/agent-ui-core/tokens.css";
import "@danzatsu/agent-ui-core/design-system.css";
```

Every component module imports its own CSS from `@danzatsu/agent-ui-core/css/<slug>/<slug>.css`.
A primitive stylesheet declares its own `--ui-*` values, each falling back to the `--dz-*` palette
(`--ui-primary: var(--dz-primary, #18181b)`), so it also works when the primitive is used without
the shared design system.

## Use

```tsx
import { Button } from "@danzatsu/agent-ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@danzatsu/agent-ui/dialog";

<Button variant="outline" size="sm">Retry</Button>

<Dialog>
  <DialogTrigger asChild>
    <Button>Open</Button>
  </DialogTrigger>
  <DialogContent>
    <DialogTitle>Run details</DialogTitle>
  </DialogContent>
</Dialog>;
```

Primitives follow the shadcn composition API: one export per part, `variant`/`size` rendered as
`data-variant`/`data-size`, and `className` merged with the base class. `asChild` passes the part's
props into a single child element; `render` does the same for any element.

`unstyled` drops every `ui-*` class and keeps only the caller's class. Every block uses it, so a
block's styling and its `ui-*` capture contract stay exactly as shipped while its buttons, inputs,
menus and popups run on ui-sdk behavior.

`AGENT_COMPONENTS` lists the 47 primitives with their `slug`, `title`, `exportName`, `summary`,
`layer` and a lazy `load`:

```ts
import { AGENT_COMPONENTS } from "@danzatsu/agent-ui/manifest";
```

## Package shape

- ESM only — no CommonJS build.
- `.d.ts` next to every entry (`types`), plus a `"use client"` banner on every module.
- MIT.
