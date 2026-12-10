import { createSignal, For } from "solid-js";
import {
  AgentOverlapMap,
  type OverlapConflict,
  type OverlapPerson,
} from "@danzatsu/agent-ui-blocks-solid/agent-overlap-map";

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
  const [picked, setPicked] = createSignal<string | null>(null);
  const pickedConflict = () => CONFLICTS.find((conflict) => conflict.id === picked());

  return (
    <div style={{ display: "grid", gap: "14px" }}>
      <AgentOverlapMap
        people={PEOPLE}
        conflicts={CONFLICTS}
        selectedConflictId={picked()}
        onSelectConflict={setPicked}
      />
      <div style={{ display: "grid", gap: "8px" }}>
        <For each={CONFLICTS}>
          {(conflict) => (
            <button type="button" onClick={() => setPicked(conflict.id)}>
              Open {conflict.id}
            </button>
          )}
        </For>
        <button type="button" onClick={() => setPicked(null)}>
          Close its card
        </button>
      </div>
      <p style={{ margin: "0px" }}>
        {pickedConflict() ? pickedConflict()!.title : "No conflict card is open."}
      </p>
    </div>
  );
}
