# @danzatsu/agent-ui-core

Framework-neutral assets shared by the Danzatsu agent-UI packages: the design tokens, the design-system layer, every component stylesheet, the component metadata index and the pure helpers.

```ts
import "@danzatsu/agent-ui-core/tokens.css";
import "@danzatsu/agent-ui-core/design-system.css";
import "@danzatsu/agent-ui-core/css/agent-monitor/agent-monitor.css";
import { AGENT_COMPONENTS } from "@danzatsu/agent-ui-core/manifest";
```

Each component package (`@danzatsu/agent-ui`, `@danzatsu/agent-ui-blocks`, `@danzatsu/agent-ui-solid`,
`@danzatsu/agent-ui-blocks-solid`) depends on this package. MIT.
