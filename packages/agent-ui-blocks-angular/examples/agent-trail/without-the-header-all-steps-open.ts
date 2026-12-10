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
    duration: 6200,
    tool: { name: "Linear" },
  },
  {
    id: "repro",
    title: "Reproduce the crash",
    state: "done",
    duration: 28_000,
    tool: { name: "Vercel" },
  },
  {
    id: "patch",
    title: "Patch the checkout form",
    state: "running",
    status: "Editing",
    startedAt: Date.now() - 21_000,
    tool: { name: "GitHub" },
    substeps: [
      { title: "Found the empty-cart case", detail: "cart.ts:142" },
      { title: "Added a guard and 2 tests", state: "running", detail: "+18 −3" },
    ],
  },
  { id: "notes", title: "Write the release note", state: "pending", tool: { name: "Notion" } },
  {
    id: "pr",
    title: "Open a pull request",
    state: "waiting",
    gate: true,
    tool: { name: "GitHub" },
  },
];

const ALL = STEPS.map((step) => step.id);

@Component({
  selector: "dz-example",
  imports: [AgentTrail],
  template: `
    <div style="width: 100%; max-width: 460px">
      <dz-agent-trail
        [steps]="steps()"
        [expanded]="expanded()"
        (onExpandedChange)="expanded.set($event)"
        (onApprove)="settle($event.id, 'done')"
        (onDecline)="settle($event.id, 'declined')"
      />
    </div>
    <ng-template #mark>
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path
          d="M3 8.5 6.5 12 13 4.5"
          fill="none"
          stroke="currentColor"
          stroke-width="1.4"
          stroke-linecap="round"
        />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly mark = viewChild.required<TemplateRef<unknown>>("mark");
  private readonly states = signal<Record<string, TrackStepState>>({});
  protected readonly expanded = signal<string[]>(ALL);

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
