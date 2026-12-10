import { createSignal, For } from "solid-js";
import {
  AgentOverlapMap,
  type OverlapConflict,
  type OverlapPerson,
} from "@danzatsu/agent-ui-blocks-solid/agent-overlap-map";

const PEOPLE: OverlapPerson[] = [
  { id: "sam", name: "Sam Ortiz", note: "Moving checkout to the new API" },
  { id: "priya", name: "Priya Nair", note: "Pricing page and plan limits" },
  { id: "lena", name: "Lena Vogel", note: "Billing emails" },
  { id: "marco", name: "Marco Rossi", note: "Invoice PDFs" },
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
    id: "c2",
    label: "Same files",
    title: "Three agents are editing billing/invoice.ts at the same time",
    severity: "high",
    sides: [
      { personId: "sam", agentName: "Codex" },
      { personId: "lena", agentName: "Codex" },
      { personId: "marco", agentName: "Gemini CLI" },
    ],
  },
  {
    id: "c3",
    label: "Same work",
    title: "Sam’s and Priya’s agents are both building the plan comparison table",
    severity: "medium",
    sides: [
      { personId: "sam", agentName: "Claude Code" },
      { personId: "priya", agentName: "Claude Code" },
    ],
  },
];

export default function Example() {
  const [lit, setLit] = createSignal<string | null>(null);
  const litConflict = () => CONFLICTS.find((conflict) => conflict.id === lit());

  return (
    <div style={{ display: "grid", gap: "14px" }}>
      <AgentOverlapMap
        people={PEOPLE}
        conflicts={CONFLICTS}
        highlightedConflictId={lit()}
        onHighlightConflict={setLit}
      />
      <div style={{ display: "grid", gap: "6px" }}>
        <For each={CONFLICTS}>
          {(conflict) => (
            <button
              type="button"
              onPointerEnter={() => setLit(conflict.id)}
              onPointerLeave={() => setLit(null)}
              onFocusIn={() => setLit(conflict.id)}
              onFocusOut={() => setLit(null)}
            >
              {conflict.severity} · {conflict.title}
            </button>
          )}
        </For>
      </div>
      <p style={{ margin: "0px" }}>
        {litConflict()
          ? `Lit on the map: ${litConflict()!.label}`
          : "Point at a row to light its conflict on the map."}
      </p>
    </div>
  );
}
