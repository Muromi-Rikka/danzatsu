import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  signal,
  TemplateRef,
  viewChild,
} from "@angular/core";
import { HandoffSwimlanes } from "@danzatsu/agent-ui-blocks-angular/handoff-swimlanes";
import type { SwimLane, SwimTask } from "@danzatsu/agent-ui-blocks-angular/handoff-swimlanes";

const LANES: SwimLane[] = [
  { id: "you", name: "You", kind: "person", role: "Owner" },
  {
    id: "planner",
    name: "Planner",
    role: "Splits the work",
    description: "Turns a request into tasks and hands each to the agent that fits it best.",
  },
  {
    id: "coder",
    name: "Coder",
    role: "Writes code",
    description: "Claude Code on the billing repo – opens a pull request per task.",
  },
  {
    id: "writer",
    name: "Writer",
    role: "Docs & changelog",
    description: "Keeps the changelog and the help center in step with what ships.",
  },
  {
    id: "reviewer",
    name: "Reviewer",
    role: "Reviews PRs",
    description:
      "Reads every pull request against the team's checklist before a person looks at it.",
  },
  { id: "vercel", name: "Vercel", kind: "tool", role: "Deploys" },
];

const BASE: SwimTask[] = [
  { id: "start", lane: "you", title: "Ship the billing fix", kind: "start", after: [] },
  {
    id: "plan",
    lane: "planner",
    title: "Split into tasks",
    detail: "Two tasks: fix the rounding in invoice totals, and a changelog entry for it.",
  },
  {
    id: "fix",
    lane: "coder",
    title: "Fix invoice rounding",
    detail: "Rounds once per invoice instead of per line – PR #482, 3 files, tests added.",
  },
  {
    id: "notes",
    lane: "writer",
    title: "Draft the changelog",
    after: ["plan"],
    detail: "“Invoice totals now match your line items to the cent.”",
  },
  {
    id: "review",
    lane: "reviewer",
    title: "Review PR #482",
    after: ["fix"],
    detail: "Checklist passed – one suggestion on a test name, applied.",
  },
  {
    id: "approve",
    lane: "you",
    title: "Approve deploy",
    kind: "gate",
    after: ["notes", "review"],
    detail: "PR #482 and the changelog are ready to go out together.",
  },
  {
    id: "deploy",
    lane: "vercel",
    title: "Deploy to production",
    detail: "billing-web · production · build 1m 12s",
  },
  { id: "end", lane: "you", title: "Shipped", kind: "end" },
];

const STEPS: Array<{ done: string[]; active: string[]; waiting?: string[] }> = [
  { done: ["start"], active: ["plan"] },
  { done: ["start", "plan"], active: ["fix", "notes"] },
  { done: ["start", "plan", "notes"], active: ["fix"] },
  { done: ["start", "plan", "notes", "fix"], active: ["review"] },
  { done: ["start", "plan", "notes", "fix", "review"], active: [], waiting: ["approve"] },
  {
    done: ["start", "plan", "notes", "fix", "review", "approve"],
    active: ["deploy"],
  },
  {
    done: ["start", "plan", "notes", "fix", "review", "approve", "deploy", "end"],
    active: [],
  },
];

const DURATION: Record<string, string> = {
  plan: "14s",
  fix: "2m 40s",
  notes: "38s",
  review: "1m 05s",
  approve: "4s",
  deploy: "1m 12s",
};

const DELAYS = [2200, 2000, 2400, 2600, 4200, 2600, 3600];
const FADE_MS = 420;

const SCENES: SwimTask[][] = STEPS.map((stage) =>
  BASE.map((task) => {
    let status: SwimTask["status"] = "queued";
    if (stage.done.includes(task.id)) status = "done";
    else if (stage.active.includes(task.id)) status = "active";
    else if (stage.waiting?.includes(task.id)) status = "waiting";
    return {
      id: task.id,
      lane: task.lane,
      title: task.title,
      kind: task.kind,
      after: task.after,
      detail: task.detail,
      status,
      duration: status === "done" ? DURATION[task.id] : undefined,
    };
  }),
);

@Component({
  selector: "dz-page",
  imports: [HandoffSwimlanes],
  styles: [":host { display: contents; }"],
  template: `
    <ng-template #vercelLogo>
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        style="color: var(--ui-hsc-strong, #000)"
      >
        <path d="M12 3.5 22 20.5H2z" />
      </svg>
    </ng-template>
    <div
      class="hs-demo"
      [attr.data-fading]="fading() ? '' : null"
      (pointerdown)="stop($event)"
      (keydown)="stop($event)"
    >
      <dz-handoff-swimlanes
        title="Ship the billing fix"
        [lanes]="lanes()"
        [tasks]="tasks()"
        (onApprove)="step.set(5)"
        (onReject)="step.set(0)"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly bare =
    typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
  protected readonly step = signal(0);
  protected readonly fading = signal(false);
  protected readonly stopped = signal(this.bare);
  private readonly vercelLogo = viewChild<TemplateRef<unknown>>("vercelLogo");
  protected readonly lanes = computed<SwimLane[]>(() => {
    const logo = this.vercelLogo();
    return LANES.map((lane) => (lane.id === "vercel" && logo ? { ...lane, logo } : lane));
  });
  protected readonly tasks = computed(() => SCENES[this.step()] ?? SCENES[0] ?? []);

  constructor() {
    effect((onCleanup) => {
      const step = this.step();
      if (this.bare || this.stopped()) return;
      const timer = window.setTimeout(() => {
        if (step >= STEPS.length - 1) this.fading.set(true);
        else this.step.set(step + 1);
      }, DELAYS[step] ?? 0);
      onCleanup(() => window.clearTimeout(timer));
    });

    effect((onCleanup) => {
      this.fading();
      if (this.bare || this.stopped() || !this.fading()) return;
      const timer = window.setTimeout(() => {
        this.step.set(0);
        this.fading.set(false);
      }, FADE_MS);
      onCleanup(() => window.clearTimeout(timer));
    });
  }

  protected stop(event: Event): void {
    if (!event.isTrusted) return;
    this.stopped.set(true);
    this.fading.set(false);
  }
}
