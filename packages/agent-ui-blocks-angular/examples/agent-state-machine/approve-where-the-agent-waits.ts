import { ChangeDetectionStrategy, Component, computed, signal } from "@angular/core";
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

@Component({
  selector: "dz-example",
  imports: [AgentStateMachine],
  template: `
    <div style="display: grid; gap: 10px">
      <dz-agent-state-machine
        [agent]="agent"
        [states]="states()"
        [transitions]="transitions"
        [current]="current()"
        (onApprove)="decided('approved')"
        (onReject)="decided('rejected')"
      />
      @if (decision() !== "waiting") {
        <button type="button" (click)="decision.set('waiting')">Ask again</button>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly agent = { id: "atlas", name: "Atlas", model: "Claude Opus 5.5" };
  protected readonly transitions = TRANSITIONS;
  protected readonly decision = signal<Decision>("waiting");

  protected readonly states = computed<MachineState[]>(() =>
    STATES.map((state) => {
      if (state.id !== "ask") return state;
      return {
        ...state,
        description:
          this.decision() === "approved"
            ? "Approved – the agent moved on."
            : this.decision() === "rejected"
              ? "Rejected – the agent went back to planning."
              : state.description,
      };
    }),
  );

  protected readonly current = computed(() =>
    this.decision() === "waiting" ? "ask" : this.decision() === "approved" ? "tool" : "plan",
  );

  protected decided(next: Decision): void {
    this.decision.set(next);
  }
}
