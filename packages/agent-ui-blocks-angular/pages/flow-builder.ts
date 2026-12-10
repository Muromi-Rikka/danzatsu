import { afterNextRender, ChangeDetectionStrategy, Component, effect, signal } from "@angular/core";
import { FlowBuilder } from "@danzatsu/agent-ui-blocks-angular/flow-builder";
import type {
  FlowKind,
  FlowStatus,
  FlowStep,
} from "@danzatsu/agent-ui-blocks-angular/flow-builder";

const STEPS: FlowStep[] = [
  {
    id: "signup",
    kind: "trigger",
    icon: "form",
    title: "New signup",
    detail: "Signup form",
    note: "Someone signs up on the website",
  },
  {
    id: "research",
    kind: "agent",
    title: "Research the company",
    detail: "Claude · web search",
    note: "Reads their site, finds size and industry",
  },
  {
    id: "size",
    kind: "branch",
    title: "Company size",
    detail: "employees > 200",
    paths: [
      {
        id: "enterprise",
        title: "Enterprise",
        steps: [
          {
            id: "ping",
            kind: "action",
            icon: "slack",
            title: "Tell sales",
            detail: "Slack · #new-accounts",
            note: "Posts the company brief for sales",
          },
          {
            id: "deal",
            kind: "action",
            icon: "database",
            title: "Create deal",
            detail: "CRM · Inbound pipeline",
            note: "Adds a deal with the research attached",
          },
        ],
      },
      {
        id: "self-serve",
        title: "Self-serve",
        steps: [
          {
            id: "welcome",
            kind: "action",
            icon: "mail",
            title: "Send welcome email",
            detail: "Gmail · from Flo",
            note: "A personal welcome, written from the research",
          },
          {
            id: "wait",
            kind: "wait",
            title: "Wait",
            detail: "2 days",
            note: "Gives them time to look around",
          },
        ],
      },
    ],
  },
  {
    id: "tips",
    kind: "action",
    icon: "mail",
    title: "Send tips email",
    detail: "Gmail · 3 quick wins",
    note: "Three things worth trying first",
  },
];

const STEP_MS: Record<FlowKind, number> = {
  trigger: 650,
  action: 650,
  agent: 1700,
  branch: 650,
  wait: 1000,
};

const LEAD_IN = 300;
const GAP = 120;
const AUTO_RUN = 1200;
const LOOP_GAP = 2500;

interface Beat {
  id: string;
  ms: number;
  skip: string[];
}

function idsOf(steps: FlowStep[]): string[] {
  const ids: string[] = [];
  for (const step of steps) {
    ids.push(step.id);
    for (const path of step.paths ?? []) idsOf(path.steps).forEach((id) => ids.push(id));
  }
  return ids;
}

function beatsOf(steps: FlowStep[]): Beat[] {
  const beats: Beat[] = [];
  for (const step of steps) {
    const paths = step.paths ?? [];
    const chosen = paths[Math.min(1, paths.length - 1)];
    const skip: string[] = [];
    for (const path of paths) {
      if (path === chosen) continue;
      skip.push(path.id);
      for (const id of idsOf(path.steps)) skip.push(id);
    }
    beats.push({ id: step.id, ms: STEP_MS[step.kind], skip });
    if (chosen) beats.push(...beatsOf(chosen.steps));
  }
  return beats;
}

function reducedStatus(steps: FlowStep[]): Record<string, FlowStatus> {
  const next: Record<string, FlowStatus> = {};
  for (const id of idsOf(steps)) next[id] = "done";
  for (const path of steps.flatMap((step) => step.paths ?? []).slice(0, 1)) {
    next[path.id] = "skipped";
    for (const id of idsOf(path.steps)) next[id] = "skipped";
  }
  return next;
}

@Component({
  selector: "dz-page",
  imports: [FlowBuilder],
  styles: [":host { display: contents; }"],
  template: `
    <div
      class="gallery-stack"
      (pointerdown)="freeze()"
      (pointercancel)="freeze()"
      (keydown)="freeze()"
    >
      <dz-flow-builder
        name="Onboard new signups"
        [steps]="steps()"
        [status]="status()"
        (onStepsChange)="changeSteps($event)"
        (onRun)="start()"
        (onStop)="stop()"
        (onSelect)="noop()"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  private readonly bare = new URLSearchParams(location.search).get("bare") === "1";
  readonly steps = signal<FlowStep[]>(STEPS);
  readonly status = signal<Record<string, FlowStatus>>({});
  private readonly cycle = signal(0);
  private stopped = false;

  constructor() {
    afterNextRender(() => {
      if (this.stopped || this.bare) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        this.status.set(reducedStatus(STEPS));
        return;
      }
      setTimeout(() => {
        if (!this.stopped) this.cycle.update((value) => value + 1);
      }, AUTO_RUN);
    });

    effect((onCleanup) => {
      const cycleValue = this.cycle();
      const stepValue = this.steps();
      if (cycleValue === 0 || this.stopped || this.bare) return;
      const beats = beatsOf(stepValue);
      let at = LEAD_IN;
      const pending: number[] = [];
      for (const beat of beats) {
        pending.push(
          window.setTimeout(() => {
            this.status.update((current) => ({ ...current, [beat.id]: "running" }));
          }, at),
        );
        at += beat.ms;
        pending.push(
          window.setTimeout(() => {
            const landed: Record<string, FlowStatus> = { [beat.id]: "done" };
            for (const id of beat.skip) landed[id] = "skipped";
            this.status.update((current) => ({ ...current, ...landed }));
          }, at),
        );
        at += GAP;
      }
      pending.push(
        window.setTimeout(() => {
          if (!this.stopped) this.cycle.update((value) => value + 1);
        }, at + LOOP_GAP),
      );
      onCleanup(() => {
        for (const id of pending) window.clearTimeout(id);
      });
    });
  }

  protected start(): void {
    this.stopped = false;
    this.status.set({});
    this.cycle.update((value) => value + 1);
  }

  protected stop(): void {
    this.status.set({});
    this.cycle.set(0);
  }

  protected freeze(): void {
    this.stopped = true;
    this.cycle.set(0);
  }

  protected changeSteps(next: FlowStep[]): void {
    this.steps.set(next);
    this.cycle.set(0);
    this.status.set({});
  }

  protected noop(): void {}
}
