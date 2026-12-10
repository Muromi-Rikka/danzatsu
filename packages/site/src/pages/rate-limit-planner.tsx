import { useEffect, useRef, useState } from "react";
import {
  planLoad,
  RateLimitPlanner,
  type PlannedRun,
} from "@danzatsu/agent-ui-blocks/rate-limit-planner";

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

export default function Page() {
  const [runs, setRuns] = useState<PlannedRun[]>(RUNS);
  const [selected, setSelected] = useState("research");
  const stopped = useRef(false);

  useEffect(() => {
    if (
      stopped.current ||
      new URLSearchParams(location.search).get("bare") === "1" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return undefined;
    }
    let at = FROM;
    let direction = 1;
    let hold = 6;
    const timer = window.setInterval(() => {
      if (stopped.current) return;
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
      setRuns((current) => current.map((run) => (run.id === "research" ? { ...run, at } : run)));
    }, TICK);
    return () => window.clearInterval(timer);
  }, []);

  const stop = (event: { nativeEvent: { isTrusted: boolean } }) => {
    if (event.nativeEvent.isTrusted) stopped.current = true;
  };

  return (
    <div onPointerDownCapture={stop} onKeyDownCapture={stop}>
      <RateLimitPlanner
        runs={runs}
        onRunsChange={setRuns}
        selected={selected}
        onSelectedChange={setSelected}
        limit={120_000}
        startHour={START_HOUR}
        now={NOW}
        actual={ACTUAL}
        checkpoint={{ at: 23 * 60, label: "Nightly batch" }}
      />
    </div>
  );
}
