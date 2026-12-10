import { defineComponent, h, onUnmounted, shallowRef } from "vue";
import {
  AgentGraph,
  type GraphCall,
  type GraphCallStatus,
  type GraphNode,
} from "@danzatsu/agent-ui-blocks-vue/agent-graph";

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
  },
  { id: "research", name: "Researcher", short: "Research", kind: "agent", detail: "DeepSeek V4" },
  { id: "writer", name: "Writer", kind: "agent", detail: "DeepSeek V4" },
  { id: "web", name: "Web search", short: "Search", kind: "tool", detail: "Search API" },
  { id: "notion", name: "Notion", kind: "tool", detail: "Launch workspace" },
  { id: "slack", name: "Slack", kind: "tool", detail: "#launch" },
];

const EDGES: [string, string][] = [
  ["you", "lead"],
  ["lead", "research"],
  ["lead", "writer"],
  ["research", "web"],
  ["research", "notion"],
  ["writer", "notion"],
  ["writer", "slack"],
];

const SCRIPT: Omit<GraphCall, "at" | "status" | "ms">[] = [
  { id: "c1", from: "you", to: "lead", label: "Ship the new pricing page" },
  { id: "c2", from: "lead", to: "research", label: "Compare competitor pricing" },
  { id: "c3", from: "lead", to: "writer", label: "Write and announce the copy" },
  { id: "c4", from: "research", to: "web", label: "pricing linear.app" },
  { id: "c5", from: "research", to: "notion", label: "Save the comparison" },
  { id: "c6", from: "writer", to: "notion", label: "Draft the plan copy" },
  { id: "c7", from: "writer", to: "slack", label: "Post to #launch" },
];

export default defineComponent({
  name: "Example",
  setup() {
    const shown = shallowRef(1);

    const timer = setInterval(() => {
      shown.value = shown.value >= SCRIPT.length ? 1 : shown.value + 1;
    }, 900);
    onUnmounted(() => clearInterval(timer));

    return () => {
      const active = new Set<string>();
      for (const call of SCRIPT.slice(0, shown.value)) {
        active.add(call.from);
        active.add(call.to);
      }
      const nodes: GraphNode[] = NODES.map((node) => {
        if (node.kind === "user" || node.kind === "tool") return node;
        if (!active.has(node.id))
          return Object.assign({}, node, { status: "idle", doing: "Waiting for a job" });
        return Object.assign({}, node, {
          status: "working",
          doing: SCRIPT[shown.value - 1]?.label ?? "",
        });
      });

      const calls: GraphCall[] = SCRIPT.slice(0, shown.value).map((call, index) => {
        const status: GraphCallStatus = index === shown.value - 1 ? "pending" : "ok";
        return Object.assign({}, call, { at: NOW + index * 900, status, ms: 800 });
      });

      return h(AgentGraph, {
        nodes,
        calls,
        edges: EDGES,
        now: NOW + shown.value * 900,
      });
    };
  },
});
