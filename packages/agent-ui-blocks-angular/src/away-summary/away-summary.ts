import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/away-summary/away-summary.css";

export type AwayKind = "needs-you" | "failed" | "done";

export interface AwayItem {
  id: string;
  title: string;
  kind: AwayKind;
  detail?: string;
  action?: string | false;
}

export interface AwaySummaryLabels {
  title: string;
  since: (clock: string) => string;
  done: (count: number) => string;
  attention: (count: number) => string;
  failed: (count: number) => string;
  action: Record<AwayKind, string>;
  showMore: (count: number) => string;
  showLess: string;
  gotIt: string;
  collapsed: (head: string, count: number) => string;
  empty: string;
}

/** Overrides are shallow except `action`, which merges per kind. */
export type AwaySummaryLabelOverrides = Partial<Omit<AwaySummaryLabels, "action">> & {
  action?: Partial<Record<AwayKind, string>>;
};

export interface AwaySummaryProps {
  since?: Date | number | string;
  items?: AwayItem[];
  onAction?: (id: string, item: AwayItem) => void | Promise<void>;
  onDismiss?: () => void;
  collapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  defaultCollapsed?: boolean;
  limit?: number;
  timeStyle?: "duration" | "clock";
  now?: Date | number;
  locale?: string;
  labels?: AwaySummaryLabelOverrides;
  className?: string;
}

const LABELS: AwaySummaryLabels = {
  title: "While you were away",
  since: (clock) => `since ${clock}`,
  done: (count) => `${count} done`,
  attention: (count) => `${count} need${count === 1 ? "s" : ""} you`,
  failed: (count) => `${count} failed`,
  action: { "needs-you": "Decide", failed: "Retry", done: "Open" },
  showMore: (count) => `Show ${count} more`,
  showLess: "Show less",
  gotIt: "Got it",
  collapsed: (head, count) => `You were away ${head} · ${count} update${count === 1 ? "" : "s"}`,
  empty: "Nothing happened while you were away",
};

function timeOf(value: Date | number | string | undefined): number | undefined {
  if (value === undefined) return undefined;
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? undefined : parsed;
}

/** The header: a moment, 14m, 2h 14m, 3d 12h. */
function awayDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 60_000));
  if (total < 1) return "a moment";
  if (total < 60) return `${total}m`;
  const hours = Math.floor(total / 60);
  if (hours < 24) return total % 60 ? `${hours}h ${total % 60}m` : `${hours}h`;
  const days = Math.floor(hours / 24);
  return hours % 24 ? `${days}d ${hours % 24}h` : `${days}d`;
}

function motionAllowed(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  if (document.documentElement.dataset.motion === "off") return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const ORDER: AwayKind[] = ["needs-you", "failed", "done"];

let nextId = 0;

interface AwayRow {
  item: AwayItem;
  action: string | null;
  title: string | undefined;
  working: boolean;
}

@Component({
  selector: "dz-away-summary",
  imports: [NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <section
      [attr.class]="rootClass()"
      [attr.aria-label]="text().title"
      [attr.data-collapsed]="folded() ? '' : null"
      (keydown)="onKeyDown($event)"
    >
      <span class="ui-awc__sr" role="status" aria-live="polite">{{ announce() }}</span>
      <div class="ui-awc__fold" [attr.data-open]="folded() ? '' : null">
        <div class="ui-awc__fold-in" [attr.inert]="!folded() ? '' : null">
          <div class="ui-awc__divider">
            <span class="ui-awc__rule" aria-hidden="true"></span>
            <button
              #divider
              type="button"
              class="ui-awc__divider-btn"
              [attr.aria-expanded]="false"
              [attr.aria-controls]="cardId"
              (click)="openFromDivider()"
            >
              @if (counts()["needs-you"] > 0) {
                <span class="ui-awc__dot" data-kind="needs-you" aria-hidden="true"></span>
              }
              <span class="ui-awc__divider-text" [attr.title]="dividerText()">{{
                dividerText()
              }}</span>
              @if (counts()["needs-you"] > 0) {
                <span class="ui-awc__sr">, {{ text().attention(counts()["needs-you"]) }}</span>
              }
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9"
                  stroke="currentColor"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="1.8"
                />
              </svg>
            </button>
            <span class="ui-awc__rule" aria-hidden="true"></span>
          </div>
        </div>
      </div>
      <div
        #folder
        class="ui-awc__fold"
        [attr.data-open]="folded() ? null : ''"
        [attr.data-settled]="settled() && !folded() ? '' : null"
        (transitionend)="onTransitionEnd($event)"
      >
        <div class="ui-awc__fold-in" [attr.inert]="folded() ? '' : null">
          <div [id]="cardId" class="ui-awc__card">
            <header class="ui-awc__head">
              <h3 class="ui-awc__title">
                {{ text().title }}
                <span class="ui-awc__when">
                  <span aria-hidden="true"> · </span>
                  <span class="ui-awc__sr">, </span>
                  {{ head() }}
                </span>
              </h3>
              @if (shownKinds().length > 0) {
                <p class="ui-awc__counts" [attr.aria-label]="countsLabel()">
                  @for (kind of shownKinds(); track kind; let position = $index) {
                    <span class="ui-awc__count" aria-hidden="true">
                      @if (position > 0) {
                        <span class="ui-awc__sep">·</span>
                      }
                      <span class="ui-awc__dot" [attr.data-kind]="kind"></span>
                      <span class="ui-awc__n">{{ countLabel(kind, counts()[kind]) }}</span>
                    </span>
                  }
                </p>
              }
            </header>
            @if (items().length === 0) {
              <p class="ui-awc__empty">{{ text().empty }}</p>
            } @else {
              <div class="ui-awc__rows">
                <ul class="ui-awc__list">
                  @for (row of visible(); track row.item.id) {
                    <ng-container *ngTemplateOutlet="rowTemplate; context: { $implicit: row }" />
                  }
                </ul>
                @if (revealed().length > 0) {
                  <div class="ui-awc__extra" [attr.data-open]="expanded() ? '' : null">
                    <div class="ui-awc__extra-in" [attr.inert]="!expanded() ? '' : null">
                      <ul class="ui-awc__list">
                        @for (row of revealed(); track row.item.id) {
                          <ng-container
                            *ngTemplateOutlet="rowTemplate; context: { $implicit: row }"
                          />
                        }
                      </ul>
                    </div>
                  </div>
                }
              </div>
            }
            <footer class="ui-awc__foot">
              @if (revealed().length > 0) {
                <button
                  type="button"
                  class="ui-awc__more"
                  [attr.aria-expanded]="expanded()"
                  (click)="toggleMore()"
                >
                  {{ expanded() ? text().showLess : moreLabel() }}
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                    [attr.style]="expanded() ? 'transform: rotate(180deg);' : null"
                  >
                    <path
                      d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9"
                      stroke="currentColor"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="1.8"
                    />
                  </svg>
                </button>
              }
              <button
                type="button"
                class="ui-awc__done-btn"
                [attr.aria-expanded]="true"
                [attr.aria-controls]="cardId"
                (click)="fold('divider')"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M5 14L8.5 17.5L19 6.5"
                    stroke="currentColor"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="1.8"
                  />
                </svg>
                {{ text().gotIt }}
              </button>
            </footer>
          </div>
        </div>
      </div>
    </section>

    <ng-template #rowTemplate let-row>
      <li
        class="ui-awc__row"
        [attr.data-kind]="row.item.kind"
        [attr.data-row]="row.item.id"
        [attr.data-detail]="row.item.detail ? '' : null"
      >
        <span class="ui-awc__mark" [attr.data-pop]="motion ? '' : null">
          @switch (row.item.kind) {
            @case ("needs-you") {
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <circle class="ui-awc__halo" cx="7" cy="7" r="5.25" fill="var(--ui-awc-needs)" />
                <circle
                  cx="7"
                  cy="7"
                  r="5.25"
                  fill="none"
                  stroke="var(--ui-awc-needs)"
                  stroke-width="1.5"
                />
                <circle cx="7" cy="7" r="2.25" fill="var(--ui-awc-needs)" />
              </svg>
            }
            @case ("failed") {
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <circle cx="7" cy="7" r="6" fill="var(--ui-awc-failed)" />
                <path d="M7 4v3.4" stroke="#fff" stroke-width="1.5" stroke-linecap="round" />
                <circle cx="7" cy="9.8" r="0.85" fill="#fff" />
              </svg>
            }
            @default {
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <circle cx="7" cy="7" r="6" fill="var(--ui-awc-done)" />
                <path
                  class="ui-awc__tick"
                  d="M4.3 7.2 6.1 9 9.7 5.2"
                  fill="none"
                  stroke="#fff"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  pathLength="1"
                />
              </svg>
            }
          }
          <span class="ui-awc__sr">{{ kindState(row.item.kind) }}:</span>
        </span>
        <span class="ui-awc__text">
          <span class="ui-awc__name" dir="auto" [attr.title]="row.item.title">{{
            row.item.title
          }}</span>
          @if (row.item.detail) {
            <span
              class="ui-awc__detail"
              dir="auto"
              [attr.title]="row.item.detail"
              [attr.data-pop]="motion ? '' : null"
            >
              {{ row.item.detail }}
            </span>
          }
        </span>
        @if (row.action !== null) {
          <button
            type="button"
            class="ui-awc__act"
            [attr.data-kind]="row.item.kind"
            [attr.aria-label]="row.action + ': ' + row.item.title"
            [attr.title]="row.title"
            [attr.aria-busy]="row.working ? true : null"
            [attr.aria-disabled]="row.working ? true : null"
            (focus)="remember(row.item.id)"
            (click)="act(row)"
          >
            <span class="ui-awc__act-label">{{ row.action }}</span>
            @if (row.working) {
              <span class="ui-awc__spin" aria-hidden="true"></span>
            }
          </button>
        }
      </li>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AwaySummary {
  private readonly uid = nextId++;
  private readonly dividerRef = viewChild<ElementRef<HTMLButtonElement>>("divider");
  private readonly folderRef = viewChild<ElementRef<HTMLDivElement>>("folder");

  readonly since = input<Date | number | string>();
  readonly items = input<AwayItem[]>([]);
  readonly onAction = input<(id: string, item: AwayItem) => void | Promise<void>>();
  readonly onDismiss = output<void>();
  readonly collapsed = input<boolean>();
  readonly defaultCollapsed = input(false);
  readonly onCollapsedChange = output<boolean>();
  readonly limit = input(5);
  readonly timeStyle = input<"duration" | "clock">("duration");
  readonly now = input<Date | number>();
  readonly locale = input<string>();
  readonly labels = input<AwaySummaryLabelOverrides>();
  readonly className = input("");

  protected readonly cardId = `dz-awc-${this.uid}-card`;
  protected readonly announce = signal("");
  protected readonly expanded = signal(false);
  protected readonly busyIds = signal<ReadonlySet<string>>(new Set());
  protected readonly settled = signal(true);
  protected readonly motion = motionAllowed();
  protected readonly rootClass = computed(() => cn("ui-awc", this.className()));

  private readonly foldedState = useChange<boolean>(
    () => this.collapsed(),
    () => this.defaultCollapsed(),
    (next) => this.onCollapsedChange.emit(next),
  );
  protected readonly folded = this.foldedState.value;

  private readonly tick = useNow(
    () => this.now() === undefined,
    () => undefined,
    30_000,
  );

  private wanted: "divider" | "action" | null = null;
  private lastAction: string | null = null;
  private revealing = false;
  private lastFolded: boolean | null = null;
  private seenKinds: Map<string, string> | null = null;

  protected readonly text = computed<AwaySummaryLabels>(() => {
    const overrides = this.labels();
    return {
      ...LABELS,
      ...overrides,
      action: { ...LABELS.action, ...overrides?.action },
    };
  });

  private readonly clock = computed(() => {
    const fixed = this.now();
    if (fixed === undefined) return this.tick();
    return typeof fixed === "number" ? fixed : fixed.getTime();
  });

  private readonly sinceMs = computed(() => timeOf(this.since()) ?? this.clock());

  protected readonly sorted = computed(() => {
    const order = ORDER;
    return this.items().toSorted((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  });

  protected readonly counts = computed<Record<AwayKind, number>>(() => {
    const values = this.items();
    return {
      "needs-you": values.filter((item) => item.kind === "needs-you").length,
      failed: values.filter((item) => item.kind === "failed").length,
      done: values.filter((item) => item.kind === "done").length,
    };
  });

  protected readonly shownKinds = computed(() => ORDER.filter((kind) => this.counts()[kind] > 0));

  private readonly rows = computed<AwayRow[]>(() => {
    const working = this.busyIds();
    const labels = this.text();
    return this.sorted().map((item) => ({
      item,
      action: item.action === false ? null : (item.action ?? labels.action[item.kind]),
      title: typeof item.action === "string" ? item.action : undefined,
      working: working.has(item.id),
    }));
  });

  protected readonly visible = computed(() => this.rows().slice(0, this.limit()));
  protected readonly revealed = computed(() => this.rows().slice(this.limit()));

  protected readonly head = computed(() => {
    const text = this.text();
    if (this.timeStyle() === "clock") {
      return text.since(
        new Intl.DateTimeFormat(this.locale(), { hour: "numeric", minute: "2-digit" }).format(
          this.sinceMs(),
        ),
      );
    }
    return awayDuration(this.clock() - this.sinceMs());
  });

  protected readonly dividerText = computed(() =>
    this.text().collapsed(this.head(), this.items().length),
  );

  protected readonly moreLabel = computed(() => this.text().showMore(this.revealed().length));

  protected readonly countsLabel = computed(() =>
    this.shownKinds()
      .map((kind) => this.countLabel(kind, this.counts()[kind]))
      .join(", "),
  );

  constructor() {
    effect(() => {
      const folded = this.folded();
      const wanted = this.wanted;
      this.wanted = null;
      if (!folded) {
        if (wanted === "action") {
          const root = this.hostRoot();
          const target =
            (this.lastAction
              ? root?.querySelector<HTMLElement>(`[data-row="${this.lastAction}"] .ui-awc__act`)
              : null) ?? root?.querySelector<HTMLElement>(".ui-awc__rows .ui-awc__act");
          target?.focus();
        }
        return;
      }
      if (wanted === "divider") {
        this.dividerRef()?.nativeElement.focus();
        return;
      }
      const active = document.activeElement;
      if (active && this.folderRef()?.nativeElement.contains(active)) {
        this.dividerRef()?.nativeElement.focus();
      }
    });

    effect(() => {
      const folded = this.folded();
      if (this.lastFolded === null) {
        this.lastFolded = folded;
        return;
      }
      if (this.lastFolded === folded) return;
      this.lastFolded = folded;
      this.settled.set(false);
    });

    effect(() => {
      if (this.motion || this.folded()) return;
      this.settled.set(true);
    });

    effect(() => {
      if (!this.expanded() || !this.revealing) return;
      this.revealing = false;
      this.hostRoot()?.querySelector<HTMLElement>(".ui-awc__extra .ui-awc__act")?.focus();
    });

    effect(() => {
      const values = this.items();
      const next = new Map(values.map((item) => [item.id, item.kind]));
      const before = this.seenKinds;
      this.seenKinds = next;
      if (!before) return;
      const changed = values.filter(
        (item) => before.has(item.id) && before.get(item.id) !== item.kind,
      );
      const added = values.filter((item) => !before.has(item.id));
      if (changed.length === 0 && added.length === 0) return;
      const parts = [...changed, ...added]
        .map((item) => `${item.title}: ${this.kindState(item.kind)}`)
        .join(". ");
      const needs = values.filter((item) => item.kind === "needs-you").length;
      this.announce.set(
        `${parts}. ${needs > 0 ? this.text().attention(needs) : "Nothing needs you"}`,
      );
    });
  }

  private hostRoot(): HTMLElement | null {
    return (this.folderRef()?.nativeElement.parentElement as HTMLElement | null) ?? null;
  }

  protected countLabel(kind: AwayKind, count: number): string {
    const text = this.text();
    if (kind === "needs-you") return text.attention(count);
    if (kind === "failed") return text.failed(count);
    return text.done(count);
  }

  protected kindState(kind: AwayKind): string {
    if (kind === "needs-you") return "needs you";
    return kind;
  }

  protected fold(target: "divider" | "action"): void {
    this.wanted = target;
    this.settled.set(false);
    if (target === "divider") this.onDismiss.emit();
    this.foldedState.set(target === "divider");
  }

  protected openFromDivider(): void {
    this.fold("action");
  }

  protected onKeyDown(event: KeyboardEvent): void {
    if (event.key !== "Escape" || this.folded()) return;
    event.preventDefault();
    this.fold("divider");
  }

  protected onTransitionEnd(event: TransitionEvent): void {
    if (event.target !== this.folderRef()?.nativeElement) return;
    if (event.propertyName !== "grid-template-rows") return;
    this.settled.set(true);
  }

  protected remember(id: string): void {
    this.lastAction = id;
  }

  protected act(row: AwayRow): void {
    if (row.working) return;
    const result = this.onAction()?.(row.item.id, row.item);
    if (!result || typeof result.then !== "function") return;
    const clear = () => {
      this.busyIds.update((current) => {
        const next = new Set(current);
        next.delete(row.item.id);
        return next;
      });
    };
    this.busyIds.update((current) => new Set(current).add(row.item.id));
    result.then(clear, clear);
  }

  protected toggleMore(): void {
    if (this.expanded()) {
      this.expanded.set(false);
      return;
    }
    this.revealing = true;
    this.expanded.set(true);
  }
}
