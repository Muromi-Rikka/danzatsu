import {
  ChangeDetectionStrategy,
  Component,
  computed,
  signal,
  TemplateRef,
  viewChild,
} from "@angular/core";
import { AgentTrail } from "@danzatsu/agent-ui-blocks-angular/agent-trail";
import type { TrackStep, TrackStepState } from "@danzatsu/agent-ui-blocks-angular/agent-trail";

type BaseStep = Omit<TrackStep, "tool"> & { tool?: { name: string } };

const STEPS: BaseStep[] = [
  {
    id: "read",
    title: "Read the bug report",
    state: "done",
    duration: 8000,
    tool: { name: "Linear" },
  },
  {
    id: "repro",
    title: "Reproduce the crash",
    state: "done",
    duration: 34_000,
    tool: { name: "Vercel" },
  },
  {
    id: "patch",
    title: "Patch the checkout form",
    state: "done",
    duration: 41_000,
    tool: { name: "GitHub" },
    substeps: [
      { title: "Found the empty-cart case", detail: "cart.ts:142" },
      { title: "Added a guard and 2 tests", detail: "+18 −3" },
    ],
  },
  {
    id: "pr",
    title: "Open a pull request",
    state: "waiting",
    gate: true,
    tool: { name: "GitHub" },
  },
];

@Component({
  selector: "dz-example",
  imports: [AgentTrail],
  template: `
    <div style="width: 100%; max-width: 460px">
      <div [attr.style]="pink">
        <dz-agent-trail
          title="Fix the checkout crash"
          [steps]="steps()"
          (onApprove)="settle($event.id, 'done')"
          (onDecline)="settle($event.id, 'declined')"
        />
      </div>
    </div>
    <ng-template #mark>
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <rect
          x="3.5"
          y="3.5"
          width="9"
          height="9"
          rx="2"
          fill="none"
          stroke="currentColor"
          stroke-width="1.2"
        />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly mark = viewChild.required<TemplateRef<unknown>>("mark");
  private readonly states = signal<Record<string, TrackStepState>>({});

  protected readonly pink = "--dz-blue: #ee3e9e;";

  protected readonly steps = computed<TrackStep[]>(() => {
    const logo = this.mark();
    const states = this.states();
    return STEPS.map((step) => ({
      ...step,
      state: states[step.id] ?? step.state,
      tool: step.tool ? { ...step.tool, logo } : undefined,
    }));
  });

  protected settle(id: string, state: TrackStepState): void {
    this.states.update((current) => ({ ...current, [id]: state }));
  }
}
