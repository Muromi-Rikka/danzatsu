import { defineComponent, h, onMounted, onScopeDispose, ref, shallowRef } from "vue";
import {
  planLoad,
  RateLimitPlanner,
  type PlannedRun,
} from "@danzatsu/agent-ui-blocks-vue/rate-limit-planner";

const START_HOUR = 6;
const NOW = 10 * 60 + 30;

const RUNS: PlannedRun[] = [
  { id: "triage", name: "Inbox triage", at: 8 * 60, peak: 46_000, rise: 45, halfLife: 70 },
  { id: "research", name: "Lead research", at: 11 * 60, peak: 82_000, rise: 60, halfLife: 90 },
  { id: "report", name: "Report writer", at: 15 * 60 + 30, peak: 74_000, rise: 55, halfLife: 100 },
  { id: "review", name: "Code review", at: 18 * 60 + 30, peak: 36_000, rise: 30, halfLife: 60 },
  {
    id: "digest",
    name: "Weekly digest",
    at: 19 * 60 + 30,
    peak: 40_000,
    rise: 40,
    halfLife: 80,
    days: "weekend",
  },
];

const ACTUAL = (() => {
  const plan = planLoad(RUNS, START_HOUR);
  const length = NOW - START_HOUR * 60;
  return Array.from(
    { length },
    (_, minute) =>
      plan.values[minute]! * (1.12 + 0.05 * Math.sin(minute / 7) + 0.03 * Math.sin(minute / 2.3)),
  );
})();

const FROM = 11 * 60;
const TO = 14 * 60 + 50;
const STEP = 5;
const TICK = 110;

function still(): boolean {
  const query = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  return query ? query.matches : false;
}

export default defineComponent({
  name: "DzPage",
  setup() {
    const runs = shallowRef<PlannedRun[]>(RUNS);
    const selected = ref("research");
    const stopped = ref(false);
    const bare =
      typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";

    let timer = 0;

    onMounted(() => {
      if (stopped.value || bare || still()) return;
      let at = FROM;
      let direction = 1;
      let hold = 6;
      timer = window.setInterval(() => {
        if (stopped.value) return;
        if (hold > 0) {
          hold -= 1;
          return;
        }
        at += direction * STEP;
        if (at >= TO || at <= FROM) {
          at = Math.min(TO, Math.max(FROM, at));
          direction = -direction;
          hold = 14;
        }
        runs.value = runs.value.map((run) => (run.id === "research" ? { ...run, at } : run));
      }, TICK);
    });

    onScopeDispose(() => window.clearInterval(timer));

    const stop = (event: Event) => {
      if (event.isTrusted) stopped.value = true;
    };

    return () =>
      h("div", { onPointerdownCapture: stop, onKeydownCapture: stop }, [
        h(RateLimitPlanner, {
          runs: runs.value,
          onRunsChange: (next: PlannedRun[]) => {
            runs.value = next;
          },
          selected: selected.value,
          onSelectedChange: (id: string) => {
            selected.value = id;
          },
          limit: 120_000,
          startHour: START_HOUR,
          now: NOW,
          actual: ACTUAL,
          checkpoint: { at: 23 * 60, label: "Nightly batch" },
        }),
      ]);
  },
});
