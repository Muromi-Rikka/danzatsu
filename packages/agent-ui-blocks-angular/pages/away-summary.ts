import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from "@angular/core";
import { AwaySummary } from "@danzatsu/agent-ui-blocks-angular/away-summary";
import type { AwayItem, AwayKind } from "@danzatsu/agent-ui-blocks-angular/away-summary";

const SINCE_AGO = 8_040_000;
const COLLAPSE_AT = 11.5;
const SETTLE_AT = 13.8;
const LOOP_AT = 17;

const BASE: AwayItem[] = [
  {
    id: "ingest",
    title: "Ingest pipeline",
    kind: "needs-you",
    detail: "Waiting on: Which queue – Kafka or SQS?",
  },
  {
    id: "weekly",
    title: "Weekly report",
    kind: "needs-you",
    detail: "Waiting on: Send it to Dana or the whole team?",
  },
  {
    id: "billing",
    title: "Billing sync",
    kind: "failed",
    detail: "Failed: rate limit on Stripe after 1,284 invoices",
  },
  {
    id: "auth",
    title: "Auth refactor",
    kind: "done",
    detail: "Opened PR #482 · on staging",
  },
  { id: "usage", title: "Usage page", kind: "done", detail: "Shipped to Northwind" },
  { id: "docs", title: "Evalkit docs", kind: "done", detail: "Published 14 pages" },
  { id: "load", title: "Load test", kind: "done", detail: "Passed at 20k events a minute" },
  { id: "flaky", title: "Flaky tests", kind: "done", detail: "Quarantined 3 tests in checkout" },
];

interface Patch {
  kind: AwayKind;
  detail: string;
}

const OUTCOMES: Record<string, Patch> = {
  ingest: { kind: "done", detail: "Answered: Kafka · deploying to staging" },
  weekly: { kind: "done", detail: "Answered: the whole team · sent" },
  billing: { kind: "done", detail: "Retried · synced all 3,900 invoices" },
};

const AT: Record<string, number> = { ingest: 3, billing: 6, weekly: 9 };

const AVATAR = [
  { id: "r0c0", on: 1 },
  { id: "r0c1", on: 0 },
  { id: "r0c2", on: 1 },
  { id: "r1c0", on: 0 },
  { id: "r1c1", on: 1 },
  { id: "r1c2", on: 0 },
  { id: "r2c0", on: 1 },
  { id: "r2c1", on: 0 },
  { id: "r2c2", on: 1 },
];

function resolve(item: AwayItem, elapsed: number, patches: Record<string, Patch>): AwayItem {
  const at = AT[item.id];
  const patch =
    patches[item.id] ??
    (at !== undefined && elapsed >= at && elapsed < SETTLE_AT ? OUTCOMES[item.id] : undefined);
  if (!patch) return item;
  return {
    id: item.id,
    title: item.title,
    kind: patch.kind,
    detail: patch.detail,
    action: item.action,
  };
}

@Component({
  selector: "dz-page",
  imports: [AwaySummary],
  styles: [":host { display: contents; }"],
  template: `
    <div class="aw-demo" (pointerdown)="stopAutoplay($event)" (keydown)="stopAutoplay($event)">
      <div class="aw-thread">
        <p class="aw-user">Get ingest onto staging today – ping me if you need anything.</p>
        <div class="aw-agent">
          <span class="aw-avatar" aria-hidden="true">
            @for (dot of avatars; track dot.id) {
              <i [style.opacity]="dot.on ? null : 0.25"></i>
            }
          </span>
          <p>On it. I’ll split it into tasks and keep going while you’re out.</p>
        </div>
        <dz-away-summary
          [since]="since"
          [items]="items()"
          [collapsed]="folded()"
          (onCollapsedChange)="onCollapse($event)"
          [onAction]="act"
        />
      </div>
      <div class="aw-composer" aria-hidden="true">
        <span>Reply to the agent…</span>
        <span class="aw-send">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
            <path
              d="M12 19V5M12 5L6 11M12 5L18 11"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </span>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly avatars = AVATAR;
  protected readonly since = Date.now() - SINCE_AGO;
  protected readonly elapsed = signal(0);
  private readonly patches = signal<Record<string, Patch>>({});
  private readonly collapsedState = signal<boolean | null>(null);
  private readonly timers: number[] = [];
  private readonly bare = new URLSearchParams(location.search).get("bare") === "1";
  private stopped = false;

  protected readonly items = computed(() =>
    BASE.map((item) => resolve(item, this.elapsed(), this.patches())),
  );
  protected readonly folded = computed(
    () => this.collapsedState() ?? (this.elapsed() >= COLLAPSE_AT && this.elapsed() < SETTLE_AT),
  );

  protected readonly act = (id: string, item: AwayItem): void | Promise<void> => {
    this.stop();
    if (item.kind === "done") return;
    const outcome = OUTCOMES[id];
    if (!outcome) return;
    if (item.kind === "failed") {
      const { promise, resolve: settle } = Promise.withResolvers<void>();
      this.timers.push(
        window.setTimeout(() => {
          this.patches.update((current) => ({ ...current, [id]: outcome }));
          settle();
        }, 1200),
      );
      return promise;
    }
    this.patches.update((current) => ({ ...current, [id]: outcome }));
  };

  constructor() {
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(() => {
      for (const timer of this.timers) window.clearTimeout(timer);
    });
    afterNextRender(() => {
      if (this.stopped || this.bare) return;
      let origin = performance.now();
      const id = window.setInterval(() => {
        if (this.stopped) return;
        const seconds = (performance.now() - origin) / 1000;
        if (seconds >= LOOP_AT) {
          origin = performance.now();
          this.elapsed.set(0);
          return;
        }
        this.elapsed.set(seconds);
      }, 125);
      destroyRef.onDestroy(() => window.clearInterval(id));
    });
  }

  protected onCollapse(next: boolean): void {
    this.stop();
    this.collapsedState.set(next);
  }

  protected stopAutoplay(event: Event): void {
    if (!event.isTrusted) return;
    this.stop();
  }

  private stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    const frozen = this.items().filter((item) => OUTCOMES[item.id] && item.kind === "done");
    if (frozen.length === 0) return;
    this.patches.update((current) => {
      const next = { ...current };
      for (const item of frozen) next[item.id] = OUTCOMES[item.id]!;
      return next;
    });
  }
}
