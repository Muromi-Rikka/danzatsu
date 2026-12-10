/* oxlint-disable oxc/no-map-spread */

import { createMemo } from "solid-js";
import {
  TokenFlow,
  type TokenModel,
  type TokenOutcome,
  type TokenSource,
} from "@danzatsu/agent-ui-blocks-solid/token-flow";

function Mark(props: { color: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8" fill={props.color} />
    </svg>
  );
}

const AVATAR =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 30'%3E%3Crect width='30' height='30' fill='%23c98f6b'/%3E%3Ccircle cx='15' cy='11.5' r='5.2' fill='%236b5b4d'/%3E%3Cpath d='M4.5 30c0-6.6 4.7-10.4 10.5-10.4S25.5 23.4 25.5 30z' fill='%236b5b4d'/%3E%3C/svg%3E";

const TOOL_APPS = [
  { name: "GitHub", color: "#24292f" },
  { name: "Linear", color: "#5E6AD2" },
  { name: "Notion", color: "#111" },
];

const SOURCES: TokenSource[] = [
  { id: "you", label: "You", kind: "user", avatar: AVATAR },
  { id: "agent", label: "Agent turns", kind: "agent" },
  { id: "tools", label: "Tool results", kind: "tool", total: 9 },
  { id: "files", label: "Files", kind: "file", file: "pdf" },
  { id: "memory", label: "Memory", kind: "memory" },
];

const MODELS: TokenModel[] = [{ id: "sonnet", label: "Claude Sonnet 5.5", price: 6 }];

const OUTCOMES: TokenOutcome[] = [
  { id: "done", label: "Answer delivered", tone: "delivered" },
  { id: "retry", label: "Retried", tone: "retried" },
  { id: "waste", label: "Cancelled", tone: "wasted" },
];

const LINKS = [
  { from: "you", to: "sonnet", tokens: 4200 },
  { from: "agent", to: "sonnet", tokens: 11_000 },
  { from: "tools", to: "sonnet", tokens: 104_000 },
  { from: "files", to: "sonnet", tokens: 62_000 },
  { from: "memory", to: "sonnet", tokens: 14_000 },
  { from: "sonnet", to: "done", tokens: 159_000 },
  { from: "sonnet", to: "retry", tokens: 33_200 },
  { from: "sonnet", to: "waste", tokens: 12_000 },
];

export default function Example() {
  const sources = createMemo((): TokenSource[] =>
    SOURCES.map((source) =>
      source.id === "tools"
        ? {
            ...source,
            apps: TOOL_APPS.map((app) => ({
              name: app.name,
              icon: <Mark color={app.color} />,
            })),
          }
        : source,
    ),
  );
  const models = createMemo((): TokenModel[] =>
    MODELS.map((model) => ({ ...model, logo: <Mark color="#D97757" /> })),
  );

  return (
    <TokenFlow
      title="Where the tokens came from"
      height={449}
      sources={sources()}
      models={models()}
      outcomes={OUTCOMES}
      links={LINKS}
      previous={{ tokens: 381_000, cost: 1.82 }}
    />
  );
}
