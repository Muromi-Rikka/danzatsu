import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
  TemplateRef,
  viewChild,
} from "@angular/core";
import { AgentTrail } from "@danzatsu/agent-ui-blocks-angular/agent-trail";
import type { TrackStep } from "@danzatsu/agent-ui-blocks-angular/agent-trail";

type BaseStep = Omit<TrackStep, "state" | "tool"> & { tool?: { name: string } };

const BASE: BaseStep[] = [
  { id: "read", title: "Read the bug report", tool: { name: "Linear" } },
  { id: "repro", title: "Reproduce the crash", tool: { name: "Vercel" } },
  {
    id: "patch",
    title: "Patch the checkout form",
    tool: { name: "GitHub" },
    substeps: [
      { title: "Found the empty-cart case", detail: "cart.ts:142" },
      { title: "Added a guard and 2 tests", detail: "+18 −3" },
    ],
  },
  { id: "notes", title: "Write the release note", tool: { name: "Notion" } },
  { id: "pr", title: "Open a pull request", gate: true, tool: { name: "GitHub" } },
];

@Component({
  selector: "dz-example",
  imports: [AgentTrail],
  template: `
    <div style="width: 100%; max-width: 460px">
      <dz-agent-trail title="Fix the checkout crash" [steps]="steps()" />
      <ng-template #mark>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="4.5" fill="none" stroke="currentColor" stroke-width="1.2" />
        </svg>
      </ng-template>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly mark = viewChild.required<TemplateRef<unknown>>("mark");
  private readonly destroyRef = inject(DestroyRef);
  private readonly progress = signal({ index: 0, startedAt: Date.now() });

  protected readonly steps = computed<TrackStep[]>(() => {
    const logo = this.mark();
    const state = this.progress();
    return BASE.map((step, index) => {
      const tool = step.tool ? { ...step.tool, logo } : undefined;
      if (state.index >= BASE.length || index < state.index) {
        return { ...step, tool, state: "done" as const, duration: 1200 };
      }
      if (index === state.index) {
        return {
          ...step,
          tool,
          state: "running" as const,
          status: index === 0 ? "Starting" : "Working",
          startedAt: state.startedAt,
        };
      }
      return { ...step, tool, state: "pending" as const };
    });
  });

  constructor() {
    let timer = 0;
    afterNextRender(() => {
      let index = 0;
      const advance = () => {
        index += 1;
        const done = index >= BASE.length;
        this.progress.set({ index: done ? BASE.length : index, startedAt: done ? 0 : Date.now() });
        if (!done) timer = window.setTimeout(advance, 1300);
      };
      timer = window.setTimeout(advance, 1200);
    });
    this.destroyRef.onDestroy(() => window.clearTimeout(timer));
  }
}
