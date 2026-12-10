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
  { id: "ava", name: "Ava Chen", note: "Design tokens" },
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
    id: "c3",
    label: "Same work",
    title: "Sam’s and Priya’s agents are both building the plan comparison table",
    severity: "medium",
    sides: [
      { personId: "sam", agentName: "Claude Code" },
      { personId: "priya", agentName: "Claude Code" },
    ],
  },
  {
    id: "c4",
    label: "Out of sync",
    title: "Marco’s agent still uses the old price IDs Priya’s agent replaced this morning",
    severity: "medium",
    sides: [
      { personId: "marco", agentName: "Gemini CLI" },
      { personId: "priya", agentName: "Claude Code" },
    ],
  },
  {
    id: "c5",
    label: "Same files",
    title: "Sam’s and Ava’s agents both touched tokens/colors.css",
    severity: "low",
    sides: [
      { personId: "sam", agentName: "Codex" },
      { personId: "ava", agentName: "Claude Code" },
    ],
  },
];

export default function Example() {
  const [person, setPerson] = createSignal<string | null>("priya");

  return (
    <div style={{ display: "grid", gap: "14px" }}>
      <AgentOverlapMap
        people={PEOPLE}
        conflicts={CONFLICTS}
        selectedPersonId={person()}
        onSelectPerson={setPerson}
      />
      <div style={{ display: "grid", gap: "8px" }}>
        <For each={PEOPLE.slice(0, 4)}>
          {(entry) => (
            <button type="button" onClick={() => setPerson(entry.id)}>
              {entry.name}
            </button>
          )}
        </For>
      </div>
      <p style={{ margin: "0px" }}>
        {person()
          ? `Open agent card for ${PEOPLE.find((entry) => entry.id === person())?.name ?? person()}.`
          : "No agent card is open."}
      </p>
    </div>
  );
}
