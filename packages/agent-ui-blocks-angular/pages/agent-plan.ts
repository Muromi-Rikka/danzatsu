import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  signal,
} from "@angular/core";
import { AgentPlan } from "@danzatsu/agent-ui-blocks-angular/agent-plan";
import type {
  PlanStatus,
  PlanStep,
  PlanStepStatus,
} from "@danzatsu/agent-ui-blocks-angular/agent-plan";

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
  {
    id: "send",
    title: "Send the draft to Maya for review",
    tool: "gmail.draft",
  },
];

const DURATION: Record<string, number> = {
  revenue: 1300,
  launches: 1100,
  memo: 1300,
  slides: 1400,
  send: 900,
};

const FAILURE = "Slides API timed out after 30s";

function stripped(step: PlanStep): PlanStep {
  return { id: step.id, title: step.title, detail: step.detail, tool: step.tool };
}

function settled(steps: PlanStep[], index: number, status: PlanStepStatus): PlanStep[] {
  return steps.map((step, at) => {
    if (at === index) {
      return status === "done"
        ? { ...step, status, duration: DURATION[step.id] ?? 0 }
        : { ...step, status };
    }
    if (status === "done" && at === index + 1) return { ...step, status: "active" };
    return step;
  });
}

@Component({
  selector: "dz-page",
  imports: [AgentPlan],
  template: `
    <div (pointerdown)="stop()" (pointercancel)="stop()">
      <dz-agent-plan
        title="Prepare the Q3 board update"
        estimate="~2 min"
        [steps]="steps()"
        [status]="status()"
        (onChange)="onSteps($event)"
        [onRun]="startRun"
        [onCancel]="noop"
        [onRetry]="retryFrom"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly status = signal<PlanStatus>("draft");
  protected readonly steps = signal<PlanStep[]>(BASE);
  protected readonly round = signal(0);
  protected readonly noop = () => {};

  private readonly destroyRef = inject(DestroyRef);
  private readonly bare = new URLSearchParams(location.search).get("bare") === "1";
  private stopped = false;
  private readonly timers: number[] = [];

  constructor() {
    this.destroyRef.onDestroy(() => {
      for (const timer of this.timers) window.clearTimeout(timer);
    });

    effect((onCleanup) => {
      this.round();
      if (this.stopped || this.bare) return;
      let pending = 0;
      let step = 0;
      const actions: Array<[number, () => void]> = [
        [1200, () => this.swap()],
        [1400, () => this.startRun()],
      ];
      const next = () => {
        if (this.stopped || step >= actions.length) return;
        const [delay, action] = actions[step]!;
        pending = window.setTimeout(() => {
          if (this.stopped) return;
          action();
          step += 1;
          next();
        }, delay);
      };
      next();
      const reset = window.setTimeout(() => {
        if (this.stopped) return;
        this.steps.set(BASE);
        this.status.set("draft");
        this.round.update((value) => value + 1);
      }, 16_000);
      onCleanup(() => {
        window.clearTimeout(pending);
        window.clearTimeout(reset);
      });
    });
  }

  protected onSteps(next: PlanStep[]): void {
    this.steps.set(next);
  }

  protected stop(): void {
    this.stopped = true;
  }

  protected readonly startRun = () => {
    this.status.set("running");
    this.steps.update((current) =>
      current.map((step) => ({ ...stripped(step), status: "pending" })),
    );
    this.later(() => this.steps.update((current) => settled(current, 0, "active")), 300);
    this.later(() => this.steps.update((current) => settled(current, 0, "done")), 1600);
    this.later(() => this.steps.update((current) => settled(current, 1, "done")), 2700);
    this.later(() => this.steps.update((current) => settled(current, 2, "done")), 4000);
    this.later(
      () =>
        this.steps.update((current) =>
          current.map((step) =>
            step.status === "active" ? { ...step, status: "failed", error: FAILURE } : step,
          ),
        ),
      5400,
    );
    this.later(
      () =>
        this.steps.update((current) =>
          current.map((step) => (step.status === "failed" ? { ...step, status: "active" } : step)),
        ),
      7600,
    );
    this.later(() => this.steps.update((current) => settled(current, 3, "done")), 9000);
    this.later(() => {
      this.steps.update((current) => settled(current, 4, "done"));
      this.status.set("done");
    }, 9900);
  };

  protected readonly retryFrom = (id: string) => {
    const index = this.steps().findIndex((step) => step.id === id);
    if (index < 0) return;
    this.steps.update((current) =>
      current.map((step, at) =>
        at < index ? step : { ...stripped(step), status: at === index ? "active" : "pending" },
      ),
    );
    this.status.set("running");
    let clock = 0;
    for (const [offset, step] of this.steps().slice(index).entries()) {
      clock += DURATION[step.id] ?? 0;
      const settledIndex = index + offset;
      this.later(
        () => this.steps.update((current) => settled(current, settledIndex, "done")),
        clock,
      );
    }
    this.later(() => this.status.set("done"), clock);
  };

  private later(run: () => void, ms: number): void {
    this.timers.push(window.setTimeout(run, ms));
  }

  private swap(): void {
    this.steps.update((current) => {
      const byId = new Map(current.map((step) => [step.id, step]));
      const next = ["revenue", "launches", "memo", "slides", "send"]
        .map((id) => byId.get(id))
        .filter((step): step is PlanStep => step !== undefined);
      return next.length === current.length ? next : current;
    });
  }
}
