import { Show, createSignal } from "solid-js";
import {
  AgentGraph,
  type GraphCall,
  type GraphNode,
} from "@danzatsu/agent-ui-blocks-solid/agent-graph";

const NOW = Date.now();

const NODES: GraphNode[] = [
  { id: "you", name: "You", kind: "user", doing: "Asked for the pricing launch" },
  {
    id: "lead",
    name: "Orchestrator",
    short: "Lead",
    kind: "agent",
    detail: "Claude Opus 5.5",
    lead: true,
    status: "working",
  },
  {
    id: "research",
    name: "Researcher",
    short: "Research",
    kind: "agent",
    detail: "DeepSeek V4",
    status: "done",
    cost: 0.027,
  },
  {
    id: "writer",
    name: "Writer",
    kind: "agent",
    detail: "DeepSeek V4",
    status: "waiting",
    cost: 0.018,
  },
  { id: "web", name: "Web search", short: "Search", kind: "tool", detail: "Search API" },
  { id: "slack", name: "Slack", kind: "tool", detail: "#launch" },
];

const EDGES: [string, string][] = [
  ["you", "lead"],
  ["lead", "research"],
  ["lead", "writer"],
  ["research", "web"],
  ["writer", "slack"],
  ["writer", "you"],
];

const CALLS: GraphCall[] = [
  {
    id: "c1",
    from: "you",
    to: "lead",
    label: "Ship the new pricing page",
    at: NOW - 7000,
    status: "ok",
    ms: 12200,
  },
  {
    id: "c2",
    from: "lead",
    to: "research",
    label: "Compare competitor pricing",
    at: NOW - 6000,
    status: "ok",
    ms: 5600,
  },
  {
    id: "c3",
    from: "research",
    to: "web",
    label: "pricing linear.app",
    at: NOW - 4500,
    status: "ok",
    ms: 900,
  },
  {
    id: "c4",
    from: "writer",
    to: "you",
    label: "Post to #launch?",
    at: NOW - 1500,
    status: "pending",
  },
];

export default function Example() {
  const [node, setNode] = createSignal<GraphNode | null>(null);

  return (
    <div style={{ display: "grid", gap: "10px" }}>
      <AgentGraph
        nodes={NODES}
        calls={CALLS}
        edges={EDGES}
        now={NOW}
        onSelect={(next) => setNode(() => next)}
      />
      <Show
        when={node()}
        fallback={<p style={{ margin: "0" }}>Click any node to open your own log panel.</p>}
      >
        {(current) => (
          <p style={{ margin: "0" }}>
            Log for {current().name}: {current().status ?? "idle"} ·{" "}
            {current().doing ?? "no activity"}
            {current().cost !== undefined ? ` · $${current().cost!.toFixed(3)}` : ""}
          </p>
        )}
      </Show>
    </div>
  );
}
