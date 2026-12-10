import { defineComponent, h, onScopeDispose, ref } from "vue";
import {
  FanoutGrid,
  type FanoutStatus,
  type FanoutTask,
} from "@danzatsu/agent-ui-blocks-vue/fan-out-grid";

const SEED = (n: number): number => {
  const value = Math.sin(n * 9301 + 49297) * 233280;
  return value - Math.floor(value);
};

const FIRST_WORDS = [
  "north",
  "blue",
  "bright",
  "silver",
  "cedar",
  "lumen",
  "vertex",
  "harbor",
  "pixel",
  "orbit",
  "maple",
  "atlas",
  "nimbus",
  "quartz",
  "river",
  "summit",
];

const SECOND_WORDS = [
  "wind",
  "stack",
  "labs",
  "works",
  "flow",
  "forge",
  "grid",
  "scale",
  "loop",
  "field",
  "line",
  "base",
  "path",
  "sync",
  "ware",
];

const DOMAINS = [".io", ".com", ".ai", ".co"];

const RESULTS = [
  "Series B · 214 people · CTO found",
  "Seed · 18 people · founder email found",
  "Public · 3,400 people · VP Eng found",
  "Series A · 62 people · Head of Data found",
  "Bootstrapped · 9 people · CEO found",
  "Series C · 540 people · CIO found",
];

const ERRORS = [
  "Rate limited by the enrichment API (429)",
  "The website blocked the crawler",
  "No company found for this domain",
  "Timed out after 30s",
];

const TASK_COUNT = 240;
const WORKER_COUNT = 16;
const FAILED = new Set([61, 143, 208]);
const RETRY_SPAN = 1400;
const LOOP_GAP = 4500;

interface Plan {
  id: string;
  label: string;
  worker: string;
  start: number;
  first: number;
  end: number;
  retry: boolean;
  fails: boolean;
  cost: number;
  result: string;
  error: string;
}

const PLANS: Plan[] = [];
const LANE_ENDS = Array.from({ length: WORKER_COUNT }, () => 0);
for (let index = 0; index < TASK_COUNT; index += 1) {
  const lane = LANE_ENDS.indexOf(Math.min(...LANE_ENDS));
  const start = (LANE_ENDS[lane] ?? 0) + 60;
  const duration = 650 + SEED(index) * 1300;
  const retry = SEED(index + 500) < 0.07;
  const fails = FAILED.has(index);
  const first = retry || fails ? start + duration * 0.55 : start + duration;
  const end = retry || fails ? first + 450 + duration : start + duration;
  LANE_ENDS[lane] = end;
  PLANS.push({
    id: `${index}`,
    label: `${FIRST_WORDS[index % 16] ?? ""}${SECOND_WORDS[Math.floor(index / 16) % 15] ?? ""}${DOMAINS[index % 4] ?? ""}`,
    worker: `Researcher ${lane + 1}`,
    start,
    first,
    end,
    retry,
    fails,
    cost: 0.006 + SEED(index + 900) * 0.014,
    result: RESULTS[index % RESULTS.length] ?? "",
    error: ERRORS[(index * 7) % ERRORS.length] ?? "",
  });
}

const JOB_END = PLANS.reduce((latest, plan) => Math.max(latest, plan.end), 0);
const INTRO = 1800;

function statusOf(plan: Plan, now: number, retryAt: number | null): FanoutStatus {
  if (now < plan.start) return "queued";
  if (now < plan.first) return "running";
  if (plan.retry && now < plan.end) return "retrying";
  if (!plan.fails) return "done";
  if (retryAt === null || now < retryAt) return "failed";
  if (now < retryAt + RETRY_SPAN) return "running";
  return "done";
}

function buildTasks(now: number, retryAt: number | null): FanoutTask[] {
  const tasks: FanoutTask[] = [];
  for (const plan of PLANS) {
    const status = statusOf(plan, now, retryAt);
    const base: FanoutTask = { id: plan.id, label: plan.label, status };
    if (status === "queued") {
      tasks.push(base);
      continue;
    }
    base.worker = plan.worker;
    base.start = status === "running" && plan.fails && retryAt !== null ? retryAt : plan.start;
    base.cost = plan.cost;
    if (status === "running") {
      if (plan.fails && retryAt !== null && now >= retryAt) {
        base.attempts = 3;
      } else {
        base.cost = plan.cost * ((now - plan.start) / (plan.first - plan.start));
      }
    }
    if (status === "retrying") {
      base.attempts = 2;
      base.error = plan.error;
    }
    if (status === "failed") {
      base.end = plan.end;
      base.attempts = 2;
      base.error = plan.error;
    }
    if (status === "done") {
      if (plan.fails) {
        base.start = retryAt ?? plan.start;
        base.end = (retryAt ?? plan.start) + RETRY_SPAN;
        base.attempts = 3;
        base.cost = plan.cost * 1.5;
      } else {
        base.end = plan.end;
        base.attempts = plan.retry ? 2 : 1;
      }
      base.result = plan.result;
    }
    tasks.push(base);
  }
  return tasks;
}

export default defineComponent({
  name: "DzPage",
  setup() {
    const bare = new URLSearchParams(location.search).get("bare") === "1";
    const now = ref(510);
    const retryAt = ref<number | null>(null);
    const stopped = ref(false);
    let retryRef: number | null = null;
    let nowRef = 510;

    let origin = performance.now() - 510;
    const tick = () => {
      if (stopped.value) return;
      const elapsed = performance.now() - origin;
      if (retryRef === null && elapsed > JOB_END + INTRO) {
        retryRef = elapsed;
        retryAt.value = elapsed;
      }
      if (retryRef !== null && elapsed > retryRef + RETRY_SPAN + LOOP_GAP) {
        origin = performance.now();
        retryRef = null;
        nowRef = 0;
        retryAt.value = null;
        now.value = 0;
        return;
      }
      nowRef = elapsed;
      now.value = elapsed;
    };
    const id = bare ? undefined : window.setInterval(tick, 100);
    onScopeDispose(() => window.clearInterval(id));

    const freeze = () => {
      stopped.value = true;
    };

    return () =>
      h(
        "div",
        {
          class: "gallery-stack",
          onPointerdownCapture: freeze,
          onPointercancelCapture: freeze,
          onKeydownCapture: freeze,
        },
        [
          h(FanoutGrid, {
            tasks: buildTasks(now.value, retryAt.value),
            job: "Enrich 240 leads",
            workers: WORKER_COUNT,
            now: now.value,
            onRetry: () => {
              retryRef = nowRef;
              retryAt.value = nowRef;
            },
          }),
        ],
      );
  },
});
