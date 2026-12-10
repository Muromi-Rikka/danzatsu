import { createMemo, createSignal, onSettled } from "solid-js";
import {
  AgentGraph,
  type GraphCall,
  type GraphNode,
  type GraphStatus,
} from "@danzatsu/agent-ui-blocks-solid/agent-graph";
import { ModelMark } from "@danzatsu/agent-ui-blocks-solid/marks";
import { slot } from "./slot";

const SearchIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ color: "rgb(79, 176, 254)" }}>
    <path
      d="M17.5 17.5L22 22"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
    <path
      d="M20 11C20 6.02944 15.9706 2 11 2C6.02944 2 2 6.02944 2 11C2 15.9706 6.02944 20 11 20C15.9706 20 20 15.9706 20 11Z"
      stroke="currentColor"
      stroke-width="2"
      stroke-linejoin="round"
    />
  </svg>
);

const NotionIcon = () => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    style={{ color: "var(--ui-aggc-strong, var(--ui-agg-ink, #000))" }}
  >
    <path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z" />
  </svg>
);

const HubSpotIcon = () => (
  <svg viewBox="0 0 24 24" fill="#FF7A59" aria-hidden="true">
    <path d="M18.164 7.93V5.084a2.198 2.198 0 001.267-1.978v-.067A2.2 2.2 0 0017.238.845h-.067a2.2 2.2 0 00-2.193 2.193v.067a2.196 2.196 0 001.252 1.973l.013.006v2.852a6.22 6.22 0 00-2.969 1.31l.012-.01-7.828-6.095A2.497 2.497 0 104.3 4.656l-.012.006 7.697 5.991a6.176 6.176 0 00-1.038 3.446c0 1.343.425 2.588 1.147 3.607l-.013-.02-2.342 2.343a1.968 1.968 0 00-.58-.095h-.002a2.033 2.033 0 102.033 2.033 1.978 1.978 0 00-.1-.595l.005.014 2.317-2.317a6.247 6.247 0 104.782-11.134l-.036-.005zm-.964 9.378a3.206 3.206 0 113.215-3.207v.002a3.206 3.206 0 01-3.207 3.207z" />
  </svg>
);

const DatabaseIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ color: "rgb(19, 179, 160)" }}>
    <ellipse cx="12" cy="5" rx="8" ry="3" stroke="currentColor" stroke-width="2" />
    <path
      d="M20 12C20 13.6569 16.4183 15 12 15C7.58172 15 4 13.6569 4 12"
      stroke="currentColor"
      stroke-width="2"
    />
    <path
      d="M20 5V19C20 20.6569 16.4183 22 12 22C7.58172 22 4 20.6569 4 19V5"
      stroke="currentColor"
      stroke-width="2"
    />
  </svg>
);

const GitHubIcon = () => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    style={{ color: "var(--ui-aggc-strong, var(--ui-agg-ink, #181717))" }}
  >
    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
  </svg>
);

const SlackIcon = () => (
  <svg viewBox="0 0 49.883 49.877" fill="none" aria-hidden="true">
    <g transform="translate(0 0)">
      <path
        d="M18.3549 10.4784C15.4713 10.4784 13.1157 8.12279 13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V10.4784H18.3549Z"
        fill="#36C5F0"
      />
      <path
        d="M18.3575 13.12C21.2411 13.12 23.5967 15.4756 23.5967 18.3592C23.5967 21.2428 21.2411 23.5984 18.3575 23.5984H5.2392C2.35561 23.5984 0 21.2428 0 18.3592C0 15.4756 2.35561 13.12 5.2392 13.12H18.3575Z"
        fill="#36C5F0"
      />
    </g>
    <g transform="translate(26.28 0)">
      <path
        d="M13.1244 18.3592C13.1244 15.4756 15.48 13.12 18.3636 13.12C21.2472 13.12 23.6028 15.4756 23.6028 18.3592C23.6028 21.2428 21.2472 23.5984 18.3636 23.5984H13.1244V18.3592Z"
        fill="#2EB67D"
      />
      <path
        d="M10.4785 18.3575C10.4785 21.2411 8.12286 23.5967 5.23927 23.5967C2.35568 23.5967 7.4362e-05 21.2411 7.4362e-05 18.3575V5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0C8.12286 0 10.4785 2.35561 10.4785 5.2392V18.3575Z"
        fill="#2EB67D"
      />
    </g>
    <g transform="translate(0 26.28)">
      <path
        d="M10.4784 5.2392C10.4784 8.12279 8.12279 10.4784 5.2392 10.4784C2.35561 10.4784 0 8.12279 0 5.2392C0 2.35561 2.35561 0 5.2392 0H10.4784V5.2392Z"
        fill="#E01E5A"
      />
      <path
        d="M13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V18.3575C23.5941 21.2411 21.2385 23.5967 18.3549 23.5967C15.4713 23.5967 13.1157 21.2411 13.1157 18.3575V5.2392Z"
        fill="#E01E5A"
      />
    </g>
    <g transform="translate(26.28 26.28)">
      <path
        d="M5.23927 13.1157C8.12286 13.1157 10.4785 15.4713 10.4785 18.3549C10.4785 21.2385 8.12286 23.5941 5.23927 23.5941C2.35568 23.5941 7.4362e-05 21.2385 7.4362e-05 18.3549V13.1157H5.23927Z"
        fill="#ECB22E"
      />
      <path
        d="M5.23927 10.4784C2.35568 10.4784 7.4362e-05 8.12279 7.4362e-05 5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0H18.3576C21.2412 0 23.5968 2.35561 23.5968 5.2392C23.5968 8.12279 21.2412 10.4784 18.3576 10.4784H5.23927Z"
        fill="#ECB22E"
      />
    </g>
  </svg>
);

const AvatarIcon = () => (
  <svg
    viewBox="0 0 107 107"
    fill="currentColor"
    aria-hidden="true"
    style={{ width: "38%", height: "38%" }}
  >
    <path d="M106.447 67.3367C106.447 69.7104 104.523 71.6348 102.149 71.6348H75.928C73.5542 71.6348 71.6299 73.5591 71.6299 75.9329V102.16C71.6299 104.534 69.7056 106.458 67.3318 106.458H35.8198C35.8185 106.458 35.8174 106.459 35.8174 106.46C35.8174 106.462 35.8163 106.463 35.8149 106.463H4.29811C1.92433 106.463 0 104.539 0 102.165V39.1262C0 36.7525 1.92433 34.8281 4.29811 34.8281H30.5193C32.8931 34.8281 34.8174 32.9038 34.8174 30.53V4.29812C34.8174 1.92433 36.7417 0 39.1155 0H102.149C104.523 0 106.447 1.92433 106.447 4.29811V67.3367ZM35.8174 66.3425C35.8174 68.7163 37.7417 70.6406 40.1155 70.6406H66.3318C68.7056 70.6406 70.6299 68.7163 70.6299 66.3425V40.1155C70.6299 37.7417 68.7056 35.8174 66.3318 35.8174H40.1155C37.7417 35.8174 35.8174 37.7417 35.8174 40.1155V66.3425Z" />
  </svg>
);

const NOW = Date.now();
const LOOP = 14;
const STRIPE_WINDOW: [number, number] = [4.8, 13.4];

const StripeIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect width="24" height="24" rx="6" fill="#635BFF" />
    <path
      fill="#fff"
      transform="translate(5 5) scale(0.5833)"
      d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305z"
    />
  </svg>
);

const NODES: GraphNode[] = [
  {
    id: "lead",
    name: "Orchestrator",
    short: "Lead",
    kind: "agent",
    detail: "Claude Opus 5.5",
    lead: true,
    icon: slot(() => <ModelMark vendor="claude" />),
  },
  {
    id: "research",
    name: "Researcher",
    short: "Research",
    kind: "agent",
    detail: "DeepSeek V4",
    icon: slot(() => <ModelMark vendor="deepseek" />),
  },
  {
    id: "analyst",
    name: "Analyst",
    kind: "agent",
    detail: "Gemini 3.8 Pro",
    icon: slot(() => <ModelMark vendor="gemini" />),
  },
  {
    id: "coder",
    name: "Coder",
    kind: "agent",
    detail: "GPT-6 Sol",
    icon: slot(() => <ModelMark vendor="openai" />),
  },
  {
    id: "writer",
    name: "Writer",
    kind: "agent",
    detail: "DeepSeek V4",
    icon: slot(() => <ModelMark vendor="deepseek" />),
  },
  {
    id: "web",
    name: "Web search",
    short: "Search",
    kind: "tool",
    detail: "Search API",
    icon: slot(() => <SearchIcon />),
  },
  {
    id: "notion",
    name: "Notion",
    kind: "tool",
    detail: "Launch workspace",
    icon: slot(() => <NotionIcon />),
  },
  {
    id: "hubspot",
    name: "HubSpot",
    kind: "tool",
    detail: "CRM",
    icon: slot(() => <HubSpotIcon />),
  },
  {
    id: "db",
    name: "Database",
    short: "DB",
    kind: "tool",
    detail: "Postgres, read-only",
    icon: slot(() => <DatabaseIcon />),
  },
  {
    id: "github",
    name: "GitHub",
    kind: "tool",
    detail: "acme/web",
    icon: slot(() => <GitHubIcon />),
  },
  {
    id: "stripe",
    name: "Stripe",
    kind: "tool",
    detail: "Payments, test mode",
    icon: slot(() => <StripeIcon />),
  },
  {
    id: "slack",
    name: "Slack",
    kind: "tool",
    detail: "#launch",
    icon: slot(() => <SlackIcon />),
  },
  {
    id: "you",
    name: "You",
    kind: "user",
    doing: "Asked for the pricing launch",
    icon: slot(() => <AvatarIcon />),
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

export default function Page() {
  const [elapsed, setElapsed] = createSignal(0);
  let stopped = false;
  let started = 0;

  onSettled(() => {
    if (stopped || new URLSearchParams(location.search).get("bare") === "1") return;
    started = performance.now();
    const timer = window.setInterval(() => {
      if (stopped) return;
      setElapsed(Math.max(0, (performance.now() - started) / 1000 - 1.5));
    }, 100);
    return () => window.clearInterval(timer);
  });

  const freeze = () => {
    stopped = true;
  };

  const view = createMemo(() => snapshot(elapsed(), NOW));

  return (
    <div onPointerDown={freeze} onPointerCancel={freeze} onKeyDown={freeze}>
      <AgentGraph
        nodes={view().nodes}
        calls={view().calls}
        edges={view().edges}
        now={NOW + elapsed() * 1000}
      />
    </div>
  );
}
