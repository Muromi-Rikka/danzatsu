import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from "@angular/core";
import { AgentPlan } from "@danzatsu/agent-ui-blocks-angular/agent-plan";
import type { PlanStatus, PlanStep } from "@danzatsu/agent-ui-blocks-angular/agent-plan";

const BASE: PlanStep[] = [
  {
    id: "revenue",
    title: "Pull Q3 revenue and ARR",
    detail: "Monthly revenue, ARR and net retention",
    tool: "stripe.query",
  },
  {
    id: "launches",
    title: "Summarize product launches",
    detail: "Shipped projects and adoption",
    tool: "linear.search",
  },
  {
    id: "slides",
    title: "Build the KPI slides",
    detail: "Six charts in the board template",
    tool: "slides.create",
  },
  {
    id: "memo",
    title: "Draft the board memo",
    detail: "One page, wins, risks and asks",
    tool: "docs.write",
  },
];

const STEP_MS = 1300;

@Component({
  selector: "dz-example",
  imports: [AgentPlan],
  template: `
    <div style="width: 100%; max-width: 520px">
      <dz-agent-plan
        title="Prepare the Q3 board update"
        estimate="~2 min"
        [steps]="steps()"
        [status]="status()"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly steps = signal<PlanStep[]>(
    BASE.map((step, index) => ({ ...step, status: index === 0 ? "active" : "pending" })),
  );
  protected readonly status = signal<PlanStatus>("running");
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    const timers: number[] = [];
    BASE.forEach((_, index) => {
      timers.push(
        window.setTimeout(
          () => {
            this.steps.update((current) =>
              current.map((step, at) =>
                at === index
                  ? { ...step, status: "done", duration: STEP_MS }
                  : at === index + 1
                    ? { ...step, status: "active" }
                    : step,
              ),
            );
            if (index === BASE.length - 1) this.status.set("done");
          },
          (index + 1) * STEP_MS,
        ),
      );
    });
    this.destroyRef.onDestroy(() => {
      for (const timer of timers) window.clearTimeout(timer);
    });
  }
}
