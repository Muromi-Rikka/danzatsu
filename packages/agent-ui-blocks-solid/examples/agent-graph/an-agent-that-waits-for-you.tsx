import { createMemo, createSignal } from "solid-js";
import {
  AgentGraph,
  type GraphCall,
  type GraphNode,
} from "@danzatsu/agent-ui-blocks-solid/agent-graph";

const NOW = Date.now();

const NODES: GraphNode[] = [
  { id: "you", name: "You", kind: "user", doing: "Asked for the launch copy" },
  {
    id: "lead",
    name: "Orchestrator",
    short: "Lead",
    kind: "agent",
    detail: "Claude Opus 5.5",
    lead: true,
  },
  { id: "writer", name: "Writer", kind: "agent", detail: "DeepSeek V4" },
  { id: "slack", name: "Slack", kind: "tool", detail: "#launch" },
];

const EDGES: [string, string][] = [
  ["you", "lead"],
  ["lead", "writer"],
  ["writer", "slack"],
  ["writer", "you"],
];

export default function Example() {
  const [approved, setApproved] = createSignal(false);

  const nodes = createMemo((): GraphNode[] =>
    NODES.map((node) => {
      if (node.id !== "writer") return node;
      return approved()
        ? Object.assign({}, node, { status: "working", doing: "Posting the announcement" })
        : Object.assign({}, node, {
            status: "waiting",
            doing: "Asks you: post the announcement?",
          });
    }),
  );

  const calls = createMemo((): GraphCall[] => {
    const list: GraphCall[] = [
      {
        id: "ask-1",
        from: "writer",
        to: "you",
        at: NOW - 2000,
        label: "Post to #launch?",
        status: approved() ? "ok" : "pending",
        ms: approved() ? 2200 : undefined,
      },
      {
        id: "lead-1",
        from: "lead",
        to: "writer",
        at: NOW - 6000,
        label: "Write and announce the copy",
        status: "ok",
        ms: 9500,
      },
    ];
    if (approved()) {
      list.push({
        id: "slack-1",
        from: "writer",
        to: "slack",
        at: NOW,
        label: "Post to #launch",
        status: "pending",
      });
    }
    return list;
  });

  return (
    <div style={{ display: "grid", gap: "10px" }}>
      <AgentGraph nodes={nodes()} calls={calls()} edges={EDGES} now={NOW} />
      <button type="button" onClick={() => setApproved((value) => !value)}>
        {approved() ? "Undo the approval" : "Approve the post"}
      </button>
    </div>
  );
}
