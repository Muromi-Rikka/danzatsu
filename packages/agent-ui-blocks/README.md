# @danzatsu/agent-ui-blocks

React 19 composite components for AI products: 81 agent-UI blocks — monitors, plans, diffs,
inboxes, fleets — one subpath each. There is no barrel export.

## Install

```sh
npm install @danzatsu/agent-ui-blocks @danzatsu/agent-ui @danzatsu/agent-ui-core @ui-sdk/core @ui-sdk/react react react-dom
```

`react` and `react-dom` are peers (`^19.3.1`). The 47 primitives this package composes are
published separately as `@danzatsu/agent-ui`.

## Use

```tsx
import { AgentTree } from "@danzatsu/agent-ui-blocks/agent-tree";
import { AgentMonitor } from "@danzatsu/agent-ui-blocks/agent-monitor";
```

Each component imports its own stylesheet from `@danzatsu/agent-ui-core/css/<slug>/<slug>.css`.
Import `@danzatsu/agent-ui-core/tokens.css` and `@danzatsu/agent-ui-core/design-system.css` once at
the app root.

`AGENT_COMPONENTS` in `@danzatsu/agent-ui-blocks/manifest` lists the 81 entries with `slug`, `title`,
`exportName`, `summary` and a lazy `load`.

## Package shape

- ESM only; `.d.ts` next to every entry.
- MIT.
