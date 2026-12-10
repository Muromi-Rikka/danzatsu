import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
} from "@angular/core";
import { AgentInbox } from "@danzatsu/agent-ui-blocks-angular/agent-inbox";
import type { AgentTask } from "@danzatsu/agent-ui-blocks-angular/agent-inbox";

const MINUTE = 60_000;

function makeTasks(): AgentTask[] {
  const now = Date.now();
  return [
    {
      id: "migrate",
      title: "Migrate users table",
      description:
        "Split users into accounts and profiles on Postgres 17. The dry run on staging passed.",
      agent: "Claude Opus 5.5",
      status: "waiting",
      startedAt: now - 6 * MINUTE - 12_000,
      tools: 14,
      sources: 9,
      steps: [
        { label: "Read schema and 14 migrations", time: "6m ago" },
        { label: "Wrote migration 0042_split_users", time: "4m ago" },
        { label: "Dry run on staging – no errors", time: "2m ago" },
        { label: "Wants to run it on production", time: "1m ago" },
      ],
    },
    {
      id: "crm",
      title: "Clean up CRM contacts",
      description: "Matched 1,312 likely duplicates, then the merge hit the API rate limit.",
      agent: "Llama 5 8B",
      status: "failed",
      elapsed: 161_000,
      tools: 6,
      sources: 2,
      steps: [
        { label: "Loaded 18,240 contacts", time: "9m ago" },
        { label: "Matched 1,312 likely duplicates", time: "8m ago" },
        { label: "Merge stopped – API rate limit (429)", time: "7m ago" },
      ],
    },
    {
      id: "review",
      title: "Review PR #482",
      description: "Billing webhooks: reading the diff and the test run, writing comments.",
      agent: "DeepSeek V4",
      status: "running",
      startedAt: now - 3 * MINUTE - 40_000,
      tools: 21,
      sources: 12,
      steps: [
        { label: "Read 12 changed files", time: "2m ago" },
        { label: "Ran the test suite – 214 passed", time: "1m ago" },
        { label: "Writing review comments", time: "now" },
      ],
    },
    {
      id: "notes",
      title: "Release notes v2.4",
      description: "Grouping 23 merged pull requests into features and fixes.",
      agent: "DeepSeek V4",
      status: "running",
      startedAt: now - MINUTE - 18_000,
      tools: 5,
      sources: 23,
      steps: [
        { label: "Collected 23 merged pull requests", time: "1m ago" },
        { label: "Drafting the highlights", time: "now" },
      ],
    },
    {
      id: "digest",
      title: "Weekly metrics digest",
      description: "Pulled numbers from three dashboards and posted the summary to #metrics.",
      agent: "Llama 5 8B",
      status: "done",
      elapsed: 252_000,
      tools: 8,
      sources: 3,
      steps: [
        { label: "Pulled numbers from 3 dashboards", time: "22m ago" },
        { label: "Posted to #metrics", time: "18m ago" },
      ],
    },
  ];
}

@Component({
  selector: "dz-page",
  imports: [AgentInbox],
  template: `
    <div (pointerenter)="stop()" (pointerdown)="stop()" (keydown)="stop()" (focus)="stop()">
      <dz-agent-inbox
        [tasks]="tasks()"
        (onApprove)="approve($event)"
        (onReject)="reject($event)"
        (onRetry)="retry($event)"
        (onOpen)="noop()"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly tasks = signal<AgentTask[]>(makeTasks());
  protected readonly noop = () => {};
  private readonly round = signal(0);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly bare =
    typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
  private stopped = false;
  private timers: number[] = [];

  constructor() {
    this.destroyRef.onDestroy(() => this.clearTimers());

    effect((onCleanup) => {
      const round = this.round();
      if (this.stopped || this.bare) return;
      let pending: number | undefined;
      let step = 0;
      const click = (selector: string) => () =>
        this.host.nativeElement.querySelector<HTMLElement>(selector)?.click();
      const actions: Array<[number, () => void]> = [
        [700, click(".ui-aic__card[data-status='waiting'] .ui-aic__card-main")],
        [2600, click(".ui-aic__card[data-open] .ui-aic__btn--primary")],
        [1400, click(".ui-aic__card[data-open] .ui-aic__card-main")],
        [
          7000,
          () => {
            this.clearTimers();
            this.tasks.set(makeTasks());
            this.round.update((value) => value + 1);
          },
        ],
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
      onCleanup(() => window.clearTimeout(pending));
      void round;
    });
  }

  protected stop(): void {
    this.stopped = true;
  }

  private clearTimers(): void {
    for (const timer of this.timers) window.clearTimeout(timer);
    this.timers = [];
  }

  private later(run: () => void, ms: number): void {
    this.timers.push(window.setTimeout(run, ms));
  }

  private update(id: string, patch: Partial<AgentTask>, step?: string): void {
    this.tasks.update((current) =>
      current.map((task) =>
        task.id === id
          ? {
              ...task,
              ...patch,
              steps: step ? [...(task.steps ?? []), { label: step, time: "now" }] : task.steps,
            }
          : task,
      ),
    );
  }

  protected approve(task: AgentTask): void {
    this.update(
      task.id,
      { status: "running", startedAt: Date.now() - 6 * MINUTE, elapsed: undefined },
      "Approved by you – running on production",
    );
    this.later(
      () =>
        this.update(
          task.id,
          { status: "done", elapsed: 408_000, tools: 17 },
          "Migrated 48,210 rows",
        ),
      4200,
    );
  }

  protected reject(task: AgentTask): void {
    this.update(task.id, { status: "failed", elapsed: 6 * MINUTE }, "Rejected by you");
  }

  protected retry(task: AgentTask): void {
    this.update(
      task.id,
      { status: "running", startedAt: Date.now(), elapsed: undefined },
      "Retrying with a slower pace",
    );
    this.later(
      () => this.update(task.id, { status: "done", elapsed: 4200 }, "Merged 1,312 duplicates"),
      4200,
    );
  }
}
