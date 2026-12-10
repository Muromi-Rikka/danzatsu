import { defineComponent, h, shallowRef } from "vue";
import {
  AgentStateMachine,
  type MachineState,
  type MachineTransition,
} from "@danzatsu/agent-ui-blocks-vue/agent-state-machine";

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

export default defineComponent({
  name: "Example",
  setup() {
    const decision = shallowRef<Decision>("waiting");

    return () => {
      const states: MachineState[] = STATES.map((state) => {
        if (state.id === "ask") {
          return Object.assign({}, state, {
            description:
              decision.value === "approved"
                ? "Approved – the agent moved on."
                : decision.value === "rejected"
                  ? "Rejected – the agent went back to planning."
                  : state.description,
          });
        }
        return state;
      });

      return h("div", { style: { display: "grid", gap: "10px" } }, [
        h(AgentStateMachine, {
          agent: { id: "atlas", name: "Atlas", model: "Claude Opus 5.5" },
          states,
          transitions: TRANSITIONS,
          current:
            decision.value === "waiting" ? "ask" : decision.value === "approved" ? "tool" : "plan",
          onApprove: () => {
            decision.value = "approved";
          },
          onReject: () => {
            decision.value = "rejected";
          },
        }),
        decision.value !== "waiting"
          ? h(
              "button",
              { type: "button", onClick: () => (decision.value = "waiting") },
              "Ask again",
            )
          : null,
      ]);
    };
  },
});
