import { useState } from "react";
import {
  AgentOverlapMap,
  type OverlapConflict,
  type OverlapPerson,
} from "@danzatsu/agent-ui-blocks/agent-overlap-map";

const PEOPLE: OverlapPerson[] = [
  { id: "priya", name: "Priya Nair", note: "Pricing page and plan limits" },
  { id: "lena", name: "Lena Vogel", note: "Billing emails" },
  { id: "marco", name: "Marco Rossi", note: "Invoice PDFs" },
  { id: "elif", name: "Elif Demir", note: "Billing docs" },
];

const CONFLICTS: OverlapConflict[] = [
  {
    id: "c1",
    label: "Contradicts",
    title: "Priya’s agent raises the Pro limit to 50 seats while Lena’s keeps 25 in the emails",
    severity: "high",
    sides: [
      { personId: "priya", agentName: "Claude Code" },
      { personId: "lena", agentName: "Codex" },
    ],
  },
  {
    id: "c7",
    label: "Contradicts",
    title: "Elif’s agent rounds invoice totals per line while Marco’s rounds once per invoice",
    severity: "high",
    sides: [
      { personId: "elif", agentName: "Gemini CLI" },
      { personId: "marco", agentName: "Gemini CLI" },
    ],
  },
  {
    id: "c5",
    label: "Same files",
    title: "Priya’s and Marco’s agents both touched tokens/colors.css",
    severity: "low",
    sides: [
      { personId: "priya", agentName: "Codex" },
      { personId: "marco", agentName: "Claude Code" },
    ],
  },
];

export default function Example() {
  const [picked, setPicked] = useState<string | null>(null);
  const pickedConflict = CONFLICTS.find((conflict) => conflict.id === picked);

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <AgentOverlapMap
        people={PEOPLE}
        conflicts={CONFLICTS}
        selectedConflictId={picked}
        onSelectConflict={setPicked}
      />
      <div style={{ display: "grid", gap: 8 }}>
        {CONFLICTS.map((conflict) => (
          <button key={conflict.id} type="button" onClick={() => setPicked(conflict.id)}>
            Open {conflict.id}
          </button>
        ))}
        <button type="button" onClick={() => setPicked(null)}>
          Close its card
        </button>
      </div>
      <p style={{ margin: 0 }}>
        {pickedConflict ? pickedConflict.title : "No conflict card is open."}
      </p>
    </div>
  );
}
