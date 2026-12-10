import { defineComponent, h } from "vue";
import {
  RateLimitPlanner,
  type PlannedRun,
} from "@danzatsu/agent-ui-blocks-vue/rate-limit-planner";

const RUNS: PlannedRun[] = [
  { id: "triage", name: "Inbox triage", at: 8 * 60, peak: 46_000, rise: 45, halfLife: 70 },
  { id: "research", name: "Lead research", at: 10 * 60 + 20, peak: 72_000, rise: 60, halfLife: 90 },
  { id: "report", name: "Report writer", at: 14 * 60 + 10, peak: 68_000, rise: 55, halfLife: 100 },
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

/** Uncontrolled: the planner keeps its own runs and warns at 70% of the limit. */
export default defineComponent({
  name: "Example",
  setup() {
    return () => h(RateLimitPlanner, { defaultRuns: RUNS, limit: 90_000, buffer: 0.7 });
  },
});
