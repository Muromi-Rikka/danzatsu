import { ChangeDetectionStrategy, Component, computed, effect, signal } from "@angular/core";
import { AgentStateMachine } from "@danzatsu/agent-ui-blocks-angular/agent-state-machine";
import type {
  MachineState,
  MachineTransition,
} from "@danzatsu/agent-ui-blocks-angular/agent-state-machine";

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

@Component({
  selector: "dz-example",
  imports: [AgentStateMachine],
  template: `
    <dz-agent-state-machine
      [agent]="agent"
      [states]="states()"
      [transitions]="transitions()"
      [current]="current()"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly agent = { id: "atlas", name: "Atlas", model: "Claude Opus 5.5" };

  private readonly step = signal(0);
  private readonly prefix = computed(() => FLOW.slice(0, this.step() + 1).map(([id]) => id));

  protected readonly current = computed(() => this.prefix().at(-1));

  protected readonly states = computed<MachineState[]>(() =>
    STATES.map((base) => ({
      ...base,
      visits: this.prefix().filter((id) => id === base.id).length,
      time: this.prefix().includes(base.id) ? 3000 : undefined,
    })),
  );

  protected readonly transitions = computed<MachineTransition[]>(() =>
    TRANSITIONS.map((transition) => ({
      ...transition,
      count: this.prefix()
        .slice(1)
        .filter((id, index) => this.prefix()[index] === transition.from && id === transition.to)
        .length,
    })),
  );

  constructor() {
    effect((onCleanup) => {
      const step = this.step();
      const timer = window.setTimeout(
        () => this.step.update((value) => (value + 1) % FLOW.length),
        FLOW[step]?.[1] ?? 1000,
      );
      onCleanup(() => window.clearTimeout(timer));
    });
  }
}
