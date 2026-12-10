import { defineComponent, h, ref, shallowRef } from "vue";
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

/** Measured tokens per minute since 06:00, drifting a little above the plan. */
const ACTUAL = (() => {
  const plan = planLoad(RUNS, START_HOUR);
  return Array.from(
    { length: NOW - START_HOUR * 60 },
    (_, minute) => (plan.values[minute] ?? 0) * (1.12 + 0.04 * Math.sin(minute / 7)),
  );
})();

/** The plan and the measurements share one chart; drag a run to move it. */
export default defineComponent({
  name: "Example",
  setup() {
    const runs = shallowRef<PlannedRun[]>(RUNS);
    const selected = ref("research");

    return () =>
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
      });
  },
});
