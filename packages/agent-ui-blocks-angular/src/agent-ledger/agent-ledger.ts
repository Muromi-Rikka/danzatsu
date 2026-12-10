import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  input,
  output,
  signal,
} from "@angular/core";
import { Button } from "@danzatsu/agent-ui-angular/button";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import { useNow } from "../lib/now";
import { useChange } from "../lib/use-change";
import "@danzatsu/agent-ui-core/css/agent-ledger/agent-ledger.css";

export interface RecordEntry {
  id: string;
  action: string;
  target?: string;
  system: string;
  icon?: TemplateRef<unknown>;
  at: number;
  change?: [string, string];
  detail?: string;
  reversible?: boolean;
  dependsOn?: string[];
}

export interface AgentLedgerProps {
  entries: RecordEntry[];
  agent?: string;
  now?: number;
  reverted?: string[];
  defaultReverted?: string[];
  onUndo?: (ids: string[]) => void;
  onRedo?: (ids: string[]) => void;
  focusEntry?: string | null;
  title?: string;
  className?: string;
}

const NO_REVERTED: string[] = [];
let nextId = 0;

/** The chunk's clock: "just now", then s/m/h/d, and a short date past 30 days. */
function relTime(at: number, now: number): string {
  const gap = now - at;
  if (gap > -60_000 && gap < 2_592_000_000) {
    const total = Math.max(0, Math.round(gap / 1_000));
    if (total < 10) return "just now";
    if (total < 60) return `${total}s ago`;
    const minutes = Math.floor(total / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`;
  }
  const sameYear = new Date(at).getFullYear() === new Date(now).getFullYear();
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: sameYear ? undefined : "numeric",
  }).format(at);
}

function dependentsOf(entries: RecordEntry[], id: string): RecordEntry[] {
  const out: RecordEntry[] = [];
  const seen = new Set([id]);
  const queue = [id];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const entry of entries) {
      if (seen.has(entry.id) || !entry.dependsOn?.includes(current)) continue;
      seen.add(entry.id);
      out.push(entry);
      queue.push(entry.id);
    }
  }
  return out;
}

function whatOf(entry: RecordEntry): string {
  return entry.target ? `${entry.action} ${entry.target}` : entry.action;
}

interface RowView {
  isReverted: boolean;
  reversible: boolean;
  preview: boolean;
  kind: "also" | "kept" | undefined;
  dependents: number;
  change: [string, string] | undefined;
}

@Component({
  selector: "dz-agent-ledger",
  imports: [Button, NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div [attr.class]="rootClass()">
      <header class="ui-ldgc__bar">
        <span class="ui-ldgc__mark">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <rect
              x="2"
              y="1.8"
              width="12"
              height="12.4"
              rx="2.6"
              stroke="currentColor"
              stroke-width="1.3"
            />
            <path
              d="M5 5.4h6M5 8h6M5 10.6h3.6"
              stroke="currentColor"
              stroke-width="1.3"
              stroke-linecap="round"
            />
          </svg>
        </span>
        <span class="ui-ldgc__title" [attr.id]="titleId">{{ title() }}</span>
        @if (agent()) {
          <span class="ui-ldgc__agent">{{ agent() }}</span>
        }
        <span class="ui-ldgc__sum">
          <span>
            <b>{{ ordered().length }}</b>
            {{ ordered().length === 1 ? " change" : " changes" }}
          </span>
          @if (revertedSet().size > 0) {
            <span class="ui-ldgc__sum-undone">
              <b>{{ revertedSet().size }}</b>
              {{ " undone" }}
            </span>
          }
        </span>
      </header>

      <ol class="ui-ldgc__panel" [attr.aria-labelledby]="titleId">
        @for (entry of ordered(); track entry.id) {
          @let row = rowOf(entry);
          <li
            class="ui-ldgc__row"
            [attr.data-initial]="initialSet().has(entry.id) ? '' : null"
            [attr.data-undone]="row.isReverted ? '' : null"
            [attr.data-preview]="row.preview ? '' : null"
            [attr.data-chain]="row.kind ?? null"
            [attr.style]="rowStyle(entry)"
          >
            <span class="ui-ldgc__icon" aria-hidden="true">
              @if (entry.icon) {
                <ng-container *ngTemplateOutlet="entry.icon" />
              } @else {
                {{ entry.system.slice(0, 1).toUpperCase() }}
              }
            </span>
            <div class="ui-ldgc__main">
              <span class="ui-ldgc__what" [attr.title]="whatOf(entry)">
                <span class="ui-ldgc__action" dir="auto">{{ entry.action }}</span>
                @if (entry.target) {
                  <span class="ui-ldgc__target" dir="auto">{{ entry.target }}</span>
                }
                <span class="ui-ldgc__strike" aria-hidden="true"></span>
              </span>
              <span
                class="ui-ldgc__change"
                [attr.title]="
                  row.change ? row.change[0] + ' → ' + row.change[1] : (entry.detail ?? null)
                "
              >
                @if (row.change) {
                  <span class="ui-ldgc__before" dir="auto">{{ row.change[0] }}</span>
                  <span class="ui-ldgc__arrow" aria-label="to">→</span>
                  <span class="ui-ldgc__after" dir="auto">{{ row.change[1] }}</span>
                } @else {
                  <span class="ui-ldgc__detail" dir="auto">{{ entry.detail }}</span>
                }
              </span>
            </div>
            <div class="ui-ldgc__end">
              @if (row.kind) {
                <span class="ui-ldgc__flag" [attr.data-kind]="row.kind">
                  @if (row.kind === "kept") {
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M4.26781 18.8447C4.49269 20.515 5.87613 21.8235 7.55966 21.9009C8.97627 21.966 10.4153 22 12 22C13.5847 22 15.0237 21.966 16.4403 21.9009C18.1239 21.8235 19.5073 20.515 19.7322 18.8447C19.879 17.7547 20 16.6376 20 15.5C20 14.3624 19.879 13.2453 19.7322 12.1553C19.5073 10.485 18.1239 9.17649 16.4403 9.09909C15.0237 9.03397 13.5847 9 12 9C10.4153 9 8.97627 9.03397 7.55966 9.09909C5.87613 9.17649 4.49269 10.485 4.26781 12.1553C4.12104 13.2453 4 14.3624 4 15.5C4 16.6376 4.12104 17.7547 4.26781 18.8447Z"
                        stroke="currentColor"
                        stroke-width="1.8"
                      />
                      <path
                        d="M7.5 9V6.5C7.5 4.01472 9.51472 2 12 2C14.4853 2 16.5 4.01472 16.5 6.5V9"
                        stroke="currentColor"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="1.8"
                      />
                    </svg>
                    Can't undo
                  } @else {
                    Also undone
                  }
                </span>
              } @else {
                <span
                  class="ui-ldgc__time"
                  [attr.data-hide]="row.isReverted || row.reversible ? '' : null"
                >
                  @if (row.isReverted) {
                    Undone
                  } @else {
                    {{ relTime(entry.at, clock()) }}
                    <span class="ui-ldgc__sys"> · {{ entry.system }}</span>
                  }
                </span>
                @if (row.reversible) {
                  <dz-button
                    [unstyled]="true"
                    type="button"
                    className="ui-ldgc__act"
                    [ariaLabel]="actionLabel(entry, row)"
                    (mouseenter)="pointed.set(entry.id)"
                    (mouseleave)="unpoint(entry.id)"
                    (focusin)="pointed.set(entry.id)"
                    (focusout)="unpoint(entry.id)"
                    (onAction)="row.isReverted ? redo(entry) : undo(entry)"
                  >
                    @if (row.isReverted) {
                      <svg
                        width="13"
                        height="13"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M20 7H9C5.68629 7 3 9.68629 3 13C3 16.3137 5.68629 19 9 19H16"
                          stroke="currentColor"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          stroke-width="1.8"
                        />
                        <path
                          d="M16 3L20 7L16 11"
                          stroke="currentColor"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          stroke-width="1.8"
                        />
                      </svg>
                    } @else {
                      <svg
                        width="13"
                        height="13"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M4 7H15C18.3137 7 21 9.68629 21 13C21 16.3137 18.3137 19 15 19H8"
                          stroke="currentColor"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          stroke-width="1.8"
                        />
                        <path
                          d="M8 3L4 7L8 11"
                          stroke="currentColor"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          stroke-width="1.8"
                        />
                      </svg>
                    }
                    <span class="ui-ldgc__act-label">{{ row.isReverted ? "Redo" : "Undo" }}</span>
                  </dz-button>
                }
              }
            </div>
          </li>
        }
      </ol>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgentLedger {
  readonly entries = input.required<RecordEntry[]>();
  readonly agent = input<string>();
  readonly now = input<number>();
  readonly reverted = input<string[]>();
  readonly defaultReverted = input<string[]>(NO_REVERTED);
  readonly focusEntry = input<string | null>();
  readonly title = input("Ledger");
  readonly className = input("");

  readonly onUndo = output<string[]>();
  readonly onRedo = output<string[]>();

  protected readonly titleId = `dz-agent-ledger-${nextId++}`;
  private readonly change = useChange<string[]>(this.reverted, () => this.defaultReverted());
  private readonly pointed = signal<string | null>(null);
  private readonly clock = useNow(() => true, this.now, 15_000);
  private readonly order = signal<Record<string, number>>({});

  protected readonly ordered = computed(() =>
    [...this.entries()].toSorted((left, right) => right.at - left.at),
  );

  protected readonly revertedSet = computed(() => new Set(this.change.value()));
  protected readonly active = computed(() => this.focusEntry() ?? this.pointed());

  private initial: Set<string> | undefined;

  protected initialSet(): Set<string> {
    this.initial ??= new Set(this.entries().map((entry) => entry.id));
    return this.initial;
  }

  protected readonly chainKind = computed(() => {
    const kinds = new Map<string, "also" | "kept">();
    const active = this.active();
    if (active === null || active === undefined) return kinds;
    for (const dependent of this.chainOf(active)) {
      kinds.set(dependent.id, dependent.reversible === false ? "kept" : "also");
    }
    return kinds;
  });

  protected rootClass(): string {
    return cn("ui-ldgc", this.className());
  }

  protected rowStyle(entry: RecordEntry): string {
    return cssText({ "--o": this.order()[entry.id] ?? 0 });
  }

  protected relTime(at: number, now: number): string {
    return relTime(at, now);
  }

  protected whatOf(entry: RecordEntry): string {
    return whatOf(entry);
  }

  protected rowOf(entry: RecordEntry): RowView {
    const isReverted = this.revertedSet().has(entry.id);
    const reversible = entry.reversible !== false;
    const preview = this.active() === entry.id;
    const kind = preview ? undefined : this.chainKind().get(entry.id);
    const dependents = isReverted || !reversible ? 0 : this.chainOf(entry.id).length;
    const change =
      entry.change && (entry.change[0].trim() || entry.change[1].trim()) ? entry.change : undefined;
    return { isReverted, reversible, preview, kind, dependents, change };
  }

  protected chainOf(id: string): RecordEntry[] {
    return dependentsOf(this.entries(), id).filter((entry) => !this.revertedSet().has(entry.id));
  }

  protected actionLabel(entry: RecordEntry, row: RowView): string {
    if (row.isReverted) return `Redo: ${whatOf(entry)}`;
    return `Undo: ${whatOf(entry)}${
      row.dependents > 0 ? ` – and ${row.dependents} that build on it` : ""
    }`;
  }

  protected unpoint(id: string): void {
    this.pointed.update((current) => (current === id ? null : current));
  }

  protected undo(entry: RecordEntry): void {
    const dependents = this.chainOf(entry.id);
    const ids = [
      entry.id,
      ...dependents.filter((item) => item.reversible !== false).map((item) => item.id),
    ];
    this.order.set(Object.fromEntries(ids.map((id, index) => [id, index])));
    const current = this.change.value();
    this.change.set([...current, ...ids.filter((id) => !current.includes(id))]);
    this.pointed.set(null);
    this.onUndo.emit(ids);
  }

  protected redo(entry: RecordEntry): void {
    const ids = [
      entry.id,
      ...dependentsOf(this.entries(), entry.id)
        .filter((item) => this.revertedSet().has(item.id))
        .map((item) => item.id),
    ];
    this.order.set({});
    this.change.set(this.change.value().filter((id) => !ids.includes(id)));
    this.onRedo.emit(ids);
  }
}
