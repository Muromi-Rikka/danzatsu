import { defineComponent, h, onMounted, onScopeDispose, shallowRef } from "vue";
import {
  AgentQueue,
  type QueueJob,
  type QueueKind,
  type QueueWorker,
} from "@danzatsu/agent-ui-blocks-vue/agent-queue";
import { ModelMark } from "@danzatsu/agent-ui-blocks-vue/marks";

const NOW = Date.now();
const T0 = NOW - 96_000;

const database = h(
  "svg",
  {
    viewBox: "0 0 24 24",
    fill: "none",
    "aria-hidden": "true",
    style: { color: "rgb(0, 112, 214)" },
  },
  [
    h("ellipse", {
      cx: "12",
      cy: "6",
      rx: "7.5",
      ry: "3",
      stroke: "currentColor",
      "stroke-width": "2",
    }),
    h("path", {
      d: "M4.5 6V18C4.5 19.66 7.86 21 12 21C16.14 21 19.5 19.66 19.5 18V6",
      stroke: "currentColor",
      "stroke-width": "2",
    }),
    h("path", {
      d: "M4.5 12C4.5 13.66 7.86 15 12 15C16.14 15 19.5 13.66 19.5 12",
      stroke: "currentColor",
      "stroke-width": "2",
    }),
  ],
);

const NOTION_INNER =
  '<path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z"></path>';

const notion = h("svg", {
  viewBox: "0 0 24 24",
  fill: "currentColor",
  "aria-hidden": "true",
  style: { color: "var(--ui-agqc-strong, var(--ui-agq-ink, #000))" },
  innerHTML: NOTION_INNER,
});

const GITHUB_INNER =
  '<path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"></path>';

const github = h("svg", {
  viewBox: "0 0 24 24",
  fill: "currentColor",
  "aria-hidden": "true",
  style: { color: "var(--ui-agqc-strong, var(--ui-agq-ink, #181717))" },
  innerHTML: GITHUB_INNER,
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

const slack = h("svg", {
  viewBox: "0 0 49.883 49.877",
  fill: "none",
  "aria-hidden": "true",
  innerHTML: SLACK_INNER,
});

const WORKERS: QueueWorker[] = [
  { id: "w1", name: "DeepSeek V4", icon: h(ModelMark, { vendor: "deepseek" }) },
  { id: "w2", name: "GPT-6 Sol", icon: h(ModelMark, { vendor: "openai" }) },
  { id: "w3", name: "Gemini 3.8 Flash", icon: h(ModelMark, { vendor: "gemini" }) },
  { id: "w4", name: "Kimi K3 Turbo", icon: h(ModelMark, { vendor: "kimi" }) },
];

const HISTORY_NAMES = [
  "Summarize ticket #4821",
  "Sync the CRM",
  "Draft reply – Acme",
  "Sweep stale branches",
  "Index the wiki",
  "Triage inbox",
];

/** Queue depth every 2s across the window, traced from the demo chart. */
const DEPTH = [
  6, 13, 15, 15, 14, 12, 8, 7, 6, 5, 3, 2, 1, 4, 2, 1, 2, 3, 11, 13, 13, 13, 10, 8, 7, 5, 4, 4, 2,
  1, 5, 3, 4, 5, 8, 16, 18, 20, 17, 16, 13, 11, 11, 9, 6, 4, 2, 4, 3,
];

const WAIT_P95 = 13_000;
const LONG_WAITS = 7;
const FINISHED_JOBS = 123;
/** History has to finish before the landing job (the square in the Done bin). */
const TAIL_END = 92_600;

/**
 * Rebuild the finished jobs that drew the demo depth trace: a waiting job holds
 * one queue slot, so each contiguous span of the trace becomes a batch whose jobs
 * start one after another. Chunk lengths set the waits — the longest land on the
 * capture's 13s p95 and the count on its 78/min throughput.
 */
function historyFromDepth(depth: number[], known: QueueJob[]): QueueJob[] {
  const residual = depth.map((value, index) => {
    const at = T0 + index * 2_000;
    const covered = known.filter(
      (job) => job.enqueuedAt <= at && (job.startedAt ?? job.endedAt ?? Infinity) > at,
    ).length;
    return Math.max(0, value - covered);
  });
  const spans: [number, number][] = [];
  for (let level = 1; level <= Math.max(...residual); level += 1) {
    let start: number | null = null;
    for (let index = 0; index <= residual.length; index += 1) {
      const on = index < residual.length && residual[index]! >= level;
      if (on && start === null) start = index;
      if (!on && start !== null) {
        const from = T0 + start * 2_000;
        const until = Math.min(T0 + index * 2_000, T0 + 91_500);
        if (until > from) spans.push([from, until]);
        start = null;
      }
    }
  }
  spans.sort((a, b) => b[1] - b[0] - (a[1] - a[0]));
  const waits: [number, number][] = [];
  for (const span of spans) {
    if (waits.length < LONG_WAITS && span[1] - span[0] >= WAIT_P95 + 1_000) {
      waits.push([span[0], span[0] + WAIT_P95]);
      span[0] += WAIT_P95;
    }
  }
  const queue = spans.filter(([from, until]) => until > from);
  while (waits.length + queue.length < FINISHED_JOBS) {
    queue.sort((a, b) => b[1] - b[0] - (a[1] - a[0]));
    const [from, until] = queue.shift()!;
    const mid = Math.round((from + until) / 2);
    queue.push([from, mid], [mid, until]);
  }
  return [...waits, ...queue].map(([enqueuedAt, startedAt], index) => ({
    id: `history-${index}`,
    name: HISTORY_NAMES[index % HISTORY_NAMES.length]!,
    kind: index % 3 === 0 ? "tool" : index % 3 === 1 ? "llm" : "agent",
    status: "done",
    enqueuedAt,
    startedAt,
    endedAt: startedAt + Math.min(2_400, Math.max(400, T0 + TAIL_END - startedAt)),
  }));
}

const DEMO_JOBS: QueueJob[] = [
  {
    id: "embed-4",
    name: "Embed 240 docs · 4/5",
    kind: "tool",
    status: "done",
    enqueuedAt: NOW - 4_200,
    startedAt: NOW - 3_900,
    endedAt: NOW - 3_100,
    icon: database,
  },
  {
    id: "embed-5",
    name: "Embed 240 docs · 5/5",
    kind: "tool",
    status: "running",
    worker: "w2",
    enqueuedAt: NOW - 3_000,
    startedAt: NOW - 800,
    progress: 0.5903,
    icon: database,
  },
  {
    id: "roadmap",
    name: "Update roadmap page",
    kind: "tool",
    status: "running",
    worker: "w1",
    enqueuedAt: NOW - 3_500,
    startedAt: NOW - 500,
    progress: 0.4711,
    icon: notion,
  },
  {
    id: "open-pr",
    name: "Open PR #500",
    kind: "tool",
    status: "queued",
    enqueuedAt: NOW - 2_000,
    icon: github,
  },
  {
    id: "score-lead",
    name: "Score lead – Tailspin",
    kind: "llm",
    status: "queued",
    enqueuedAt: NOW - 1_500,
  },
  {
    id: "draft-reply",
    name: "Draft reply – Acme VIP",
    kind: "llm",
    status: "running",
    worker: "w4",
    enqueuedAt: NOW - 4_000,
    startedAt: NOW - 900,
    progress: 0.4857,
    priority: "high",
  },
  {
    id: "digest",
    name: "Post digest to #support",
    kind: "tool",
    status: "queued",
    enqueuedAt: NOW - 300,
    icon: slack,
  },
];

const HISTORY = historyFromDepth(DEPTH, DEMO_JOBS);

const JOBS: QueueJob[] = [...DEMO_JOBS, ...HISTORY];

const RATE_LIMITS = [
  { from: T0, until: T0 + 5_550, label: "Anthropic" },
  { from: NOW - 65_450, until: NOW - 56_450, label: "Anthropic" },
  { from: NOW - 31_450, until: NOW - 22_450, label: "Anthropic" },
];

/** Live chunk constants: demo.clean-Dxk4Qru0.js `P`, `N` and the event list. */
const PRE_RUN_MS = 106_000;
const CYCLE_MS = 34_000;
const LIMIT_AT_MS = 7_000;
const LIMIT_FOR_MS = 9_000;
const SIM_WINDOW_MS = 96_000;
const WARM_WORKER_MS = 300;

const SIM_WORKERS: QueueWorker[] = [
  { id: "w1", name: "DeepSeek V4", detail: "Worker 1", icon: h(ModelMark, { vendor: "deepseek" }) },
  { id: "w2", name: "GPT-6 Sol", detail: "Worker 2", icon: h(ModelMark, { vendor: "openai" }) },
  {
    id: "w3",
    name: "Gemini 3.8 Flash",
    detail: "Worker 3",
    icon: h(ModelMark, { vendor: "gemini" }),
  },
  { id: "w4", name: "Kimi K3 Turbo", detail: "Worker 4", icon: h(ModelMark, { vendor: "kimi" }) },
  { id: "w5", name: "Qwen 4 Flash", detail: "Worker 5", icon: h(ModelMark, { vendor: "qwen" }) },
  {
    id: "w6",
    name: "Gemini 3.8 Pro",
    detail: "Worker 6",
    icon: h(ModelMark, { vendor: "gemini" }),
  },
];

type SimTemplate = {
  name: (seq: number) => string;
  kind: QueueKind;
  detail?: string;
  icon?: QueueWorker["icon"];
  min: number;
  max: number;
};

type SimJob = QueueJob & { dur: number; prog: number; flaky?: boolean; fails?: boolean };

type SimState = {
  t: number;
  jobs: SimJob[];
  workers: QueueWorker[];
  free: Map<string, number>;
  limits: { from: number; until: number; label?: string }[];
  paused: boolean;
  done: number;
  failed: number;
  next: number;
  seq: number;
  rng: () => number;
  fired: Set<string>;
};

const LLM_JOBS: SimTemplate[] = [
  {
    name: (seq) => `Summarize ticket #${4821 + seq}`,
    kind: "llm",
    detail: "Zendesk",
    min: 1.6,
    max: 3,
  },
  {
    name: (seq) => `Draft reply – ${["Acme", "Globex", "Initech", "Umbrella", "Hooli"][seq % 5]}`,
    kind: "llm",
    detail: "Support inbox",
    min: 1.8,
    max: 3.2,
  },
  { name: () => "Classify 12 support emails", kind: "llm", detail: "Gmail", min: 1.6, max: 2.6 },
  {
    name: () => "Translate release notes",
    kind: "llm",
    detail: "DE, FR, JA",
    min: 2,
    max: 3.2,
  },
  {
    name: (seq) => `Write PR description #${470 + (seq % 30)}`,
    kind: "llm",
    detail: "GitHub",
    min: 1.6,
    max: 2.6,
  },
  {
    name: (seq) => `Extract invoice fields #${2190 + (seq % 40)}`,
    kind: "llm",
    detail: "PDF",
    min: 1.6,
    max: 2.8,
  },
  {
    name: (seq) => `Score lead – ${["Northwind", "Contoso", "Fabrikam", "Tailspin"][seq % 4]}`,
    kind: "llm",
    detail: "HubSpot",
    min: 1.6,
    max: 2.4,
  },
];

const TOOL_JOBS: SimTemplate[] = [
  {
    name: () => "Scrape pricing page",
    kind: "tool",
    detail: "acme.com/pricing",
    min: 0.8,
    max: 1.6,
  },
  {
    name: () => "Embed 240 docs",
    kind: "tool",
    detail: "pgvector",
    icon: database,
    min: 1.2,
    max: 1.6,
  },
  { name: () => "Sync HubSpot deals", kind: "tool", detail: "HubSpot", min: 0.7, max: 1.4 },
  {
    name: () => "Post digest to #support",
    kind: "tool",
    detail: "Slack",
    icon: slack,
    min: 0.7,
    max: 1.1,
  },
  {
    name: (seq) => `Open PR #${482 + (seq % 20)}`,
    kind: "tool",
    detail: "GitHub",
    icon: github,
    min: 0.8,
    max: 1.4,
  },
  {
    name: () => "Update roadmap page",
    kind: "tool",
    detail: "Notion",
    icon: notion,
    min: 0.7,
    max: 1.2,
  },
  { name: () => "Search docs: refunds", kind: "tool", detail: "Docs", min: 0.7, max: 1.1 },
];

const AGENT_JOBS: SimTemplate[] = [
  { name: () => "Run eval suite", kind: "agent", detail: "214 cases", min: 3.2, max: 4.6 },
  {
    name: () => "Research competitor pricing",
    kind: "agent",
    detail: "Researcher",
    min: 3.4,
    max: 4.8,
  },
  {
    name: () => "Triage new GitHub issues",
    kind: "agent",
    detail: "Triage agent",
    icon: github,
    min: 3.2,
    max: 4.4,
  },
];

/** The chunk's seeded RNG, `A(7)`: identical rolls on every load. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 1_831_565_813) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function spawn(sim: SimState, template: SimTemplate, extra: Partial<SimJob> = {}) {
  sim.seq += 1;
  const seq = sim.seq;
  const dur = (template.min + sim.rng() * (template.max - template.min)) * 1_000;
  sim.jobs.push({
    id: `j${seq}`,
    name: template.name(seq),
    kind: template.kind,
    detail: template.detail,
    icon: template.icon,
    status: "queued",
    enqueuedAt: sim.t,
    estimate: dur,
    dur,
    prog: 0,
    attempt: 1,
    maxAttempts: 3,
    ...extra,
  });
}

/** One 50 ms tick of the demo simulation, transcribed from the live chunk. */
function stepSim(sim: SimState, delta: number) {
  sim.t += delta;
  const cyclePosition = sim.t % CYCLE_MS;
  const cycle = Math.floor(sim.t / CYCLE_MS);
  const fire = (key: string, at: number, action: () => void) => {
    if (cyclePosition < at || sim.fired.has(`${cycle}:${key}`)) return;
    sim.fired.add(`${cycle}:${key}`);
    action();
  };

  fire("batch", 1_000, () => {
    for (let index = 1; index <= 5; index += 1) {
      spawn(sim, { ...TOOL_JOBS[1]!, name: () => `Embed 240 docs · ${index}/5` });
    }
  });
  fire("vip", 3_500, () =>
    spawn(
      sim,
      { ...LLM_JOBS[1]!, name: () => "Draft reply – Acme VIP", detail: "Enterprise SLA" },
      { priority: "high" },
    ),
  );
  fire("limit", LIMIT_AT_MS, () => {
    sim.limits.push({ from: sim.t, until: sim.t + LIMIT_FOR_MS, label: "Token limit 2M/min" });
  });
  fire("fanout", 10_500, () => {
    for (let index = 1; index <= 6; index += 1) {
      spawn(sim, { ...LLM_JOBS[2]!, name: () => `Classify support emails · ${index}/6` });
    }
  });
  fire("flaky", 19_000, () => spawn(sim, TOOL_JOBS[0]!, { flaky: true }));
  fire("refund", 25_000, () =>
    spawn(
      sim,
      {
        name: () => "Refund order #1193",
        kind: "tool",
        detail: "Stripe",
        min: 1,
        max: 1.3,
      },
      { fails: true, maxAttempts: 1 },
    ),
  );

  const speed = cyclePosition < 16_000 ? 1.25 : 0.62;
  while (sim.t >= sim.next) {
    const roll = sim.rng();
    const pool = roll < 0.45 ? LLM_JOBS : roll < 0.86 ? TOOL_JOBS : AGENT_JOBS;
    spawn(sim, pool[Math.floor(sim.rng() * pool.length)]!);
    sim.next += ((0.3 + sim.rng() * 1.4) * 1_000) / speed;
  }

  const limited = sim.limits.some((limit) => limit.from <= sim.t && sim.t < limit.until);
  if (!limited) {
    for (const job of sim.jobs) {
      if (job.status !== "running") continue;
      job.prog = Math.min(1, job.prog + delta / job.dur);
      job.progress = job.prog;
      if (job.prog < 1) continue;
      const worker = job.worker;
      if (job.flaky && job.attempt === 1) {
        Object.assign(job, {
          status: "queued",
          attempt: 2,
          enqueuedAt: sim.t,
          startedAt: undefined,
          worker: undefined,
          prog: 0,
          progress: 0,
          error: "Attempt 1: 504 Gateway Timeout from acme.com",
        });
        if (worker) sim.free.set(worker, sim.t + 400);
      } else if (job.fails) {
        Object.assign(job, {
          status: "failed",
          endedAt: sim.t,
          error: "The card issuer declined the refund – payments are never retried",
        });
        sim.failed += 1;
        if (worker) sim.free.set(worker, sim.t + 400);
      } else {
        Object.assign(job, { status: "done", endedAt: sim.t, error: undefined });
        sim.done += 1;
        if (worker) sim.free.set(worker, sim.t);
      }
    }
    if (!sim.paused) {
      const line = sim.jobs
        .filter((job) => job.status === "queued")
        .toSorted(
          (a, b) =>
            (a.priority === "high" ? 0 : a.priority === "low" ? 2 : 1) -
              (b.priority === "high" ? 0 : b.priority === "low" ? 2 : 1) ||
            a.enqueuedAt - b.enqueuedAt,
        );
      for (const worker of sim.workers) {
        if (
          sim.jobs.some((job) => job.status === "running" && job.worker === worker.id) ||
          sim.t - (sim.free.get(worker.id) ?? 0) < WARM_WORKER_MS
        ) {
          continue;
        }
        const next = line.shift();
        if (!next) break;
        Object.assign(next, {
          status: "running",
          worker: worker.id,
          startedAt: sim.t,
          prog: 0,
          progress: 0,
        });
      }
    }
  }

  if (sim.jobs.length > 40 && sim.seq % 8 === 0) {
    sim.jobs = sim.jobs.filter(
      (job) => job.endedAt === undefined || job.endedAt > sim.t - SIM_WINDOW_MS - 4_000,
    );
  }
  sim.limits = sim.limits.filter((limit) => limit.until > sim.t - SIM_WINDOW_MS - 4_000);
}

/** Pre-run the demo 106 s so its first painted frame is mid-cycle, like the live chunk. */
function createSim(): SimState {
  const sim: SimState = {
    t: 0,
    jobs: [],
    workers: SIM_WORKERS.slice(0, 4),
    free: new Map(),
    limits: [],
    paused: false,
    done: 0,
    failed: 0,
    next: 400,
    seq: 0,
    rng: seeded(7),
    fired: new Set(),
  };
  for (let at = 0; at < PRE_RUN_MS; at += 50) stepSim(sim, 50);
  return sim;
}

function pauseSim(sim: SimState, paused: boolean) {
  sim.paused = paused;
}

function resizeWorkers(sim: SimState, count: number) {
  if (count > sim.workers.length) {
    sim.workers = SIM_WORKERS.slice(0, count);
    return;
  }
  const cut = sim.workers[sim.workers.length - 1];
  if (cut) {
    for (const job of sim.jobs) {
      if (job.status === "running" && job.worker === cut.id) {
        Object.assign(job, {
          status: "queued",
          worker: undefined,
          startedAt: undefined,
          prog: 0,
          progress: 0,
        });
      }
    }
  }
  sim.workers = sim.workers.slice(0, count);
}

function promoteSim(sim: SimState, job: QueueJob) {
  const target = sim.jobs.find((candidate) => candidate.id === job.id);
  if (target) target.priority = "high";
}

function cancelSim(sim: SimState, job: QueueJob) {
  const target = sim.jobs.find((candidate) => candidate.id === job.id);
  if (target?.worker) sim.free.set(target.worker, sim.t);
  sim.jobs = sim.jobs.filter((candidate) => candidate.id !== job.id);
}

/** The initial state; `?bare=1` renders this and schedules nothing. */
const BareDemo = defineComponent({
  name: "BareDemo",
  setup() {
    const jobs = shallowRef<QueueJob[]>(JOBS);
    const paused = shallowRef(false);
    const teamSize = shallowRef(WORKERS.length);

    const promote = (job: QueueJob) => {
      jobs.value = jobs.value.map((candidate) =>
        candidate.id === job.id ? { ...candidate, priority: "high" as const } : candidate,
      );
    };

    const cancel = (job: QueueJob) => {
      jobs.value = jobs.value.filter((candidate) => candidate.id !== job.id);
    };

    return () =>
      h("div", { "data-motion": "off" }, [
        h(AgentQueue, {
          jobs: jobs.value,
          workers: WORKERS.slice(0, teamSize.value),
          now: NOW,
          title: "Queue",
          name: "agent-jobs",
          backpressure: 12,
          window: 96_000,
          totals: { done: 132, failed: 3 },
          rateLimits: RATE_LIMITS,
          paused: paused.value,
          onPausedChange: (next: boolean) => {
            paused.value = next;
          },
          onConcurrencyChange: (next: number) => {
            teamSize.value = next;
          },
          onPromote: promote,
          onCancel: cancel,
        }),
      ]);
  },
});

/**
 * The live storyboard: the chunk's own simulation runs on rAF in 50 ms substeps, paints
 * every 32 ms, and pauses while the page is hidden or the queue is out of view. The
 * queue's Pause, worker stepper, Promote and Cancel buttons mutate the simulation.
 */
const LiveDemo = defineComponent({
  name: "LiveDemo",
  setup() {
    const sim: SimState = createSim();
    const painted = shallowRef(0);
    const view = shallowRef<HTMLElement | null>(null);

    onMounted(() => {
      let frame = 0;
      let last = performance.now();
      let drawn = 0;
      let awake = true;
      const tick = (time: number) => {
        frame = 0;
        let left = Math.min(250, time - last);
        last = time;
        while (left > 0) {
          const slice = Math.min(50, left);
          stepSim(sim, slice);
          left -= slice;
        }
        if (time - drawn >= 32) {
          drawn = time;
          painted.value += 1;
        }
        if (awake && !document.hidden) frame = requestAnimationFrame(tick);
      };
      const start = () => {
        if (frame || !awake || document.hidden) return;
        last = performance.now();
        frame = requestAnimationFrame(tick);
      };
      const observer =
        typeof IntersectionObserver === "function"
          ? new IntersectionObserver(([entry]) => {
              awake = !!entry?.isIntersecting;
              if (awake) start();
            })
          : null;
      const node = view.value;
      if (node) observer?.observe(node);
      const onVisibility = () => {
        if (document.hidden) {
          cancelAnimationFrame(frame);
          frame = 0;
          return;
        }
        start();
      };
      document.addEventListener("visibilitychange", onVisibility);
      start();
      onScopeDispose(() => {
        cancelAnimationFrame(frame);
        observer?.disconnect();
        document.removeEventListener("visibilitychange", onVisibility);
      });
    });

    const changeWorkers = (count: number) => {
      resizeWorkers(sim, count);
      painted.value += 1;
    };

    return () =>
      h("div", { ref: view, class: "agq-demo" }, [
        h(AgentQueue, {
          jobs: sim.jobs.slice(),
          workers: sim.workers,
          now: sim.t,
          rateLimits: sim.limits,
          paused: sim.paused,
          onPausedChange: (next: boolean) => {
            pauseSim(sim, next);
            painted.value += 1;
          },
          onConcurrencyChange: changeWorkers,
          maxConcurrency: SIM_WORKERS.length,
          onPromote: (job: QueueJob) => {
            promoteSim(sim, job);
            painted.value += 1;
          },
          onCancel: (job: QueueJob) => {
            cancelSim(sim, job);
            painted.value += 1;
          },
          backpressure: 12,
          window: SIM_WINDOW_MS,
          totals: { done: sim.done, failed: sim.failed },
          name: "agent-jobs",
        }),
      ]);
  },
});

export default defineComponent({
  name: "DzPage",
  setup() {
    const bare =
      typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
    return () => h(bare ? BareDemo : LiveDemo);
  },
});
