import { For, createMemo, createSignal } from "solid-js";
import { planWeek, type ScheduledTask } from "@danzatsu/agent-ui-blocks-solid/scheduled-runs";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const SESSIONS = ["07:00", "12:00", "17:00"];

const TASKS: ScheduledTask[] = [
  { id: "prs", title: "Review open PRs", usage: 45, at: { day: 1, session: 0 } },
  { id: "metrics", title: "Weekly metrics", usage: 60, at: { day: 1, session: 1 } },
  { id: "oauth", title: "Migrate auth", usage: 60 },
  { id: "flaky", title: "Fix flaky tests", usage: 35 },
  { id: "support", title: "Cluster tickets", usage: 40 },
  { id: "changelog", title: "November changelog", usage: 25 },
];

/** `planWeek` returns the plan itself, so you can render it however you like. */

export default function Example() {
  const [day, setDay] = createSignal(1);
  const [session, setSession] = createSignal(0);

  const plan = createMemo(() =>
    planWeek(TASKS, {
      days: DAYS.length,
      sessions: SESSIONS.length,
      now: { day: day(), session: session() },
      limit: 100,
      minPiece: 15,
    }),
  );

  return (
    <div style={{ display: "grid", gap: "12px", width: "100%", "max-width": "560px" }}>
      <div style={{ display: "flex", "flex-wrap": "wrap", gap: "12px" }}>
        <label style={{ display: "grid", gap: "4px" }}>
          <span>Start day</span>
          <select value={day()} onChange={(event) => setDay(Number(event.target.value))}>
            <For each={DAYS}>{(name, index) => <option value={index()}>{name}</option>}</For>
          </select>
        </label>
        <label style={{ display: "grid", gap: "4px" }}>
          <span>Start session</span>
          <select value={session()} onChange={(event) => setSession(Number(event.target.value))}>
            <For each={SESSIONS}>{(name, index) => <option value={index()}>{name}</option>}</For>
          </select>
        </label>
      </div>
      <div style={{ display: "grid", gap: "8px" }}>
        <For
          each={plan().parts}
          keyed={(part) => `${part.task.id}-${part.day}-${part.session}-${part.part}`}
        >
          {(part) => (
            <div style={{ display: "grid", "grid-template-columns": "1fr auto", gap: "12px" }}>
              <span>
                {part().task.title}
                {part().parts > 1 ? ` · part ${part().part + 1}/${part().parts}` : ""}
              </span>
              <span>{`${DAYS[part().day] ?? ""} · ${SESSIONS[part().session] ?? ""}`}</span>
            </div>
          )}
        </For>
      </div>
      <p>{`${plan().parts.length} blocks placed · ${plan().stack.length} unplaced`}</p>
    </div>
  );
}
