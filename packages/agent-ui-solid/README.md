# @danzatsu/agent-ui-solid

Solid 2 base components for AI products: 47 primitives — `button`, `dialog`, `select`, `tabs` and
the rest, one directory each (`src/<slug>/`). One subpath each, so importing one never pulls the
other 46. The 81 composite blocks are published separately as `@danzatsu/agent-ui-blocks-solid`.

## Install

```sh
npm install @danzatsu/agent-ui-solid @danzatsu/agent-ui-core @ui-sdk/core @ui-sdk/solid solid-js @solidjs/web
```

`solid-js` and `@solidjs/web` are peer dependencies (`^2.0.4`). This package only supports Solid 2;
Solid 1 is not supported.

## Styles

Import the design tokens and the shared design-system layer once, at your app root:

```ts
import "@danzatsu/agent-ui-core/tokens.css";
import "@danzatsu/agent-ui-core/design-system.css";
```

Each component's stylesheet lives in `@danzatsu/agent-ui-core`: the component module imports it, so
bundlers that understand CSS imports pick it up automatically. A primitive stylesheet declares its
own `--ui-*` values, each falling back to the `--dz-*` palette, so a copied file still themes.

## Use

```tsx
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@danzatsu/agent-ui-solid/dialog";

<Button variant="outline" size="sm">Retry</Button>

<Dialog>
  <DialogTrigger>Open</DialogTrigger>
  <DialogContent>
    <DialogTitle>Run details</DialogTitle>
  </DialogContent>
</Dialog>;
```

Primitives follow the shadcn composition API with Solid's props: `class` instead of `className`,
`variant`/`size` rendered as `data-variant`/`data-size`.

Solid has no reliable child cloning, so there is no `asChild`. Compose a custom element through the
part's `render` prop instead:

```tsx
<DialogTrigger render={(props) => <a {...props} href="/runs" />}>Runs</DialogTrigger>
```

`unstyled` drops every `ui-*` class and keeps only the caller's class. Every block uses it, so a
block's styling and its `ui-*` capture contract stay exactly as shipped while its buttons, inputs,
menus and popups run on ui-sdk behavior.

`AGENT_COMPONENTS` lists the 47 primitives with their `slug`, `title`, `exportName`, `summary`,
`layer` and a lazy `load`:

```ts
import { AGENT_COMPONENTS } from "@danzatsu/agent-ui-solid/manifest";
```

## Package shape

- ESM only — no CommonJS build.
- Two artifacts per entry, selected by condition: a precompiled `dist/**/*.js` for plain bundlers (`default`), and `dist/**/*.jsx` with JSX preserved (`solid`) for the consumer's Solid compiler.
- `.d.ts` next to every entry (`types`).
- MIT.
