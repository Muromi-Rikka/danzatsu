import { createSignal, Show } from "solid-js";
import {
  AgentStateMachine,
  type MachineState,
  type MachineTransition,
} from "@danzatsu/agent-ui-blocks-solid/agent-state-machine";

const STATES: MachineState[] = [
  {
    id: "plan",
    label: "Planning",
    color: "#8b5cf6",
    col: 0,
    row: 0,
    description: "Works out the next step.",
  },
  {
    id: "ask",
    label: "Waiting for you",
    kind: "waiting",
    color: "#e8a200",
    col: 1,
    row: 0,
    description: "Needs your OK before it changes billing code.",
  },
  {
    id: "tool",
    label: "Calling tool",
    color: "#0ea5e9",
    col: 2,
    row: 0,
    description: "Runs search_code against billing.",
  },
  { id: "done", label: "Done", kind: "final", color: "#1fa855", col: 3, row: 0 },
];

const TRANSITIONS: MachineTransition[] = [
  { from: "plan", to: "ask", label: "needs approval" },
  { from: "ask", to: "tool", label: "approved" },
  { from: "tool", to: "done", label: "answered", detail: "Sent the summary to the user." },
];

type Decision = "waiting" | "approved" | "rejected";

export default function Example() {
  const [decision, setDecision] = createSignal<Decision>("waiting");

  const states = (): MachineState[] =>
    STATES.map((state) => {
      if (state.id === "ask") {
        return Object.assign({}, state, {
          description:
            decision() === "approved"
              ? "Approved – the agent moved on."
              : decision() === "rejected"
                ? "Rejected – the agent went back to planning."
                : state.description,
        });
      }
      return state;
    });

  return (
    <div style={{ display: "grid", gap: "10px" }}>
      <AgentStateMachine
        agent={{ id: "atlas", name: "Atlas", model: "Claude Opus 5.5" }}
        states={states()}
        transitions={TRANSITIONS}
        current={decision() === "waiting" ? "ask" : decision() === "approved" ? "tool" : "plan"}
        onApprove={() => setDecision("approved")}
        onReject={() => setDecision("rejected")}
      />
      <Show when={decision() !== "waiting"}>
        <button type="button" onClick={() => setDecision("waiting")}>
          Ask again
        </button>
      </Show>
    </div>
  );
}
