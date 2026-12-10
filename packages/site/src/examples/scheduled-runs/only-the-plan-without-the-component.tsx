import { useState } from "react";
import { planWeek, type ScheduledTask } from "@danzatsu/agent-ui-blocks/scheduled-runs";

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
  const [day, setDay] = useState(1);
  const [session, setSession] = useState(0);

  const plan = planWeek(TASKS, {
    days: DAYS.length,
    sessions: SESSIONS.length,
    now: { day, session },
    limit: 100,
    minPiece: 15,
  });

  return (
    <div style={{ display: "grid", gap: 12, width: "100%", maxWidth: 560 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
        <label style={{ display: "grid", gap: 4 }}>
          <span>Start day</span>
          <select value={day} onChange={(event) => setDay(Number(event.target.value))}>
            {DAYS.map((name, index) => (
              <option key={name} value={index}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label style={{ display: "grid", gap: 4 }}>
          <span>Start session</span>
          <select value={session} onChange={(event) => setSession(Number(event.target.value))}>
            {SESSIONS.map((name, index) => (
              <option key={name} value={index}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div style={{ display: "grid", gap: 8 }}>
        {plan.parts.map((part) => (
          <div
            key={`${part.task.id}-${part.day}-${part.session}-${part.part}`}
            style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 12 }}
          >
            <span>
              {part.task.title}
              {part.parts > 1 ? ` · part ${part.part + 1}/${part.parts}` : ""}
            </span>
            <span>{`${DAYS[part.day] ?? ""} · ${SESSIONS[part.session] ?? ""}`}</span>
          </div>
        ))}
      </div>
      <p>{`${plan.parts.length} blocks placed · ${plan.stack.length} unplaced`}</p>
    </div>
  );
}
