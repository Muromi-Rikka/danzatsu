import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  afterRenderEffect,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from "@angular/core";
import type { ElementRef } from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { DropdownMenu } from "@danzatsu/agent-ui-angular/dropdown-menu";
import { MenuContent, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "@ui-sdk/angular/menu";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/context-map/context-map.css";

export type ContextBlockKind =
  | "system"
  | "tools"
  | "memory"
  | "file"
  | "chat"
  | "result"
  | "summary";

export interface ContextBlockItem {
  label: string;
  icon?: TemplateRef<unknown>;
}

export interface ContextBlock {
  id: string;
  label: string;
  kind: ContextBlockKind;
  tokens: number;
  detail?: string;
  icon?: TemplateRef<unknown>;
  items?: ContextBlockItem[];
}

export interface ContextCompactionState {
  before: ContextBlock[];
  summarized?: string[];
  dropped?: string[];
  /** Id of the summary block in `blocks`. */
  summary?: string;
}

export interface ContextAgent {
  id: string;
  name: string;
  limit?: number;
  limitLabel?: string;
  model?: string;
  icon?: TemplateRef<unknown>;
}

export interface ContextMapProps {
  blocks: ContextBlock[];
  limit: number;
  model?: string;
  modelIcon?: TemplateRef<unknown>;
  agents?: ContextAgent[];
  agent?: string;
  onAgentChange?: (id: string) => void;
  compaction?: ContextCompactionState | null;
  view?: "before" | "after";
  onViewChange?: (view: "before" | "after") => void;
  status?: string;
  onSelect?: (block: ContextBlock | null) => void;
  title?: string;
  className?: string;
}

const NO_AGENTS: ContextAgent[] = [];

const GAP = 3;

const KIND_LABEL: Record<ContextBlockKind, string> = {
  system: "System prompt",
  tools: "Tools",
  memory: "Memory",
  file: "File",
  chat: "Chat",
  result: "Tool result",
  summary: "Summary",
};

const FATE_LABEL = {
  retained: "· retained",
  summarized: "· summarized",
  dropped: "· dropped",
} as const;

const FREE_ID = "__free";

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Compact token label in the chunk's style: 4800 → "4.8k", 169600 → "170k". */
function shortTokens(tokens: number): string {
  const value = Number.isFinite(tokens) ? Math.max(0, tokens) : 0;
  if (value >= 999_500) {
    return `${(value / 1_000_000).toFixed(value >= 995_000 ? 0 : 1).replace(/\.0$/, "")}M`;
  }
  if (value >= 100_000) return `${Math.round(value / 1000)}k`;
  if (value >= 1000) return `${(value / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(Math.round(value));
}

function validLimit(value: number | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/** Dedupe ids, fall back to file/its label and clamp token counts. */
function normalizeBlocks(blocks: ContextBlock[]): ContextBlock[] {
  const seen = new Map<string, number>();
  const normalized: ContextBlock[] = [];
  const source = Array.isArray(blocks) ? blocks : [];
  for (const block of source) {
    if (!block) continue;
    const base = block.id;
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    const kind: ContextBlockKind = block.kind in KIND_LABEL ? block.kind : "file";
    normalized.push({
      ...block,
      id: count > 1 ? `${base}#${count}` : base,
      kind,
      label: block.label.trim() || KIND_LABEL[kind],
      tokens: Number.isFinite(block.tokens) ? Math.max(0, block.tokens) : 0,
    });
  }
  return normalized;
}

/** Split the box by half the running total, recursively: the chunk's treemap. */
function layout(
  entries: Array<{ id: string; value: number }>,
  box: Box,
  out: Map<string, Box>,
): void {
  if (!entries.length) return;
  if (entries.length === 1) {
    out.set(entries[0]!.id, box);
    return;
  }
  const total = entries.reduce((sum, entry) => sum + entry.value, 0) || 1;
  let running = 0;
  let count = 1;
  for (
    let index = 0;
    index < entries.length - 1 &&
    ((running += entries[index]!.value), (count = index + 1), !(running >= total / 2));
    index += 1
  );
  const share = entries.slice(0, count).reduce((sum, entry) => sum + entry.value, 0) / total;
  if (box.w >= box.h) {
    const split = box.w * share;
    layout(entries.slice(0, count), { x: box.x, y: box.y, w: split, h: box.h }, out);
    layout(entries.slice(count), { x: box.x + split, y: box.y, w: box.w - split, h: box.h }, out);
  } else {
    const split = box.h * share;
    layout(entries.slice(0, count), { x: box.x, y: box.y, w: box.w, h: split }, out);
    layout(entries.slice(count), { x: box.x, y: box.y + split, w: box.w, h: box.h - split }, out);
  }
}

/** The nearest ancestor that clips, so the tooltip stays inside the card's frame. */
function clipRect(node: HTMLElement): { left: number; top: number; right: number; bottom: number } {
  let parent = node.parentElement;
  while (parent && parent !== document.body && getComputedStyle(parent).overflow === "visible") {
    parent = parent.parentElement;
  }
  return parent && parent !== document.body
    ? parent.getBoundingClientRect()
    : { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
}

function isFateKey(key: string): key is "retained" | "summarized" | "dropped" {
  return key === "retained" || key === "summarized" || key === "dropped";
}

function rollText(key: string, kind: ContextBlockKind): string {
  return isFateKey(key) ? FATE_LABEL[key] : `· ${KIND_LABEL[kind]}`;
}

interface TileView {
  id: string;
  block: ContextBlock | null;
  box: Box;
  isFree: boolean;
  name: boolean;
  tokens: boolean;
  kind: boolean;
  fate: string | undefined;
  label: string;
}

interface FatesInfo {
  beforeTokens: number;
  afterTokens: number;
  retained: { count: number; tokens: number };
  summarized: { count: number; tokens: number; summaryTokens: number | undefined };
  dropped: { count: number; tokens: number };
}

const SIDES: Array<"before" | "after"> = ["before", "after"];

const SPINNER = Array.from({ length: 8 }, (_, index) => index);

@Component({
  selector: "dz-context-map",
  imports: [
    NgTemplateOutlet,
    DropdownMenu,
    MenuTrigger,
    MenuContent,
    MenuRadioGroup,
    MenuRadioItem,
  ],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div [attr.class]="rootClass()">
      <header class="ui-cmpc__bar">
        <span class="ui-cmpc__mark">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <rect x="1.8" y="1.8" width="7" height="12.4" rx="1.6" fill="currentColor" />
            <rect
              x="10"
              y="1.8"
              width="4.2"
              height="6"
              rx="1.4"
              fill="currentColor"
              opacity="0.6"
            />
            <rect
              x="10"
              y="9"
              width="4.2"
              height="5.2"
              rx="1.4"
              fill="currentColor"
              opacity="0.3"
            />
          </svg>
        </span>
        <span class="ui-cmpc__title" [attr.id]="titleId" [attr.title]="title()">{{ title() }}</span>
        <span class="ui-cmpc__pick">
          <dz-dropdown-menu [open]="menu()" (onOpenChange)="menu.set($event)">
            @if (current(); as agent) {
              <button
                uiMenuTrigger
                type="button"
                class="ui-cmpc__who ui-cmpc__agent"
                [attr.title]="agent.name"
              >
                @if (agent.icon) {
                  <span class="ui-cmpc__logo" aria-hidden="true" (error)="hideBroken($event)">
                    <ng-container *ngTemplateOutlet="agent.icon" />
                  </span>
                }
                <span class="ui-cmpc__model">{{ agent.name }}</span>
                @if (validLimit(agent.limit)) {
                  <span class="ui-cmpc__limit">{{ shortTokens(limitValue()) }}</span>
                }
                <svg class="ui-cmpc__chev" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                  <path
                    d="m3.5 4.75 2.5 2.5 2.5-2.5"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            } @else if (model() || modelIcon()) {
              <span class="ui-cmpc__who" [attr.title]="model() ?? null">
                @if (modelIcon()) {
                  <span class="ui-cmpc__logo" aria-hidden="true" (error)="hideBroken($event)">
                    <ng-container *ngTemplateOutlet="modelIcon()" />
                  </span>
                }
                @if (model()) {
                  <span class="ui-cmpc__model">{{ model() }}</span>
                }
                @if (validLimit(limit())) {
                  <span class="ui-cmpc__limit">{{ shortTokens(limitValue()) }}</span>
                }
              </span>
            }
            @if (current(); as agent) {
              <span *uiMenuContent="menuProps" class="ui-cmpc__menu">
                <div
                  uiMenuRadioGroup
                  style="display: contents"
                  [value]="agent.id"
                  (valueChange)="pickAgent($event)"
                >
                  @for (candidate of list(); track candidate.id) {
                    <button
                      uiMenuRadioItem
                      [value]="candidate.id"
                      [closeOnSelect]="true"
                      type="button"
                      class="ui-cmpc__option"
                    >
                      <span class="ui-cmpc__logo" aria-hidden="true" (error)="hideBroken($event)">
                        <ng-container *ngTemplateOutlet="candidate.icon ?? null" />
                      </span>
                      <span class="ui-cmpc__option-text" [attr.title]="optionTitle(candidate)">
                        <span class="ui-cmpc__option-name">{{ candidate.name }}</span>
                        @if (candidate.model) {
                          <span class="ui-cmpc__option-model">{{ candidate.model }}</span>
                        }
                      </span>
                      @if (validLimit(candidate.limit)) {
                        <span class="ui-cmpc__limit">{{ shortTokens(candidate.limit) }}</span>
                      }
                    </button>
                  }
                </div>
              </span>
            }
          </dz-dropdown-menu>
        </span>
        @if (status()) {
          <span class="ui-cmpc__status" [attr.title]="status()">
            <svg class="ui-cmpc__spin" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              @for (index of spinner; track index) {
                <line
                  x1="8"
                  y1="1.75"
                  x2="8"
                  y2="4.75"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  [attr.opacity]="1 - index * 0.11"
                  [attr.transform]="'rotate(' + -index * 45 + ' 8 8)'"
                />
              }
            </svg>
            <span class="ui-cmpc__status-text">{{ status() }}</span>
          </span>
        }
        <span class="ui-cmpc__sum">
          @if (compaction()) {
            <span class="ui-cmpc__compare" role="group" aria-label="Compaction">
              @for (entry of sides; track entry) {
                <button
                  type="button"
                  [attr.aria-pressed]="side() === entry"
                  (click)="changeSide(entry)"
                >
                  {{ entry === "before" ? "Before" : "After" }}
                </button>
              }
            </span>
          }
          <span
            ><b class="ui-cmpc__used">{{ shortTokens(used()) }}</b> /
            {{ shortTokens(limitValue()) }}</span
          >
          <span class="ui-cmpc__pct" [attr.data-level]="level()">{{ percent() }}%</span>
        </span>
      </header>

      <div
        #area
        class="ui-cmpc__area"
        role="list"
        [attr.aria-labelledby]="titleId"
        (mouseleave)="hovered.set(null)"
      >
        @for (tile of tiles(); track tile.id) {
          <div
            role="listitem"
            class="ui-cmpc__tile"
            [attr.data-kind]="tile.isFree ? 'free' : tile.block?.kind"
            [attr.data-fate]="tile.fate"
            [attr.data-dim]="hovered() && hovered() !== tile.id ? '' : null"
            [attr.aria-label]="tile.label"
            [attr.data-pinned]="pinned() === tile.id ? '' : null"
            [attr.style]="tileStyle(tile.box)"
            (mouseenter)="hovered.set(tile.id)"
            (click)="clickTile(tile)"
          >
            @if (
              side() === "before" &&
              tile.block &&
              beforeIds().has(tile.id) &&
              fateFor(tile.id) === "summarized" &&
              tile.box.w >= 40 &&
              tile.box.h >= 28
            ) {
              <span class="ui-cmpc__badge" title="Summarized – click for more" aria-hidden="true">
                <ng-container *ngTemplateOutlet="foldIcon" />
              </span>
            }
            <span class="ui-cmpc__label" aria-hidden="true"
              ><span class="ui-cmpc__name" [attr.data-show]="tile.name ? '' : null">
                @if (tile.block?.icon && !tile.isFree) {
                  <span class="ui-cmpc__icon" (error)="hideBroken($event)"
                    ><ng-container *ngTemplateOutlet="tile.block!.icon!"
                  /></span>
                }
                {{ tile.isFree ? "Free" : tile.block?.label }}</span
              ><span class="ui-cmpc__tokens" [attr.data-show]="tile.tokens ? '' : null"
                >{{ shortTokens(tileValue(tile)) }}
                @if (tile.block) {
                  <span class="ui-cmpc__kind" [attr.data-show]="tile.kind ? '' : null"
                    >{{ " "
                    }}<span class="ui-cmpc__roll">
                      @if (rollOut()[tile.id]) {
                        <span class="ui-cmpc__roll-out" aria-hidden="true">{{
                          rollOut()[tile.id]
                        }}</span>
                      }
                      <span
                        class="ui-cmpc__roll-in"
                        [attr.data-rolling]="rollOut()[tile.id] ? '' : null"
                        >{{ rollText(tile) }}</span
                      ></span
                    ></span
                  >
                }
              </span></span
            >
          </div>
        }
      </div>

      @if (activeBlock(); as block) {
        <div #tip class="ui-cmpc__tip" role="tooltip">
          <span class="ui-cmpc__tip-head">
            @if (block.icon) {
              <span class="ui-cmpc__logo" aria-hidden="true" (error)="hideBroken($event)">
                <ng-container *ngTemplateOutlet="block.icon" />
              </span>
            } @else {
              <span class="ui-cmpc__swatch" [attr.data-kind]="block.kind" aria-hidden="true"></span>
            }
            <span class="ui-cmpc__tip-name">{{ block.label }}</span>
          </span>
          <span class="ui-cmpc__tip-meta">
            {{ kindLabel(block.kind) }} · {{ shortTokens(block.tokens) }} tokens ·
            {{ tooltipPercent(block) }}%
          </span>
          @if (block.detail) {
            <span class="ui-cmpc__tip-detail">{{ block.detail }}</span>
          }
          @if (compaction() && side() === "before" && beforeIds().has(block.id)) {
            <span class="ui-cmpc__tip-fate" [attr.data-fate]="fateFor(block.id)">
              @switch (fateFor(block.id)) {
                @case ("summarized") {
                  <ng-container *ngTemplateOutlet="foldIcon" />
                }
                @case ("dropped") {
                  <ng-container *ngTemplateOutlet="dropIcon" />
                }
                @default {
                  <ng-container *ngTemplateOutlet="retainedIcon" />
                }
              }
              {{ fateText(block) }}
            </span>
          }
          @if (compaction() && side() === "after" && block.id === compaction()!.summary) {
            <span class="ui-cmpc__tip-fate" data-fate="summary">
              <ng-container *ngTemplateOutlet="foldIcon" />
              {{ summaryText() }}
            </span>
          }
          @if (block.items && block.items.length > 0) {
            <ul class="ui-cmpc__tip-items">
              @for (item of visibleItems(block); track item.label) {
                <li>
                  @if (item.icon) {
                    <span class="ui-cmpc__logo" aria-hidden="true" (error)="hideBroken($event)">
                      <ng-container *ngTemplateOutlet="item.icon" />
                    </span>
                  }
                  <span class="ui-cmpc__tip-item">{{ item.label }}</span>
                </li>
              }
              @if (block.items.length > 12) {
                <li class="ui-cmpc__tip-more">+{{ hiddenItems(block) }} more</li>
              }
            </ul>
          }
        </div>
      }

      @if (!compaction()) {
        <div class="ui-cmpc__fates-row">
          <span class="ui-cmpc__roll">
            <span class="ui-cmpc__roll-in">
              <p class="ui-cmpc__fates ui-cmpc__fates--none">
                Not compacted yet – once it is, compare before and after here.
              </p>
            </span>
          </span>
        </div>
      } @else if (fatesInfo(); as fates) {
        <div class="ui-cmpc__fates-row">
          <span class="ui-cmpc__roll">
            <span class="ui-cmpc__roll-in">
              <p class="ui-cmpc__fates">
                <b>{{ shortTokens(fates.beforeTokens) }} → {{ shortTokens(fates.afterTokens) }}</b
                ><span class="ui-cmpc__fate" data-fate="kept"
                  >{{ fates.retained.count }} kept · {{ shortTokens(fates.retained.tokens) }}</span
                >
                @if (fates.summarized.count > 0) {
                  <span class="ui-cmpc__fate" data-fate="summarized"
                    >{{ fates.summarized.count }} summarized ·
                    {{ shortTokens(fates.summarized.tokens) }}
                    @if (fates.summarized.summaryTokens !== undefined) {
                      into {{ shortTokens(fates.summarized.summaryTokens) }}
                    }
                  </span>
                }
                @if (fates.dropped.count > 0) {
                  <span class="ui-cmpc__fate" data-fate="dropped"
                    >{{ fates.dropped.count }} dropped ·
                    {{ shortTokens(fates.dropped.tokens) }}</span
                  >
                }
              </p>
            </span>
          </span>
        </div>
      }

      <ng-template #retainedIcon>
        <svg viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path
            d="m2.5 6.3 2.3 2.2 4.7-5"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </ng-template>
      <ng-template #dropIcon>
        <svg viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path
            d="m3.2 3.2 5.6 5.6M8.8 3.2 3.2 8.8"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </svg>
      </ng-template>
      <ng-template #foldIcon>
        <svg viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path
            d="M6 1.5v3.2M4.4 3.3 6 4.9l1.6-1.6M6 10.5V7.3M4.4 8.7 6 7.1l1.6 1.6M2 6h8"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </ng-template>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContextMap {
  readonly blocks = input.required<ContextBlock[]>();
  readonly limit = input.required<number>();
  readonly model = input<string>();
  readonly modelIcon = input<TemplateRef<unknown>>();
  readonly agents = input<ContextAgent[]>(NO_AGENTS);
  readonly agent = input<string>();
  readonly compaction = input<ContextCompactionState | null>();
  readonly view = input<"before" | "after">();
  readonly status = input<string>();
  readonly title = input("Context");
  readonly className = input("");

  readonly onAgentChange = output<string>();
  readonly onViewChange = output<"before" | "after">();
  readonly onSelect = output<ContextBlock | null>();

  private static nextId = 0;

  protected readonly titleId = `dz-cmpc-title-${(ContextMap.nextId += 1)}`;
  protected readonly spinner = SPINNER;
  protected readonly sides = SIDES;
  protected readonly menuProps = {};

  protected readonly menu = signal(false);
  protected readonly pinned = signal<string | null>(null);
  protected readonly hovered = signal<string | null>(null);
  protected readonly measure = signal({ w: 0, h: 0 });
  protected readonly localSide = signal<"before" | "after">("after");
  protected readonly rollOut = signal<Record<string, string | null>>({});

  private readonly areaRef = viewChild<ElementRef<HTMLElement>>("area");
  private readonly tipRef = viewChild<ElementRef<HTMLElement>>("tip");

  private readonly rollKeys = new Map<string, string>();
  private readonly rollTimers = new Map<string, number>();

  protected readonly rootClass = computed(() => cn("ui-cmpc", this.className()));

  protected readonly list = computed(() =>
    (this.agents() ?? []).filter(
      (entry, index, all) => entry && all.findIndex((other) => other?.id === entry.id) === index,
    ),
  );

  protected readonly current = computed(() => {
    const list = this.list();
    return list.find((entry) => entry.id === this.agent()) ?? list[0];
  });

  protected readonly shown = computed(() => normalizeBlocks(this.blocks()));
  protected readonly before = computed(() => normalizeBlocks(this.compaction()?.before ?? []));
  protected readonly beforeIds = computed(() => new Set(this.before().map((block) => block.id)));

  protected readonly side = computed<"before" | "after">(() =>
    this.compaction() ? (this.view() ?? this.localSide()) : "after",
  );

  protected readonly sidesBlocks = computed(() =>
    this.side() === "before" && this.compaction() ? this.before() : this.shown(),
  );

  protected readonly used = computed(() =>
    this.sidesBlocks().reduce((sum, block) => sum + block.tokens, 0),
  );

  protected readonly limitValue = computed(() => {
    const windowSize = this.current()?.limit ?? this.limit();
    return validLimit(windowSize) ? windowSize : Math.max(1, this.used());
  });

  protected readonly free = computed(() => Math.max(0, this.limitValue() - this.used()));
  protected readonly ratio = computed(() => this.used() / this.limitValue());
  protected readonly percent = computed(() => Math.round(this.ratio() * 100));
  protected readonly level = computed<"full" | "high" | undefined>(() =>
    this.ratio() >= 0.95 ? "full" : this.ratio() >= 0.8 ? "high" : undefined,
  );

  protected readonly blocksById = computed(
    () => new Map(this.sidesBlocks().map((block) => [block.id, block] as const)),
  );

  protected readonly placed = computed(() => {
    const sides = this.sidesBlocks();
    const free = this.free();
    const entries: Array<{ id: string; block: ContextBlock | null; value: number }> = sides
      .filter((block) => block.tokens > 0)
      .map((block) => ({ id: block.id, block, value: block.tokens }));
    if (free > 0) entries.push({ id: FREE_ID, block: null, value: free });
    const boxes = new Map<string, Box>();
    const measure = this.measure();
    if (measure.w > 0 && measure.h > 0 && entries.length > 0) {
      layout(entries, { x: GAP, y: GAP, w: measure.w - GAP * 2, h: measure.h - GAP * 2 }, boxes);
    }
    return entries.flatMap((entry) => {
      const box = boxes.get(entry.id);
      return box ? [{ ...entry, box }] : [];
    });
  });

  protected readonly tiles = computed<TileView[]>(() => {
    const side = this.side();
    const compaction = this.compaction();
    const beforeIds = this.beforeIds();
    return this.placed().map((item) => {
      const isFree = item.id === FREE_ID;
      const block = item.block;
      const { box } = item;
      const name = box.w >= 54 && box.h >= 28;
      const tokens = name && box.h >= 44;
      const kind = tokens && box.w >= 120;
      let fate: string | undefined;
      if (!isFree && compaction) {
        if (side === "before") {
          fate = beforeIds.has(item.id) ? this.fateFor(item.id) : undefined;
        } else {
          fate = item.id === compaction.summary ? "summary" : undefined;
        }
      }
      const label = block
        ? `${block.label}, ${KIND_LABEL[block.kind]} – ${shortTokens(item.value)} tokens`
        : `Free – ${shortTokens(item.value)} tokens`;
      return { id: item.id, block, box, isFree, name, tokens, kind, fate, label };
    });
  });

  protected readonly activeKey = computed(() => {
    const hover = this.hovered();
    return hover && hover !== FREE_ID ? hover : this.pinned();
  });

  protected readonly activeBlock = computed(() => {
    const key = this.activeKey();
    return key ? (this.blocksById().get(key) ?? null) : null;
  });

  protected readonly fatesInfo = computed<FatesInfo | null>(() => {
    const compaction = this.compaction();
    if (!compaction) return null;
    const tokens = (set: ContextBlock[]) =>
      set.reduce((sum, block) => sum + Math.max(0, block.tokens), 0);
    const pick = (fate: "retained" | "summarized" | "dropped") =>
      this.before().filter(
        (block) =>
          (compaction.summarized?.includes(block.id)
            ? "summarized"
            : compaction.dropped?.includes(block.id)
              ? "dropped"
              : "retained") === fate,
      );
    const retained = pick("retained");
    const summarized = pick("summarized");
    const dropped = pick("dropped");
    const summary = this.shown().find((block) => block.id === compaction.summary);
    return {
      beforeTokens: tokens(this.before()),
      afterTokens: tokens(this.shown()),
      retained: { count: retained.length, tokens: tokens(retained) },
      summarized: {
        count: summarized.length,
        tokens: tokens(summarized),
        summaryTokens: summary ? summary.tokens : undefined,
      },
      dropped: { count: dropped.length, tokens: tokens(dropped) },
    };
  });

  constructor() {
    effect((onCleanup) => {
      if (!this.pinned()) return;
      const escape = (event: KeyboardEvent) => {
        if (event.key === "Escape") this.pinned.set(null);
      };
      document.addEventListener("keydown", escape);
      onCleanup(() => document.removeEventListener("keydown", escape));
    });

    effect((onCleanup) => {
      const node = this.areaRef()?.nativeElement;
      if (!node) return;
      const read = () => {
        const rect = node.getBoundingClientRect();
        const w = node.clientWidth || rect.width;
        const h = node.clientHeight || rect.height;
        this.measure.update((previous) =>
          previous.w === w && previous.h === h ? previous : { w, h },
        );
      };
      read();
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(read);
      observer.observe(node);
      onCleanup(() => observer.disconnect());
    });

    effect(() => {
      this.compaction();
      untracked(() => this.localSide.set("after"));
    });

    effect(() => {
      const side = this.side();
      const sides = this.sidesBlocks();
      const beforeIds = this.beforeIds();
      const currentOut = untracked(this.rollOut);
      const next: Record<string, string | null> = {};
      for (const block of sides) {
        const key = side === "before" && beforeIds.has(block.id) ? this.fateFor(block.id) : "kind";
        const previous = this.rollKeys.get(block.id);
        this.rollKeys.set(block.id, key);
        if (previous !== undefined && previous !== key) {
          next[block.id] = rollText(previous, block.kind);
          const running = this.rollTimers.get(block.id);
          if (running !== undefined) window.clearTimeout(running);
          this.rollTimers.set(
            block.id,
            window.setTimeout(() => {
              this.rollTimers.delete(block.id);
              this.rollOut.update((current) => ({ ...current, [block.id]: null }));
            }, 360),
          );
        } else if (currentOut[block.id]) {
          next[block.id] = currentOut[block.id] ?? null;
        }
      }
      this.rollOut.set(next);
    });

    afterRenderEffect(() => {
      const area = this.areaRef()?.nativeElement;
      const tip = this.tipRef()?.nativeElement;
      const key = this.activeKey();
      const block = this.activeBlock();
      if (!area || !tip || !key || !block) return;
      const entry = this.placed().find((item) => item.id === key);
      const box = entry?.box;
      if (!box) return;
      const width = tip.offsetWidth;
      const height = tip.offsetHeight;
      const origin = area.getBoundingClientRect();
      const clip = clipRect(area);
      const frame = {
        l: clip.left - origin.left + 8,
        t: clip.top - origin.top + 8,
        r: clip.right - origin.left - 8,
        b: clip.bottom - origin.top - 8,
      };
      const left = Math.max(frame.l, Math.min(box.x + box.w / 2 - width / 2, frame.r - width));
      const above = box.y - height - 8;
      const below = box.y + box.h + 8;
      const top =
        above >= frame.t
          ? above
          : below + height <= frame.b
            ? below
            : Math.max(frame.t, Math.min(box.y + 8, frame.b - height));
      tip.style.left = `${left}px`;
      tip.style.top = `${top}px`;
    });
  }

  protected shortTokens = shortTokens;
  protected validLimit = validLimit;
  protected kindLabel(kind: ContextBlockKind): string {
    return KIND_LABEL[kind];
  }

  protected fateFor(id: string): "retained" | "summarized" | "dropped" {
    const compaction = this.compaction();
    return compaction?.summarized?.includes(id)
      ? "summarized"
      : compaction?.dropped?.includes(id)
        ? "dropped"
        : "retained";
  }

  protected fateText(block: ContextBlock): string {
    const fate = this.fateFor(block.id);
    return fate === "summarized"
      ? "Folded into the summary"
      : fate === "dropped"
        ? "Dropped when it compacted"
        : "Kept as it was";
  }

  protected summaryText(): string {
    const compaction = this.compaction();
    const folded = this.before().filter((entry) => compaction?.summarized?.includes(entry.id));
    const tokens = folded.reduce((sum, entry) => sum + entry.tokens, 0);
    return `From ${folded.length.toLocaleString("en-US")} ${
      folded.length === 1 ? "block" : "blocks"
    }, ${shortTokens(tokens)} before`;
  }

  protected tooltipPercent(block: ContextBlock): string {
    return (Math.round((block.tokens / this.limitValue()) * 1000) / 10).toLocaleString("en-US");
  }

  protected optionTitle(agent: ContextAgent): string {
    return [agent.name, agent.model].filter(Boolean).join(" · ");
  }

  protected pickAgent(next: string): void {
    if (next !== this.current()?.id) this.onAgentChange.emit(next);
  }

  protected changeSide(next: "before" | "after"): void {
    this.localSide.set(next);
    this.onViewChange.emit(next);
  }

  protected clickTile(tile: TileView): void {
    if (tile.isFree) {
      this.onSelect.emit(null);
      return;
    }
    this.pinned.update((previous) => (previous === tile.id ? null : tile.id));
    this.onSelect.emit(tile.block ?? null);
  }

  protected tileStyle(box: Box): string {
    return cssText({
      "--x": `${box.x}px`,
      "--y": `${box.y}px`,
      "--w": `${box.w}px`,
      "--h": `${box.h}px`,
    });
  }

  protected tileValue(tile: TileView): number {
    const block = tile.block;
    if (block) return block.tokens;
    return this.free();
  }

  protected rollText(tile: TileView): string {
    const block = tile.block;
    if (!block) return "";
    return this.side() === "before" && this.beforeIds().has(tile.id)
      ? FATE_LABEL[this.fateFor(tile.id)]
      : `· ${KIND_LABEL[block.kind]}`;
  }

  protected visibleItems(block: ContextBlock): ContextBlockItem[] {
    if (!block.items) return [];
    return block.items.slice(0, block.items.length > 12 ? 11 : 12);
  }

  protected hiddenItems(block: ContextBlock): string {
    if (!block.items) return "0";
    return (block.items.length - 12 + 1).toLocaleString("en-US");
  }

  protected hideBroken(event: Event): void {
    (event.currentTarget as HTMLElement).style.display = "none";
  }
}
