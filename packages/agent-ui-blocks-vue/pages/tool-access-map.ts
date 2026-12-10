import { defineComponent, h, onMounted, onScopeDispose, shallowRef, type VNode } from "vue";
import {
  ToolAccessMap,
  type AccessTool,
  type MapAgent,
  type MapAgentStatus,
  type ToolCall,
} from "@danzatsu/agent-ui-blocks-vue/tool-access-map";
import { ModelMark } from "@danzatsu/agent-ui-blocks-vue/marks";

const GITHUB_INNER =
  '<path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"></path>';

const GITHUB: VNode = h("svg", {
  viewBox: "0 0 24 24",
  fill: "currentColor",
  "aria-hidden": "true",
  style: { color: "var(--ui-tamc-strong, #181717)" },
  innerHTML: GITHUB_INNER,
});

const TERMINAL: VNode = h(
  "svg",
  {
    viewBox: "0 0 24 24",
    fill: "none",
    "aria-hidden": "true",
    style: { color: "var(--ui-tamc-strong, #000)" },
  },
  [
    h("rect", {
      x: "2.5",
      y: "3.5",
      width: "19",
      height: "17",
      rx: "4",
      stroke: "currentColor",
      "stroke-width": "2",
    }),
    h("path", {
      d: "M7 9.5l3 2.5-3 2.5M12.5 15H17",
      stroke: "currentColor",
      "stroke-width": "2",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
  ],
);

const STRIPE_INNER =
  '<rect width="24" height="24" rx="6" fill="#635BFF"></rect>\n          <path\n            fill="#fff"\n            transform="translate(5 5) scale(0.5833)"\n            d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z"\n          ></path>';

const STRIPE: VNode = h("svg", {
  viewBox: "0 0 24 24",
  "aria-hidden": "true",
  innerHTML: STRIPE_INNER,
});

const FIGMA: VNode = h("svg", { viewBox: "0 0 38 57", "aria-hidden": "true" }, [
  h("path", { d: "M19 28.5a9.5 9.5 0 1 1 19 0 9.5 9.5 0 0 1-19 0Z", fill: "#1ABCFE" }),
  h("path", { d: "M0 47.5A9.5 9.5 0 0 1 9.5 38H19v9.5a9.5 9.5 0 1 1-19 0Z", fill: "#0ACF83" }),
  h("path", { d: "M19 0v19h9.5a9.5 9.5 0 1 0 0-19H19Z", fill: "#FF7262" }),
  h("path", { d: "M0 9.5A9.5 9.5 0 0 0 9.5 19H19V0H9.5A9.5 9.5 0 0 0 0 9.5Z", fill: "#F24E1E" }),
  h("path", { d: "M0 28.5A9.5 9.5 0 0 0 9.5 38H19V19H9.5A9.5 9.5 0 0 0 0 28.5Z", fill: "#A259FF" }),
]);

const DATABASE: VNode = h(
  "svg",
  {
    viewBox: "0 0 24 24",
    fill: "none",
    "aria-hidden": "true",
    style: { color: "rgb(19, 179, 160)" },
  },
  [
    h("ellipse", {
      cx: "12",
      cy: "5",
      rx: "8",
      ry: "3",
      stroke: "currentColor",
      "stroke-width": "2",
    }),
    h("path", {
      d: "M20 12C20 13.6569 16.4183 15 12 15C7.58172 15 4 13.6569 4 12",
      stroke: "currentColor",
      "stroke-width": "2",
    }),
    h("path", {
      d: "M20 5V19C20 20.6569 16.4183 22 12 22C7.58172 22 4 20.6569 4 19V5",
      stroke: "currentColor",
      "stroke-width": "2",
    }),
  ],
);

const WEB_SEARCH: VNode = h(
  "svg",
  {
    viewBox: "0 0 24 24",
    fill: "none",
    "aria-hidden": "true",
    style: { color: "rgb(79, 176, 254)" },
  },
  [
    h("path", {
      d: "M17.5 17.5L22 22",
      stroke: "currentColor",
      "stroke-width": "2",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
    h("path", {
      d: "M20 11C20 6.02944 15.9706 2 11 2C6.02944 2 2 6.02944 2 11C2 15.9706 6.02944 20 11 20C15.9706 20 20 15.9706 20 11Z",
      stroke: "currentColor",
      "stroke-width": "2",
      "stroke-linejoin": "round",
    }),
  ],
);

const NOTION_INNER =
  '<path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z"></path>';

const NOTION: VNode = h("svg", {
  viewBox: "0 0 24 24",
  fill: "currentColor",
  "aria-hidden": "true",
  style: { color: "var(--ui-tamc-strong, #000)" },
  innerHTML: NOTION_INNER,
});

const SLACK_INNER = [
  '<g transform="translate(0 0)">\n            <path\n              d="M18.3549 10.4784C15.4713 10.4784 13.1157 8.12279 13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V10.4784H18.3549Z"',
  '\n              fill="#36C5F0"\n            ></path>\n            <path\n              d="M18.3575 13.12C21.2411 13.12 23.5967 15.4756 23.5967 18.3592C23.5967 21.2428 21.2411 23.5984 18.3575 23.5984H5.2392C2.35561 23.5984 0 21.2428 0 18.3592C0 15.4756 2.35561 13.12 5.2392 13.12H18.3575Z"',
  '\n              fill="#36C5F0"\n            ></path>\n          </g>\n          <g transform="translate(26.28 0)">\n            <path\n              d="M13.1244 18.3592C13.1244 15.4756 15.48 13.12 18.3636 13.12C21.2472 13.12 23.6028 15.4756 23.6028 18.3592C23.6028 21.2428 21.2472 23.5984 18.3636 23.5984H13.1244V18.3592Z"',
  '\n              fill="#2EB67D"\n            ></path>\n            <path\n              d="M10.4785 18.3575C10.4785 21.2411 8.12286 23.5967 5.23927 23.5967C2.35568 23.5967 7.4362e-05 21.2411 7.4362e-05 18.3575V5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0C8.12286 0 10.4785 2.35561 10.4785 5.2392V18.3575Z"',
  '\n              fill="#2EB67D"\n            ></path>\n          </g>\n          <g transform="translate(0 26.28)">\n            <path\n              d="M10.4784 5.2392C10.4784 8.12279 8.12279 10.4784 5.2392 10.4784C2.35561 10.4784 0 8.12279 0 5.2392C0 2.35561 2.35561 0 5.2392 0H10.4784V5.2392Z"',
  '\n              fill="#E01E5A"\n            ></path>\n            <path\n              d="M13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V18.3575C23.5941 21.2411 21.2385 23.5967 18.3549 23.5967C15.4713 23.5967 13.1157 21.2411 13.1157 18.3575V5.2392Z"',
  '\n              fill="#E01E5A"\n            ></path>\n          </g>\n          <g transform="translate(26.28 26.28)">\n            <path\n              d="M5.23927 13.1157C8.12286 13.1157 10.4785 15.4713 10.4785 18.3549C10.4785 21.2385 8.12286 23.5941 5.23927 23.5941C2.35568 23.5941 7.4362e-05 21.2385 7.4362e-05 18.3549V13.1157H5.23927Z"',
  '\n              fill="#ECB22E"\n            ></path>\n            <path\n              d="M5.23927 10.4784C2.35568 10.4784 7.4362e-05 8.12279 7.4362e-05 5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0H18.3576C21.2412 0 23.5968 2.35561 23.5968 5.2392C23.5968 8.12279 21.2412 10.4784 18.3576 10.4784H5.23927Z"',
  '\n              fill="#ECB22E"\n            ></path>\n          </g>',
].join("");

const SLACK: VNode = h("svg", {
  viewBox: "0 0 49.883 49.877",
  fill: "none",
  "aria-hidden": "true",
  innerHTML: SLACK_INNER,
});

const HUBSPOT_INNER =
  '<path d="M18.164 7.93V5.084a2.198 2.198 0 001.267-1.978v-.067A2.2 2.2 0 0017.238.845h-.067a2.2 2.2 0 00-2.193 2.193v.067a2.196 2.196 0 001.252 1.973l.013.006v2.852a6.22 6.22 0 00-2.969 1.31l.012-.01-7.828-6.095A2.497 2.497 0 104.3 4.656l-.012.006 7.697 5.991a6.176 6.176 0 00-1.038 3.446c0 1.343.425 2.588 1.147 3.607l-.013-.02-2.342 2.343a1.968 1.968 0 00-.58-.095h-.002a2.033 2.033 0 102.033 2.033 1.978 1.978 0 00-.1-.595l.005.014 2.317-2.317a6.247 6.247 0 104.782-11.134l-.036-.005zm-.964 9.378a3.206 3.206 0 113.215-3.207v.002a3.206 3.206 0 01-3.207 3.207z"></path>';

const HUBSPOT: VNode = h("svg", {
  viewBox: "0 0 24 24",
  fill: "#FF7A59",
  "aria-hidden": "true",
  innerHTML: HUBSPOT_INNER,
});

const TOOLS: AccessTool[] = [
  { id: "github", name: "GitHub", icon: GITHUB, description: "acme/web" },
  { id: "terminal", name: "Terminal", icon: TERMINAL, description: "Sandbox shell" },
  { id: "stripe", name: "Stripe", icon: STRIPE, description: "Test mode" },
  { id: "figma", name: "Figma", icon: FIGMA, description: "Pricing file" },
  { id: "db", name: "Database", icon: DATABASE, description: "Postgres replica" },
  { id: "web", name: "Web search", icon: WEB_SEARCH, description: "Search API" },
  { id: "notion", name: "Notion", icon: NOTION, description: "Launch workspace" },
  { id: "slack", name: "Slack", icon: SLACK, description: "#launch, #pricing" },
  { id: "hubspot", name: "HubSpot", icon: HUBSPOT, description: "CRM, read only" },
];

interface SeedCall {
  input: unknown;
  output?: unknown;
  error?: string;
  at: number;
  duration?: number;
  fail?: boolean;
}

interface SeedAgent {
  id: string;
  name: string;
  model: string;
  avatar?: VNode;
  status: MapAgentStatus;
  task: string;
  tools: string[];
  calls: Record<string, SeedCall[]>;
}

interface DemoCall extends ToolCall {
  left: number;
}

interface DemoState {
  calls: Record<string, Record<string, DemoCall[]>>;
  tick: number;
  beat: number;
  n: number;
  round: number;
}

interface Beat {
  agent: string;
  tool: string;
  input: unknown;
  output: unknown;
  ticks: number;
}

const SEED_AGENTS: SeedAgent[] = [
  {
    id: "research",
    name: "Researcher",
    model: "DeepSeek V4",
    avatar: h(ModelMark, { vendor: "deepseek" }),
    status: "running",
    task: "Compare the pricing of five competitors",
    tools: ["web", "notion", "hubspot", "slack", "db"],
    calls: {
      web: [
        {
          input: { query: "linear pricing per seat" },
          output: { results: 8, top: "linear.app/pricing" },
          at: 41_000,
          duration: 880,
        },
        {
          input: { query: "notion plans 2026" },
          output: { results: 6, top: "notion.com/pricing" },
          at: 63_000,
          duration: 920,
        },
      ],
      notion: [
        {
          input: { query: "Competitor pricing" },
          output: { pages: ["Pricing teardown", "Q3 win/loss"] },
          at: 88_000,
          duration: 610,
        },
      ],
      hubspot: [
        {
          input: { stage: "closed lost", reason: "price" },
          output: { deals: 38, avg_seats: 12 },
          at: 120_000,
          duration: 1_400,
        },
      ],
      db: [
        {
          input: { sql: "select plan, count(*) from accounts group by plan" },
          error: "permission denied for table accounts",
          at: 151_000,
          duration: 340,
          fail: true,
        },
      ],
    },
  },
  {
    id: "coder",
    name: "Coder",
    model: "GPT-6 Sol",
    avatar: h(ModelMark, { vendor: "openai" }),
    status: "running",
    task: "Build the pricing page and wire up checkout",
    tools: ["github", "terminal", "stripe", "figma", "db", "web"],
    calls: {
      github: [
        {
          input: { branch: "pricing-page", from: "main" },
          output: { ref: "refs/heads/pricing-page" },
          at: 52_000,
          duration: 450,
        },
        {
          input: { path: "app/pricing/page.tsx", lines: 184 },
          output: { sha: "4b1e09a" },
          at: 140_000,
          duration: 520,
        },
      ],
      terminal: [
        {
          input: { cmd: "npm test -- checkout" },
          error: "2 of 14 tests failed – coupon codes aren't applied",
          at: 182_000,
          duration: 21_400,
          fail: true,
        },
      ],
      stripe: [
        {
          input: { product: "prod_pro", active: true },
          output: [
            { id: "price_monthly", unit_amount: 1900 },
            { id: "price_yearly", unit_amount: 18_000 },
          ],
          at: 97_000,
          duration: 730,
        },
      ],
      figma: [
        {
          input: { frame: "Pricing / Desktop" },
          output: { node: "412:96", layers: 38 },
          at: 70_000,
          duration: 1_200,
        },
      ],
      db: [
        {
          input: { sql: "select count(*) from coupons where active" },
          output: [{ count: 3 }],
          at: 164_000,
          duration: 280,
        },
      ],
    },
  },
  {
    id: "writer",
    name: "Writer",
    model: "DeepSeek V4",
    avatar: h(ModelMark, { vendor: "deepseek" }),
    status: "waiting",
    task: "Write the copy for the three plans",
    tools: ["notion", "slack", "figma", "web"],
    calls: {
      notion: [
        {
          input: { page: "Plan names" },
          output: { blocks: 14, comments: 3 },
          at: 76_000,
          duration: 540,
        },
      ],
      slack: [
        {
          input: {
            channel: "#launch",
            text: "Formal or friendly plan names? Both drafts are in Notion.",
          },
          output: { ok: true, ts: "1730.4211" },
          at: 133_000,
          duration: 390,
        },
      ],
    },
  },
  {
    id: "analyst",
    name: "Analyst",
    model: "Gemini 3.8 Pro",
    avatar: h(ModelMark, { vendor: "gemini" }),
    status: "running",
    task: "Sum up 120 G2 reviews that mention price",
    tools: ["hubspot", "db", "notion"],
    calls: {
      hubspot: [
        {
          input: { tickets: "tag:pricing", limit: 120 },
          output: { tickets: 120, negative: 41 },
          at: 58_000,
          duration: 2_100,
        },
      ],
    },
  },
];

const BEATS: Beat[] = [
  {
    agent: "coder",
    tool: "terminal",
    input: { cmd: "npm test -- checkout" },
    output: { passed: 14, failed: 0 },
    ticks: 4,
  },
  {
    agent: "research",
    tool: "web",
    input: { query: "vercel pro plan price per seat" },
    output: { results: 7, top: "vercel.com/pricing" },
    ticks: 2,
  },
  {
    agent: "analyst",
    tool: "db",
    input: { sql: "select theme, count(*) from reviews group by theme" },
    output: [
      { theme: "price", count: 41 },
      { theme: "seats", count: 22 },
    ],
    ticks: 3,
  },
  {
    agent: "coder",
    tool: "github",
    input: { commit: "Apply coupon codes at checkout", files: 3 },
    output: { sha: "9f3c2e1" },
    ticks: 2,
  },
  {
    agent: "writer",
    tool: "notion",
    input: { page: "Plan names", text: "Starter, Team, Scale" },
    output: { ok: true },
    ticks: 2,
  },
  {
    agent: "research",
    tool: "slack",
    input: { channel: "#pricing", text: "Teardown of five competitors is in Notion" },
    output: { ok: true, ts: "1730.4388" },
    ticks: 2,
  },
  {
    agent: "coder",
    tool: "stripe",
    input: { coupon: "LAUNCH20", percent_off: 20, duration: "once" },
    output: { id: "LAUNCH20", valid: true },
    ticks: 2,
  },
  {
    agent: "analyst",
    tool: "notion",
    input: { page: "Review summary", blocks: 9 },
    output: { url: "notion.so/review-summary" },
    ticks: 2,
  },
  {
    agent: "writer",
    tool: "figma",
    input: { layer: "Plan / Name", text: "Scale" },
    output: { updated: 3 },
    ticks: 2,
  },
  {
    agent: "coder",
    tool: "github",
    input: { pull_request: "Pricing page", base: "main" },
    output: { number: 482, checks: "passing" },
    ticks: 3,
  },
];

const TICK_MS = 900;
const BEAT_EVERY = 2;
const CLOCK_START = 190_000;
const CLOCK_STEP = 2_600;
const MAX_ROUNDS = 5;

function seedState(): DemoState {
  let n = 0;
  const calls: DemoState["calls"] = {};
  for (const agent of SEED_AGENTS) {
    const byTool: Record<string, DemoCall[]> = {};
    for (const tool of agent.tools) {
      byTool[tool] = (agent.calls[tool] ?? []).map((call) => {
        n += 1;
        return {
          id: `s${n}`,
          status: call.fail ? "failed" : "done",
          input: call.input,
          output: call.output,
          error: call.error,
          at: call.at,
          duration: call.duration,
          left: 0,
        };
      });
    }
    calls[agent.id] = byTool;
  }
  return { calls, tick: 0, beat: 0, n, round: 0 };
}

function appended(state: DemoState, agent: string, tool: string, call: DemoCall): DemoState {
  const tools = state.calls[agent] ?? {};
  return {
    ...state,
    n: state.n + 1,
    calls: {
      ...state.calls,
      [agent]: { ...tools, [tool]: [...(tools[tool] ?? []), call] },
    },
  };
}

export default defineComponent({
  name: "DzPage",
  setup() {
    const bare =
      typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
    let stopped = false;
    const state = shallowRef<DemoState>(seedState());
    let timer: number | undefined;

    onMounted(() => {
      if (stopped || bare) return;
      timer = window.setInterval(() => {
        if (stopped) return;
        const current = state.value;
        const tick = current.tick + 1;
        const clock = CLOCK_START + tick * CLOCK_STEP;
        let running = false;
        const calls: DemoState["calls"] = {};
        for (const agent of SEED_AGENTS) {
          const byTool = current.calls[agent.id] ?? {};
          const nextTools: Record<string, DemoCall[]> = {};
          for (const tool of agent.tools) {
            nextTools[tool] = (byTool[tool] ?? []).map((call): DemoCall => {
              if (call.status !== "running") return call;
              if (call.left > 1) {
                running = true;
                return {
                  id: call.id,
                  status: call.status,
                  input: call.input,
                  output: call.output,
                  error: call.error,
                  at: call.at,
                  duration: call.duration,
                  replay: call.replay,
                  left: call.left - 1,
                };
              }
              return {
                id: call.id,
                status: call.error ? "failed" : "done",
                input: call.input,
                output: call.output,
                error: call.error,
                at: call.at,
                duration: (call.duration ?? 0) + Math.round(clock - (call.at ?? clock)),
                replay: call.replay,
                left: 0,
              };
            });
          }
          calls[agent.id] = nextTools;
        }
        let next: DemoState = { ...current, calls, tick };
        if (tick % BEAT_EVERY === 0 && current.beat < BEATS.length) {
          const beat = BEATS[current.beat]!;
          next = appended({ ...next, beat: current.beat + 1 }, beat.agent, beat.tool, {
            id: `b${current.n + 1}`,
            status: "running",
            input: beat.input,
            output: beat.output,
            at: clock,
            left: beat.ticks,
          });
          running = true;
        }
        if (next.beat >= BEATS.length && !running) {
          if (next.round + 1 < MAX_ROUNDS) {
            state.value = { ...next, round: next.round + 1 };
            return;
          }
          state.value = seedState();
          return;
        }
        state.value = next;
      }, TICK_MS);
    });

    onScopeDispose(() => {
      window.clearInterval(timer);
    });

    const stop = () => {
      stopped = true;
    };

    return () => {
      const current = state.value;
      const agents: MapAgent[] = SEED_AGENTS.map((agent) => {
        const byTool = current.calls[agent.id] ?? {};
        const running = Object.values(byTool).some((list) =>
          list.some((call) => call.status === "running"),
        );
        const upcoming = BEATS.slice(current.beat).some((beat) => beat.agent === agent.id);
        const status: MapAgentStatus = running
          ? "running"
          : agent.status === "running" && !upcoming && current.beat >= BEATS.length
            ? "done"
            : agent.status;
        return {
          id: agent.id,
          name: agent.name,
          model: agent.model,
          avatar: agent.avatar,
          status,
          task: agent.task,
          tools: agent.tools.map((id) => ({ id, calls: byTool[id] ?? [] })),
        };
      });

      return h("div", { onPointerdownCapture: stop, onKeydownCapture: stop }, [
        h(ToolAccessMap, {
          agents,
          tools: TOOLS,
          defaultAgent: "coder",
          onReplay: (call: ToolCall, input: unknown, tool: AccessTool, agent: MapAgent) => {
            const length = state.value;
            state.value = appended(length, agent.id, tool.id, {
              id: `r${length.n + 1}`,
              status: "running",
              input,
              output: call.output ?? { ok: true },
              at: CLOCK_START + length.tick * CLOCK_STEP,
              left: 2,
              replay: true,
            });
          },
        }),
      ]);
    };
  },
});
