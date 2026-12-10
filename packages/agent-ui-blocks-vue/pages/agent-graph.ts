import { defineComponent, h, onMounted, onUnmounted, shallowRef } from "vue";
import {
  AgentGraph,
  type GraphCall,
  type GraphNode,
  type GraphStatus,
} from "@danzatsu/agent-ui-blocks-vue/agent-graph";
import { ModelMark } from "@danzatsu/agent-ui-blocks-vue/marks";
import {
  AvatarIcon,
  DatabaseIcon,
  GitHubIcon,
  HubSpotIcon,
  NotionIcon,
  SearchIcon,
  SlackIcon,
  StripeIcon,
} from "../src/agent-graph/demo-icons";

const NOW = Date.now();
const LOOP = 14;
const STRIPE_WINDOW: [number, number] = [4.8, 13.4];

const NODES: GraphNode[] = [
  {
    id: "lead",
    name: "Orchestrator",
    short: "Lead",
    kind: "agent",
    detail: "Claude Opus 5.5",
    lead: true,
    icon: h(ModelMark, { vendor: "claude" }),
  },
  {
    id: "research",
    name: "Researcher",
    short: "Research",
    kind: "agent",
    detail: "DeepSeek V4",
    icon: h(ModelMark, { vendor: "deepseek" }),
  },
  {
    id: "analyst",
    name: "Analyst",
    kind: "agent",
    detail: "Gemini 3.8 Pro",
    icon: h(ModelMark, { vendor: "gemini" }),
  },
  {
    id: "coder",
    name: "Coder",
    kind: "agent",
    detail: "GPT-6 Sol",
    icon: h(ModelMark, { vendor: "openai" }),
  },
  {
    id: "writer",
    name: "Writer",
    kind: "agent",
    detail: "DeepSeek V4",
    icon: h(ModelMark, { vendor: "deepseek" }),
  },
  {
    id: "web",
    name: "Web search",
    short: "Search",
    kind: "tool",
    detail: "Search API",
    icon: h(SearchIcon),
  },
  {
    id: "notion",
    name: "Notion",
    kind: "tool",
    detail: "Launch workspace",
    icon: h(NotionIcon),
  },
  {
    id: "hubspot",
    name: "HubSpot",
    kind: "tool",
    detail: "CRM",
    icon: h(HubSpotIcon),
  },
  {
    id: "db",
    name: "Database",
    short: "DB",
    kind: "tool",
    detail: "Postgres, read-only",
    icon: h(DatabaseIcon),
  },
  {
    id: "github",
    name: "GitHub",
    kind: "tool",
    detail: "acme/web",
    icon: h(GitHubIcon),
  },
  {
    id: "stripe",
    name: "Stripe",
    kind: "tool",
    detail: "Payments, test mode",
    icon: h(StripeIcon),
  },
  {
    id: "slack",
    name: "Slack",
    kind: "tool",
    detail: "#launch",
    icon: h(SlackIcon),
  },
  {
    id: "you",
    name: "You",
    kind: "user",
    doing: "Asked for the pricing launch",
    icon: h(AvatarIcon),
  },
];

const EDGES: [string, string][] = [
  ["you", "lead"],
  ["lead", "research"],
  ["lead", "analyst"],
  ["lead", "coder"],
  ["lead", "writer"],
  ["lead", "slack"],
  ["research", "web"],
  ["research", "notion"],
  ["analyst", "db"],
  ["analyst", "hubspot"],
  ["coder", "github"],
  ["coder", "stripe"],
  ["writer", "notion"],
  ["writer", "slack"],
  ["writer", "you"],
];

type Beat = [at: number, status: GraphStatus, doing: string];

const TIMELINES: Record<string, Beat[]> = {
  lead: [
    [0, "working", "Splitting the launch into four jobs"],
    [2, "working", "Waiting on four agents"],
    [12.4, "done", "Sent you the summary"],
  ],
  research: [
    [0, "idle", "Waiting for a job"],
    [1, "working", "Reading the pricing pages of five competitors"],
    [4.7, "working", "Saving the comparison to Notion"],
    [6.2, "done", "The comparison is in Notion"],
  ],
  analyst: [
    [0, "idle", "Waiting for a job"],
    [1.5, "working", "Counting seats and upgrades per plan"],
    [4, "working", "Reading lost deals in HubSpot"],
    [7, "done", "Sent the usage summary to the Orchestrator"],
  ],
  coder: [
    [0, "idle", "Waiting for a job"],
    [1.3, "working", "Building the pricing page on a new branch"],
    [5, "working", "Setting up prices and a coupon in Stripe"],
    [7.9, "working", "Running the checkout tests"],
    [9, "error", "2 of 14 checkout tests fail – the coupon isn't applied"],
    [10.6, "working", "Fixing the coupon and running the tests again"],
    [12.2, "done", "Opened PR #482"],
  ],
  writer: [
    [0, "idle", "Waiting for a job"],
    [1.9, "working", "Drafting the copy for the three plans"],
    [7, "waiting", "Asks you: post the announcement to #launch?"],
    [9.2, "working", "Posting the announcement"],
    [11, "done", "The announcement is live in #launch"],
  ],
};

type CallSpec = [from: string, to: string, at: number, dur: number, label: string, error?: true];

const CALLS: CallSpec[] = [
  ["you", "lead", 0, 12.2, "Ship the new pricing page"],
  ["lead", "research", 0.5, 5.6, "Compare competitor pricing"],
  ["lead", "coder", 0.8, 10.4, "Build the page and checkout"],
  ["lead", "analyst", 1.1, 6, "Pull plan usage numbers"],
  ["lead", "writer", 1.4, 9.5, "Write and announce the copy"],
  ["research", "web", 1.2, 0.9, "pricing linear.app"],
  ["research", "web", 1.9, 0.8, "pricing notion.so"],
  ["research", "web", 2.6, 0.9, "pricing vercel.com"],
  ["research", "web", 3.3, 0.7, "G2 reviews about price"],
  ["research", "web", 4, 0.8, "pricing figma.com"],
  ["research", "notion", 4.8, 0.7, "Save the comparison"],
  ["research", "notion", 5.5, 0.6, "Add the sources"],
  ["analyst", "db", 1.7, 0.9, "Seats per plan"],
  ["analyst", "hubspot", 2.1, 0.9, "Deals lost on price"],
  ["analyst", "db", 2.6, 0.8, "Revenue per seat"],
  ["analyst", "db", 3.4, 1, "Churn by plan"],
  ["analyst", "hubspot", 4.1, 0.8, "Top objections"],
  ["analyst", "db", 4.7, 0.8, "Upgrades in 90 days"],
  ["analyst", "hubspot", 6.2, 0.7, "Tag the lost deals"],
  ["coder", "github", 1.5, 0.8, "Create branch pricing-v2"],
  ["coder", "github", 2.8, 1, "Read PricingTable.tsx"],
  ["coder", "github", 4, 0.9, "Commit the new layout"],
  ["coder", "stripe", 5.3, 0.8, "Create three prices"],
  ["coder", "stripe", 6.1, 0.7, "Create coupon LAUNCH20"],
  ["coder", "stripe", 7, 0.8, "Test a checkout session"],
  ["coder", "github", 8, 1, "Run the checkout tests", true],
  ["coder", "github", 10.6, 0.8, "Fix the coupon, run again"],
  ["coder", "github", 11.5, 0.7, "Open PR #482"],
  ["writer", "notion", 2.4, 0.7, "Read the brief"],
  ["writer", "notion", 3.6, 0.8, "Draft the plan copy"],
  ["writer", "notion", 5, 0.8, "Draft the announcement"],
  ["writer", "notion", 6.1, 0.7, "Add the Analyst's numbers"],
  ["writer", "you", 7, 2.2, "Post the announcement to #launch?"],
  ["writer", "slack", 9.6, 0.7, "Post to #launch"],
  ["writer", "slack", 10.4, 0.6, "Ping @design for the hero"],
  ["lead", "slack", 12.3, 0.6, "Summary to #team"],
  ["analyst", "db", 12.8, 0.8, "Refresh the dashboard"],
  ["research", "web", 13.2, 0.6, "Check annual discounts"],
];

const costOf = (call: CallSpec, index: number): number => {
  if (call[0] === "you") return 0;
  if (call[0] === "lead") return 0.021;
  return 0.004 + ((index * 37) % 7) * 0.001;
};

const COST_BASE = new Map<string, number>();
CALLS.forEach((call, index) => {
  COST_BASE.set(call[0], (COST_BASE.get(call[0]) ?? 0) + costOf(call, index));
});

interface Snapshot {
  nodes: GraphNode[];
  calls: GraphCall[];
  edges: [string, string][];
}

function snapshot(elapsed: number, seed: number): Snapshot {
  const loop = Math.floor(elapsed / LOOP);
  const at = elapsed - loop * LOOP;
  const visible = NODES.filter(
    (node) => node.id !== "stripe" || (at >= STRIPE_WINDOW[0] && at < STRIPE_WINDOW[1]),
  );
  const visibleIds = new Set(visible.map((node) => node.id));
  const nodes: GraphNode[] = [];
  for (const node of visible) {
    const timeline = TIMELINES[node.id];
    if (!timeline) {
      nodes.push(node);
      continue;
    }
    const beat = timeline.toReversed().find((entry) => at >= entry[0]) ?? timeline[0];
    if (!beat) {
      nodes.push(node);
      continue;
    }
    const base = COST_BASE.get(node.id);
    if (base === undefined) {
      nodes.push({ ...node, status: beat[1], doing: beat[2] });
      continue;
    }
    let cost = loop * base;
    CALLS.forEach((call, index) => {
      if (call[0] === node.id && call[2] <= at) cost += costOf(call, index);
    });
    nodes.push({ ...node, status: beat[1], doing: beat[2], cost });
  }
  const calls: GraphCall[] = [];
  for (let cycle = Math.max(0, loop - 4); cycle <= loop; cycle += 1) {
    CALLS.forEach((call, index) => {
      const time = cycle * LOOP + call[2];
      if (time > elapsed || !visibleIds.has(call[0]) || !visibleIds.has(call[1])) return;
      calls.push({
        id: `${cycle}:${index}`,
        from: call[0],
        to: call[1],
        label: call[4],
        at: seed + time * 1000,
        ms: call[3] * 1000,
        status: elapsed >= time + call[3] ? (call[5] ? "error" : "ok") : "pending",
      });
    });
  }
  calls.sort((a, b) => a.at - b.at);
  return {
    nodes,
    calls,
    edges: EDGES.filter(([from, to]) => visibleIds.has(from) && visibleIds.has(to)),
  };
}

export default defineComponent({
  name: "DzPage",
  setup() {
    const bare =
      typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
    const elapsed = shallowRef(0);
    let stopped = false;
    let started = 0;
    let timer = 0;

    onMounted(() => {
      if (bare) return;
      started = performance.now();
      timer = window.setInterval(() => {
        if (stopped) return;
        elapsed.value = Math.max(0, (performance.now() - started) / 1000 - 1.5);
      }, 100);
    });
    onUnmounted(() => {
      stopped = true;
      window.clearInterval(timer);
    });

    const freeze = (event: Event) => {
      if (!event.isTrusted) return;
      stopped = true;
    };

    return () => {
      const { nodes, calls, edges } = snapshot(elapsed.value, NOW);
      return h(
        "div",
        {
          onPointerdownCapture: freeze,
          onPointercancelCapture: freeze,
          onKeydownCapture: freeze,
        },
        [h(AgentGraph, { nodes, calls, edges, now: NOW + elapsed.value * 1000 })],
      );
    };
  },
});
