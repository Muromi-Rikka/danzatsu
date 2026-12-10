import { ChangeDetectionStrategy, Component, computed, signal } from "@angular/core";
import { AgentStateMachine } from "@danzatsu/agent-ui-blocks-angular/agent-state-machine";
import type {
  MachineState,
  MachineTransition,
} from "@danzatsu/agent-ui-blocks-angular/agent-state-machine";

type MachineSelection = { state: MachineState } | { transition: MachineTransition } | null;

const STATES: MachineState[] = [
  {
    id: "plan",
    label: "Planning",
    color: "#8b5cf6",
    col: 0,
    row: 0,
    description: "Picks the next step.",
  },
  {
    id: "tool",
    label: "Calling tool",
    color: "#0ea5e9",
    col: 1,
    row: 0,
    description: "Runs search_code.",
  },
  {
    id: "tests",
    label: "Running tests",
    color: "#84cc16",
    col: 2,
    row: 0,
    description: "Tests the change.",
  },
  {
    id: "fix",
    label: "Fixing error",
    kind: "error",
    color: "#e5484d",
    col: 2,
    row: 2,
    description: "A test failed – patches the change.",
  },
  {
    id: "read",
    label: "Reading results",
    color: "#14b8a6",
    col: 1,
    row: 1,
    description: "Weighs what came back.",
  },
  { id: "done", label: "Done", kind: "final", color: "#1fa855", col: 3, row: 1 },
];

const TRANSITIONS: MachineTransition[] = [
  { from: "plan", to: "tool", label: "needs data" },
  { from: "plan", to: "read", label: "recall", detail: "Checks what it learned last time." },
  { from: "tool", to: "read", label: "tool result" },
  { from: "read", to: "tests", label: "code changed" },
  {
    from: "tests",
    to: "fix",
    label: "failing",
    detail: "test_invoice_totals: expected 104.99, got 105.00",
  },
  { from: "fix", to: "tests", label: "patched" },
  { from: "tests", to: "done", label: "all green" },
];

@Component({
  selector: "dz-example",
  imports: [AgentStateMachine],
  template: `
    <div style="display: grid; gap: 10px">
      <dz-agent-state-machine
        [agent]="agent"
        [states]="states"
        [transitions]="transitions"
        current="tests"
        (onSelect)="selection.set($event)"
      />
      <p style="margin: 0">{{ caption() }}</p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly agent = { id: "atlas", name: "Atlas", model: "Claude Opus 5.5" };
  protected readonly states = STATES;
  protected readonly transitions = TRANSITIONS;
  protected readonly selection = signal<MachineSelection>(null);

  protected readonly caption = computed(() => {
    const selection = this.selection();
    if (!selection) return "Click a state or a transition to inspect it.";
    return "transition" in selection
      ? `${selection.transition.from} → ${selection.transition.to}: ${selection.transition.label}`
      : `${selection.state.label} – ${selection.state.description ?? ""}`;
  });
}
