# @danzatsu/agent-ui-blocks-solid

Solid 2 composite components for AI products: 81 agent-UI blocks — monitors, plans, diffs,
inboxes, fleets — one subpath each. There is no barrel export.

## Install

```sh
npm install @danzatsu/agent-ui-blocks-solid @danzatsu/agent-ui-solid @danzatsu/agent-ui-core @ui-sdk/core @ui-sdk/solid solid-js @solidjs/web
```

`solid-js` and `@solidjs/web` are peers (`^2.0.4`); this package is Solid 2 only. The 47
primitives it composes are published separately as `@danzatsu/agent-ui-solid`.

## Use

```tsx
import { AgentTree } from "@danzatsu/agent-ui-blocks-solid/agent-tree";
import { AgentMonitor } from "@danzatsu/agent-ui-blocks-solid/agent-monitor";
```

Each component imports its own stylesheet from `@danzatsu/agent-ui-core/css/<slug>/<slug>.css`.
Import `@danzatsu/agent-ui-core/tokens.css` and `@danzatsu/agent-ui-core/design-system.css` once at
the app root.

`AGENT_COMPONENTS` in `@danzatsu/agent-ui-blocks-solid/manifest` lists the 81 entries with `slug`,
`title`, `exportName`, `summary` and a lazy `load`.

## Package shape

- ESM only; `.d.ts` next to every entry.
- Every entry ships twice: precompiled under the `solid` export condition and JSX-preserving under
  `default`.
- MIT.
