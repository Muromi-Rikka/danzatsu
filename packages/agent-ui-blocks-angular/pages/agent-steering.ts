import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from "@angular/core";
import { AgentSteering } from "@danzatsu/agent-ui-blocks-angular/agent-steering";
import type {
  SteerNote,
  SteerStatus,
  SteerStep,
} from "@danzatsu/agent-ui-blocks-angular/agent-steering";

const PLAN: SteerStep[] = [
  { id: "read", title: "Read schema and 14 migrations" },
  { id: "draft", title: "Plan the split into accounts and profiles" },
  { id: "write", title: "Write migration 0042_split_users" },
  { id: "dry", title: "Dry run on staging" },
  { id: "pr", title: "Open a pull request for review" },
];

const DURATION: Record<string, number> = {
  read: 1400,
  draft: 4600,
  write: 5200,
  dry: 2600,
  pr: 1800,
};

/** The step is renamed the moment the queued note lands in it. */
const TITLE_AFTER: Record<string, string> = {
  write: "Write migration 0042 for Postgres 16",
};

const FIRST = "Use Postgres 16 syntax – prod isn't on 17 yet";
const SECOND = "Keep the old users view for a week";
const CLOCK_START = 126_000;

function baseSteps(): SteerStep[] {
  return PLAN.map((step, index) =>
    index === 0 ? { ...step, status: "done" as const, duration: 1400 } : step,
  );
}

function timestampOf(value: number | Date): number {
  return typeof value === "number" ? value : value.getTime();
}

@Component({
  selector: "dz-page",
  imports: [AgentSteering],
  template: `
    <div
      #host
      class="steer-demo"
      (pointerdown)="stopAutoplay($event)"
      (keydown)="stopAutoplay($event)"
    >
      <dz-agent-steering
        title="Migrate users table"
        agent="Claude Opus 5.5"
        [steps]="steps()"
        [queue]="queue()"
        [status]="status()"
        [startedAt]="startedAt()"
        [draft]="draft()"
        [onDraftChange]="setDraft"
        (onQueue)="queueNote($event)"
        [onInterrupt]="interrupt"
        [onRemove]="remove"
        [onPause]="pause"
        [onResume]="resume"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly steps = signal<SteerStep[]>(baseSteps());
  protected readonly queue = signal<SteerNote[]>([]);
  protected readonly status = signal<SteerStatus>("running");
  protected readonly draft = signal("");
  protected readonly startedAt = signal(Date.now() - CLOCK_START);

  private readonly host = viewChild("host", { read: ElementRef });
  private readonly destroyRef = inject(DestroyRef);
  private readonly bare = new URLSearchParams(location.search).get("bare") === "1";
  private readonly stepTimers: number[] = [];
  private readonly typingTimers: number[] = [];
  private auto = true;
  private counter = 0;

  constructor() {
    this.reset();
    this.destroyRef.onDestroy(() => {
      this.clear(this.stepTimers);
      this.clear(this.typingTimers);
    });
  }

  protected readonly setDraft = (text: string) => {
    this.draft.set(text);
  };

  protected readonly queueNote = (text: string) => {
    const id = `n${++this.counter}`;
    this.queue.update((current) => [...current, { id, text }]);
  };

  protected readonly remove = (id: string) => {
    this.queue.update((current) => current.filter((note) => note.id !== id));
  };

  protected readonly interrupt = (text: string, id?: string) => {
    const active = this.steps().findIndex((step) => step.status === "active");
    if (active < 0) {
      this.queueNote(text);
      return;
    }
    const note: SteerNote = { id: id ?? `n${++this.counter}`, text, picked: "now" };
    if (id !== undefined) this.queue.update((current) => current.filter((item) => item.id !== id));
    this.clear(this.stepTimers);
    this.steps.update((current) =>
      current.map((step, index) =>
        index === active ? { ...step, notes: [...(step.notes ?? []), note] } : step,
      ),
    );
    this.later(this.stepTimers, () => this.advance(active), 120);
  };

  protected readonly pause = () => {
    this.clear(this.stepTimers);
    this.status.set("paused");
  };

  protected readonly resume = () => {
    this.status.set("running");
    const active = this.steps().findIndex((step) => step.status === "active");
    this.later(this.stepTimers, () => this.advance(Math.max(0, active)), 200);
  };

  protected stopAutoplay(event: PointerEvent | KeyboardEvent): void {
    if (!this.auto || !event.isTrusted) return;
    this.auto = false;
    this.clear(this.typingTimers);
    this.draft.set("");
  }

  private click(selector: string): void {
    this.host()?.nativeElement.querySelector(selector)?.click();
  }

  private advance(index: number): void {
    const list = this.steps();
    if (index >= list.length) {
      this.status.set("done");
      // The demo parks the replay in the typing bag when autoplaying, so a real
      // interaction (which clears that bag) cancels the replay instead of resetting the page.
      this.later(
        this.auto ? this.typingTimers : this.stepTimers,
        () => this.reset(),
        this.auto ? 3800 : 4200,
      );
      return;
    }
    const id = list[index]?.id;
    const startedAtNow = Date.now();
    this.steps.update((current) =>
      current.map((step, at) =>
        at === index ? { ...step, status: "active", startedAt: startedAtNow } : step,
      ),
    );
    this.later(
      this.stepTimers,
      () => {
        const picked = this.queue();
        const finishedAt = Date.now();
        this.steps.update((current) =>
          current.map((step, at) => {
            if (at === index) {
              return {
                ...step,
                status: "done",
                duration:
                  step.startedAt === undefined ? 0 : finishedAt - timestampOf(step.startedAt),
              };
            }
            if (at === index + 1 && picked.length > 0) {
              return {
                ...step,
                title: TITLE_AFTER[step.id] ?? step.title,
                notes: [
                  ...(step.notes ?? []),
                  ...picked.map((note) => ({ ...note, picked: "next" as const })),
                ],
              };
            }
            return step;
          }),
        );
        if (picked.length > 0) this.queue.set([]);
        this.advance(index + 1);
      },
      DURATION[id ?? ""] ?? 2000,
    );
  }

  private type(text: string, delay: number, after?: () => void): void {
    for (let index = 0; index < text.length; index += 1) {
      this.later(
        this.typingTimers,
        () => this.draft.set(text.slice(0, index + 1)),
        delay + index * 38,
      );
    }
    if (after) this.later(this.typingTimers, after, delay + text.length * 38 + 420);
  }

  private reset(): void {
    this.clear(this.stepTimers);
    this.clear(this.typingTimers);
    this.steps.set(baseSteps());
    this.queue.set([]);
    this.draft.set("");
    this.status.set("running");
    this.startedAt.set(Date.now() - CLOCK_START);
    this.later(this.stepTimers, () => this.advance(1), 200);
    // The capture gate loads ?bare=1 right after network idle; keep the page quiescent.
    if (this.bare || !this.auto) return;

    this.type(FIRST, 900, () => this.click(".ui-stc__send"));
    const draftEnd = 200 + (DURATION.draft ?? 0);
    this.type(SECOND, draftEnd + 900, () => this.click(".ui-stc__send"));
    this.later(
      this.stepTimers,
      () => this.click(".ui-stc__chip-btn"),
      draftEnd + 900 + 1292 + 1400,
    );
  }

  private later(bag: number[], run: () => void, ms: number): void {
    bag.push(window.setTimeout(run, ms));
  }

  private clear(bag: number[]): void {
    for (const timer of bag) window.clearTimeout(timer);
    bag.length = 0;
  }
}
