import { defineComponent, h, onUnmounted, shallowRef, watch } from "vue";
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
    description: "Works out the next step from the task.",
  },
  {
    id: "tool",
    label: "Calling tool",
    color: "#0ea5e9",
    col: 1,
    row: 0,
    description: "Runs search_code against billing.",
  },
  {
    id: "read",
    label: "Reading results",
    color: "#14b8a6",
    col: 2,
    row: 0,
    description: "Decides whether the result is enough.",
  },
  {
    id: "tests",
    label: "Running tests",
    color: "#84cc16",
    col: 3,
    row: 0,
    description: "Runs the billing tests.",
  },
  {
    id: "write",
    label: "Writing answer",
    color: "#ec4899",
    col: 4,
    row: 0,
    description: "Drafts the fix for the pull request.",
  },
  { id: "done", label: "Done", kind: "final", color: "#1fa855", col: 5, row: 0 },
];

const TRANSITIONS: MachineTransition[] = [
  { from: "plan", to: "tool", label: "needs data" },
  { from: "tool", to: "read", label: "tool result" },
  { from: "read", to: "tests", label: "code changed" },
  { from: "tests", to: "write", label: "all green" },
  { from: "write", to: "done", label: "sent" },
];

const FLOW: Array<[string, number]> = [
  ["plan", 1400],
  ["tool", 1800],
  ["read", 1400],
  ["tests", 1800],
  ["write", 1600],
  ["done", 2600],
];

export default defineComponent({
  name: "Example",
  setup() {
    const step = shallowRef(0);
    let timer: number | undefined;

    watch(
      step,
      (value) => {
        clearTimeout(timer);
        timer = window.setTimeout(() => {
          step.value = (value + 1) % FLOW.length;
        }, FLOW[value]?.[1] ?? 1000);
      },
      { immediate: true },
    );

    onUnmounted(() => {
      clearTimeout(timer);
    });

    return () => {
      const prefix = FLOW.slice(0, step.value + 1).map(([id]) => id);
      const states: MachineState[] = STATES.map((base) =>
        Object.assign({}, base, {
          visits: prefix.filter((id) => id === base.id).length,
          time: prefix.includes(base.id) ? 3000 : undefined,
        }),
      );
      const transitions: MachineTransition[] = TRANSITIONS.map((transition) =>
        Object.assign({}, transition, {
          count: prefix
            .slice(1)
            .filter((id, index) => prefix[index] === transition.from && id === transition.to)
            .length,
        }),
      );

      return h(AgentStateMachine, {
        agent: { id: "atlas", name: "Atlas", model: "Claude Opus 5.5" },
        states,
        transitions,
        current: prefix[prefix.length - 1],
      });
    };
  },
});
