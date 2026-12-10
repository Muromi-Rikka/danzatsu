import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  TemplateRef,
  afterNextRender,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from "@angular/core";
import { Popover as UiPopover, PopoverContent as UiPopoverContent } from "@ui-sdk/angular/popover";
import { Radio as UiRadio, RadioGroup as UiRadioGroup } from "@ui-sdk/angular/radio";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import {
  FILE_FOLD,
  FILE_PAGE,
  PAGE_COLORS,
  deliveredGlyph,
  memoryGlyph,
  retriedGlyph,
  systemGlyph,
  toolGlyph,
  wastedGlyph,
} from "./icons";
import "@danzatsu/agent-ui-core/css/token-flow/token-flow.css";

export type TokenSourceKind = "system" | "user" | "agent" | "tool" | "file" | "memory";
export type TokenOutcomeTone = "delivered" | "retried" | "wasted";
export type TokenUnit = "tokens" | "cost";

export interface TokenApp {
  name: string;
  path?: string;
  icon?: TemplateRef<unknown>;
  color?: string;
  tile?: string;
}

export interface TokenSource {
  id: string;
  label: string;
  kind?: TokenSourceKind;
  color?: string;
  avatar?: string;
  apps?: TokenApp[];
  total?: number;
  file?: string;
}

export interface TokenModel {
  id: string;
  label: string;
  logo?: TemplateRef<unknown>;
  price?: number;
  color?: string;
}

export interface TokenOutcome {
  id: string;
  label: string;
  tone?: TokenOutcomeTone;
  color?: string;
}

export interface TokenLink {
  from: string;
  to: string;
  tokens: number;
  cost?: number;
}

export interface TokenFlowProps {
  sources: TokenSource[];
  models: TokenModel[];
  outcomes: TokenOutcome[];
  links: TokenLink[];
  previous?: { tokens?: number; cost?: number };
  unit?: TokenUnit;
  defaultUnit?: TokenUnit;
  onUnitChange?: (unit: TokenUnit) => void;
  streaming?: boolean;
  title?: string;
  height?: number;
  className?: string;
}

const PIXELS = [false, true, false, true, false, true, true, false, true];
const ALL_PIXELS = [true, true, true, true, true, true, true, true, true];
const PIXEL_DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];
export const PIXEL_CELLS = PIXELS.map((on, index) => ({
  key: `px-${String(index)}`,
  on,
  delay: PIXEL_DELAYS[index] ?? 0,
}));
export const ALL_CELLS = ALL_PIXELS.map((on, index) => ({
  key: `all-${String(index)}`,
  on,
  delay: PIXEL_DELAYS[index] ?? 0,
}));
const FRONT_OFFSETS = [0, 0.5];

const KIND_COLOR: Record<TokenSourceKind, string> = {
  system: "var(--ui-tflc-k-system)",
  user: "var(--ui-tflc-k-user)",
  agent: "var(--ui-tflc-k-agent)",
  tool: "var(--ui-tflc-k-tool)",
  file: "var(--ui-tflc-k-file)",
  memory: "var(--ui-tflc-k-memory)",
};

const KIND_LABEL: Record<TokenSourceKind, string> = {
  system: "System prompt",
  user: "You",
  agent: "Agent",
  tool: "Tool results",
  file: "Files",
  memory: "Memory",
};

const TONE_COLOR: Record<TokenOutcomeTone, string> = {
  delivered: "var(--ui-tflc-t-delivered)",
  retried: "var(--ui-tflc-t-retried)",
  wasted: "var(--ui-tflc-t-wasted)",
};

const KINDS: TokenSourceKind[] = ["system", "user", "agent", "tool", "file", "memory"];
const TONES: TokenOutcomeTone[] = ["delivered", "retried", "wasted"];

const GLYPHS: Record<string, string[]> = {
  system: systemGlyph,
  tool: toolGlyph,
  memory: memoryGlyph,
  delivered: deliveredGlyph,
  retried: retriedGlyph,
  wasted: wastedGlyph,
};

/** Geometry, in px, of the diagram. */
const SIDE_W = 164;
const MID_W = 188;
const COMPACT_SIDE_W = 64;
const COMPACT_MID_W = 128;
const MIN_W = 680;
const COMPACT_MIN_W = 264;
const COMPACT_AT = 600;
const GAP = 8;
const TOP = 6;
const PAD = 12;
const SIDE_H = 64;
const MID_H = 72;
const SLIM_H = 28;
const MAX_SIDE_H = 96;
const MAX_MID_H = 132;
const COMPACT_SIDE_H = 48;
const COMPACT_MID_H = 52;
const COMPACT_MAX_SIDE_H = 80;
const COMPACT_MAX_MID_H = 92;
const SLIM_AT = 7;
const BAND_X = 10;

/** The three smoothing clocks, in ms. */
const TAU_TOKENS = 1_000;
const TAU_COST = 260;
const TAU_SHOWN = 900;

let UID_SEQ = 0;

/** Token counts the flow prints: plain under 1 000, one decimal K under 99 950, then K/M/B. */
const tokenText = (value: number): string => {
  const count = Math.max(0, Math.round(value));
  if (count < 1_000) return String(count);
  if (count < 99_950) return `${(count / 1_000).toFixed(1)}K`;
  if (count < 999_500) return `${Math.round(count / 1_000)}K`;
  if (count < 9_999_500) return `${(count / 1_000_000).toFixed(1)}M`;
  return `${(count / 1_000_000_000).toFixed(1)}B`;
};

/** The head keeps totals in rounded K up to a million. */
const tokenTotal = (value: number): string => {
  const count = Math.max(0, Math.round(value));
  return count >= 1_000 && count < 1_000_000 ? `${Math.round(count / 1_000)}K` : tokenText(count);
};

const money = (value: number): string => {
  const amount = Math.max(0, value);
  if (amount === 0) return "$0";
  if (amount < 0.01) return "<$0.01";
  if (amount < 100) return `$${amount.toFixed(2)}`;
  if (amount < 10_000) return `$${Math.round(amount).toLocaleString("en-US")}`;
  if (amount < 1_000_000) return `$${(amount / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return `$${(amount / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
};

/** Cards only start rounding above a hundred dollars. */
const cardMoney = (value: number): string =>
  value < 99.995 ? `$${Math.max(0, value).toFixed(2)}` : money(value);

/** Dollars per thousand tokens, the unit models are compared in. */
const unitPrice = (price: number): string => {
  const perThousand = price / 1_000;
  return perThousand <= 0
    ? "–"
    : perThousand < 0.0001
      ? "<$0.0001"
      : `$${perThousand.toFixed(perThousand < 0.01 ? 4 : 3)}`;
};

/** A share of the flow, as a fraction: the bars and the wording are drawn from it. */
const shareText = (fraction: number): string => {
  if (!Number.isFinite(fraction) || fraction <= 0) return "0%";
  if (fraction < 0.01) return "<1%";
  return `${Math.round(fraction * 100)}%`;
};

const clampShare = (value: number, total: number): number =>
  total > 0 ? Math.min(1, value / total) : 0;

const countOf = (value: number | undefined): number =>
  typeof value === "number" && Number.isFinite(value) ? Math.max(0, value) : 0;

const textOf = (value: unknown): string => (typeof value === "string" ? value : "");

const clockNow = (): number =>
  typeof performance === "undefined" ? Date.now() : performance.now();

interface Card {
  key: string;
  id: string;
  col: 0 | 1 | 2;
  index: number;
  label: string;
  color: string;
  price: number;
  source?: TokenSource;
  model?: TokenModel;
  outcome?: TokenOutcome;
  kind: TokenSourceKind;
  tone: TokenOutcomeTone;
}

interface Flow {
  key: string;
  a: Card;
  b: Card;
  tokens: number;
  cost: number;
}

interface Built {
  cards: Card[];
  flows: Flow[];
  byKey: Map<string, Card>;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Index {
  incoming: Map<string, Flow[]>;
  outgoing: Map<string, Flow[]>;
}

interface Layout {
  width: number;
  height: number;
  inner: number;
  compact: boolean;
  slim: [boolean, boolean, boolean];
  sideW: number;
  midW: number;
  xs: [number, number, number];
  boxes: Map<string, Box>;
  scale: number;
}

interface Observed {
  tok: number;
  usd: number;
}

interface View extends Observed {
  shownTok: number;
  shownUsd: number;
}

interface Anim {
  at: number;
  links: Map<string, Observed>;
  shown: Map<string, Observed>;
  total: Observed;
  mix: number;
}

function dedupe<T extends { id: string }>(list: T[] | undefined): T[] {
  const out: T[] = [];
  if (!Array.isArray(list)) return out;
  for (const entry of list) {
    if (!entry || typeof entry.id !== "string" || entry.id === "") continue;
    if (out.some((known) => known.id === entry.id)) continue;
    out.push(entry);
  }
  return out;
}

function buildCards(
  sources: TokenSource[],
  models: TokenModel[],
  outcomes: TokenOutcome[],
  links: TokenLink[],
): Built {
  const sourceCards: Card[] = [];
  for (const source of dedupe(sources)) {
    const kind =
      source.kind && KINDS.includes(source.kind)
        ? source.kind
        : (KINDS[sourceCards.length % 6] ?? "system");
    sourceCards.push({
      key: `s:${source.id}`,
      id: source.id,
      col: 0,
      index: sourceCards.length,
      label: textOf(source.label).trim() || KIND_LABEL[kind],
      color: textOf(source.color) || KIND_COLOR[kind],
      price: 0,
      source,
      kind,
      tone: "delivered",
    });
  }
  const modelCards: Card[] = [];
  for (const model of dedupe(models)) {
    modelCards.push({
      key: `m:${model.id}`,
      id: model.id,
      col: 1,
      index: modelCards.length,
      label: textOf(model.label).trim() || model.id,
      color: textOf(model.color) || "var(--ui-tflc-model)",
      price: countOf(model.price ?? 0),
      model,
      kind: "system",
      tone: "delivered",
    });
  }
  const outcomeCards: Card[] = [];
  for (const outcome of dedupe(outcomes)) {
    const tone =
      outcome.tone && TONES.includes(outcome.tone)
        ? outcome.tone
        : (TONES[outcomeCards.length % 3] ?? "delivered");
    outcomeCards.push({
      key: `o:${outcome.id}`,
      id: outcome.id,
      col: 2,
      index: outcomeCards.length,
      label: textOf(outcome.label).trim() || outcome.id,
      color: textOf(outcome.color) || TONE_COLOR[tone],
      price: 0,
      outcome,
      kind: "system",
      tone,
    });
  }

  const cards = [...sourceCards, ...modelCards, ...outcomeCards];
  const byKey = new Map(cards.map((card) => [card.key, card]));
  const sourceById = new Map(sourceCards.map((card) => [card.id, card]));
  const modelById = new Map(modelCards.map((card) => [card.id, card]));
  const outcomeById = new Map(outcomeCards.map((card) => [card.id, card]));

  const pairs = new Map<string, Flow>();
  if (Array.isArray(links)) {
    for (const link of links) {
      if (!link) continue;
      const from = textOf(link.from);
      const to = textOf(link.to);
      const fromModel = modelById.get(from);
      const toModel = modelById.get(to);
      const fromSource = sourceById.get(from);
      const toOutcome = outcomeById.get(to);
      let a: Card | undefined;
      let b: Card | undefined;
      if (fromSource && toModel) {
        a = fromSource;
        b = toModel;
      } else if (fromModel && toOutcome) {
        a = fromModel;
        b = toOutcome;
      }
      if (!a || !b) continue;
      const target = a.col === 1 ? a : b;
      const tokens = countOf(link.tokens);
      const cost =
        typeof link.cost === "number" && Number.isFinite(link.cost)
          ? Math.max(0, link.cost)
          : (tokens * target.price) / 1_000_000;
      const key = `${a.key}>${b.key}`;
      const known = pairs.get(key);
      if (known) {
        known.tokens += tokens;
        known.cost += cost;
      } else {
        pairs.set(key, { key, a, b, tokens, cost });
      }
    }
  }
  return { cards, flows: [...pairs.values()], byKey };
}

function stageTotals(flows: Flow[], pick: (flow: Flow) => number): number {
  let from = 0;
  let into = 0;
  for (const flow of flows) {
    if (flow.a.col === 0) from += pick(flow);
    else into += pick(flow);
  }
  return Math.max(from, into);
}

function targetTotals(flows: Flow[]): Observed {
  return {
    tok: Math.max(
      stageTotals(flows, (flow) => flow.tokens),
      0,
    ),
    usd: Math.max(
      stageTotals(flows, (flow) => flow.cost),
      0,
    ),
  };
}

function buildLayout(
  columns: [Card[], Card[], Card[]],
  index: Index,
  shares: Map<string, number>,
  width: number,
  height: number,
): Layout {
  const compact = width > 0 && width < COMPACT_AT;
  const sideW = compact ? COMPACT_SIDE_W : SIDE_W;
  const midW = compact ? COMPACT_MID_W : MID_W;
  const W = Math.max(compact ? COMPACT_MIN_W : MIN_W, width || 760);
  const slim: [boolean, boolean, boolean] = [
    columns[0].length > SLIM_AT,
    false,
    columns[2].length > SLIM_AT,
  ];
  const minHeight = (col: number): number =>
    compact
      ? col === 1
        ? COMPACT_MID_H
        : COMPACT_SIDE_H
      : col === 1
        ? MID_H
        : slim[col]
          ? SLIM_H
          : SIDE_H;
  const maxHeight = (col: number): number =>
    compact
      ? col === 1
        ? COMPACT_MAX_MID_H
        : COMPACT_MAX_SIDE_H
      : col === 1
        ? MAX_MID_H
        : slim[col]
          ? SLIM_H
          : MAX_SIDE_H;

  const stack = (card: Card): number => {
    const out = sharesOf(index, shares, card);
    return Math.max(out.in, out.out);
  };

  const tall = Math.max(
    countOf(height) || 400,
    ...columns.map(
      (column, col) => column.length * minHeight(col) + Math.max(0, column.length - 1) * GAP + PAD,
    ),
  );
  const inner = tall - PAD;
  const midX = Math.round((W - midW) / 2);
  const xs: [number, number, number] = [0, midX, W - sideW];
  const ys: [number, number, number] = [sideW, midW, sideW];

  const colShare = columns.map((column) => {
    const total = column.reduce((sum, card) => sum + stack(card), 0);
    return total > 0 ? 1 / total : 1;
  });

  const heightsAt = (scale: number, ratios: number[]): number[][] =>
    columns.map((column, col) =>
      column.map((card) =>
        Math.max(
          minHeight(col),
          Math.min(maxHeight(col), stack(card) * (ratios[col] ?? 1) * scale + PAD),
        ),
      ),
    );

  const fits = (scale: number): boolean =>
    heightsAt(scale, colShare).every(
      (heights) =>
        heights.reduce((sum, value) => sum + value, 0) + GAP * Math.max(0, heights.length - 1) <=
        inner + 0.01,
    );

  let scale = inner * 0.5;
  for (const card of columns.flat()) {
    const weight = stack(card);
    if (weight <= 0) continue;
    const col = card.col;
    scale = Math.min(scale, (maxHeight(col) - PAD) / (weight * (colShare[col] ?? 1)));
  }
  if (scale > 0 && !fits(scale)) {
    let low = 0;
    let high = scale;
    for (let pass = 0; pass < 24; pass += 1) {
      const mid = (low + high) / 2;
      if (fits(mid)) low = mid;
      else high = mid;
    }
    scale = low;
  }

  const heights = heightsAt(scale, [1, 1, 1]);
  const boxes = new Map<string, Box>();
  const chartHeight = tall;
  if (columns.some((column) => column.length > 0)) {
    columns.forEach((column, col) => {
      const columnHeights = heights[col] ?? [];
      const columnHeight =
        columnHeights.reduce((sum, value) => sum + value, 0) + GAP * Math.max(0, column.length - 1);
      let y = TOP + Math.max(0, inner - columnHeight) / 2;
      column.forEach((card, cardIndex) => {
        const cardHeight = columnHeights[cardIndex] ?? minHeight(col);
        boxes.set(card.key, { x: xs[col] ?? 0, y, w: ys[col] ?? sideW, h: cardHeight });
        y += cardHeight + GAP;
      });
    });
  }

  return {
    width: W,
    height: chartHeight,
    inner: chartHeight,
    compact,
    slim,
    sideW,
    midW,
    xs,
    boxes,
    scale,
  };
}

/** A card's target volume: the larger of what pours in and what pours out. */
function sharesOf(
  index: Index,
  shares: Map<string, number>,
  card: Card,
): { in: number; out: number } {
  let into = 0;
  let out = 0;
  for (const flow of index.incoming.get(card.key) ?? []) into += shares.get(flow.key) ?? 0;
  for (const flow of index.outgoing.get(card.key) ?? []) out += shares.get(flow.key) ?? 0;
  return { in: into, out };
}

function indexFlows(flows: Flow[]): Index {
  const incoming = new Map<string, Flow[]>();
  const outgoing = new Map<string, Flow[]>();
  for (const flow of flows) {
    const from = outgoing.get(flow.a.key) ?? [];
    from.push(flow);
    outgoing.set(flow.a.key, from);
    const to = incoming.get(flow.b.key) ?? [];
    to.push(flow);
    incoming.set(flow.b.key, to);
  }
  return { incoming, outgoing };
}

function bandPath(x0: number, y0: number, x1: number, y1: number, w: number): string {
  const bend = (x1 - x0) * 0.5;
  return (
    `M${x0} ${y0}C${x0 + bend} ${y0} ${x1 - bend} ${y1} ${x1} ${y1}` +
    `L${x1} ${y1 + w}C${x1 - bend} ${y1 + w} ${x0 + bend} ${y0 + w} ${x0} ${y0 + w}Z`
  );
}

function settle(
  origin: number,
  target: number,
  at: number,
  now: number,
  tau: number,
  eps: number,
): number {
  const since = Math.max(0, now - at);
  const moved = origin + (target - origin) * (1 - Math.exp(-since / tau));
  return Math.abs(moved - target) <= eps ? target : moved;
}

function settleMix(origin: number, target: number, at: number, now: number): number {
  const since = Math.max(0, now - at);
  const moved = origin + (target - origin) * (1 - Math.exp(-since / TAU_SHOWN));
  return Math.abs(target - moved) < 0.004 ? target : moved;
}

function appsOf(source: TokenSource | undefined): TokenApp[] {
  if (!source || !Array.isArray(source.apps)) return [];
  return source.apps.filter((app) => app && typeof app.name === "string" && app.name.trim());
}

@Component({
  selector: "dz-tflc-glyph",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <svg
      class="ui-tflc__glyph"
      [attr.viewBox]="'0 0 24 24'"
      [attr.fill]="'none'"
      [attr.stroke]="'currentColor'"
      [attr.stroke-width]="'1.5'"
      [attr.stroke-linecap]="'round'"
      [attr.stroke-linejoin]="'round'"
      aria-hidden="true"
    >
      @for (d of paths(); track $index) {
        <path [attr.d]="d" />
      }
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TokenFlowGlyph {
  readonly name = input("system");
  protected readonly paths = computed(() => GLYPHS[this.name()] ?? []);
}

@Component({
  selector: "dz-tflc-file",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <svg class="ui-tflc__doc" [attr.viewBox]="'0 0 16 20'" aria-hidden="true">
      <path class="ui-tflc__doc-page" [attr.d]="FILE_PAGE" />
      <path class="ui-tflc__doc-fold" [attr.d]="FILE_FOLD" />
      <text
        class="ui-tflc__doc-ext"
        x="7.75"
        y="15.6"
        [attr.text-anchor]="'middle'"
        [attr.font-size]="'4.4'"
        [attr.style]="'fill: ' + fill()"
      >
        {{ label() }}
      </text>
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TokenFlowFileGlyph {
  readonly ext = input<string>();
  protected readonly FILE_PAGE = FILE_PAGE;
  protected readonly FILE_FOLD = FILE_FOLD;
  protected readonly label = computed(() => (this.ext() ?? "PDF").toUpperCase().slice(0, 4));
  protected readonly fill = computed(
    () => PAGE_COLORS[this.label().toLowerCase()] ?? "var(--ui-tflc-x-gray)",
  );
}

@Component({
  selector: "dz-tflc-pixels",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <span
      class="ui-tflc__mark"
      [attr.data-busy]="busy() ? '' : null"
      aria-hidden="true"
      [attr.style]="colorStyle()"
    >
      @for (cell of cells(); track cell.key) {
        <i
          [attr.data-on]="cell.on ? '' : null"
          [attr.style]="'animation-delay: ' + cell.delay + 'ms'"
        ></i>
      }
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TokenFlowPixels {
  readonly cells = input<ReadonlyArray<{ key: string; on: boolean; delay: number }>>(PIXEL_CELLS);
  readonly busy = input(false);
  readonly color = input<string>();
  protected readonly colorStyle = computed(() =>
    this.color() ? cssText({ "--ui-tflc-mark": this.color() }) : null,
  );
}

@Component({
  selector: "dz-tflc-icon",
  imports: [NgTemplateOutlet, TokenFlowGlyph, TokenFlowFileGlyph, TokenFlowPixels],
  styles: [":where(:host) { display: contents; }"],
  template: `
    @if (card().col === 1) {
      <span class="ui-tflc__logo" aria-hidden="true">
        @if (logo(); as logo) {
          <ng-container [ngTemplateOutlet]="logo" />
        } @else {
          <span class="ui-tflc__letter">{{ letter() }}</span>
        }
      </span>
    } @else if (card().col === 2) {
      <span class="ui-tflc__icon" [attr.style]="'color: ' + card().color" aria-hidden="true">
        <dz-tflc-glyph [name]="card().tone" />
      </span>
    } @else {
      <span class="ui-tflc__icon" [attr.style]="'color: ' + card().color" aria-hidden="true">
        @switch (card().kind) {
          @case ("user") {
            @if (avatar() && !broken().has(avatar()!)) {
              <img
                class="ui-tflc__avatar"
                [attr.src]="avatar()"
                alt=""
                (error)="onBroken.emit(avatar()!)"
              />
            } @else {
              <dz-tflc-pixels [cells]="ALL_CELLS" color="var(--ui-tflc-ink)" />
            }
          }
          @case ("agent") {
            <dz-tflc-pixels [cells]="PIXEL_CELLS" [busy]="busy()" [color]="card().color" />
          }
          @case ("file") {
            <dz-tflc-file [ext]="fileExt()" />
          }
          @default {
            <dz-tflc-glyph [name]="card().kind" />
          }
        }
      </span>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TokenFlowCardIcon {
  readonly card = input.required<Card>();
  readonly busy = input(false);
  readonly broken = input<ReadonlySet<string>>(new Set());
  readonly onBroken = output<string>();

  protected readonly ALL_CELLS = ALL_CELLS;
  protected readonly PIXEL_CELLS = PIXEL_CELLS;
  protected readonly avatar = computed(() => textOf(this.card().source?.avatar));
  protected readonly logo = computed(() => this.card().model?.logo);
  protected readonly letter = computed(() => (this.card().label.trim()[0] ?? "?").toUpperCase());
  protected readonly fileExt = computed(() => {
    const named = textOf(this.card().source?.file);
    if (named) return named;
    return /\.([a-z0-9]{1,4})$/i.exec(this.card().label)?.[1] ?? "";
  });
}

@Component({
  selector: "dz-tflc-apps",
  imports: [NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    @if (shown().length > 0) {
      <span class="ui-tflc__apps" aria-hidden="true">
        @for (app of shown(); track $index) {
          <span class="ui-tflc__app" [attr.style]="app.tile ? 'background: ' + app.tile : null">
            @if (app.icon; as icon) {
              <span class="ui-tflc__app-icon" aria-hidden="true">
                <ng-container [ngTemplateOutlet]="icon" />
              </span>
            } @else if (app.path) {
              <svg [attr.viewBox]="'0 0 24 24'" aria-hidden="true">
                <path [attr.d]="app.path" [attr.fill]="app.color ?? 'currentColor'" />
              </svg>
            } @else {
              <span class="ui-tflc__app-letter" aria-hidden="true">{{ letterOf(app) }}</span>
            }
          </span>
        }
        @if (more() > 0) {
          <span class="ui-tflc__app-more">+{{ more() > 99 ? "99" : more() }}</span>
        }
      </span>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TokenFlowApps {
  readonly source = input.required<TokenSource>();
  protected readonly shown = computed(() => appsOf(this.source()).slice(0, 3));
  protected readonly more = computed(() =>
    Math.max(
      0,
      Math.round(countOf(this.source().total) || appsOf(this.source()).length) -
        this.shown().length,
    ),
  );
  protected letterOf(app: TokenApp): string {
    return (app.name.trim()[0] ?? "?").toUpperCase();
  }
}

interface CardView {
  card: Card;
  style: string;
  dim: boolean;
  slim: boolean;
  compact: boolean;
  primary: string;
  secondary: string;
  share: number;
  splits: Array<{ key: string; style: string }>;
  hasApps: boolean;
  label: string;
  price: string;
}

interface BandView {
  key: string;
  gradient: string;
  d: string;
  litD: string | null;
  dim: boolean;
  waveDim: boolean;
}

interface DetailList {
  title: string;
  rows: Array<{
    key: string;
    card: Card;
    label: string;
    style: string;
    bar: string;
    amount: string;
  }>;
  more: number;
}

interface DetailView {
  card: Card;
  label: string;
  style: string;
  top: number;
  min: number;
  stats: Array<{ label: string; value: string }>;
  lists: DetailList[];
}

@Component({
  selector: "dz-token-flow",
  imports: [
    UiPopover,
    UiPopoverContent,
    UiRadio,
    UiRadioGroup,
    TokenFlowCardIcon,
    TokenFlowApps,
    TokenFlowPixels,
  ],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <section [attr.class]="rootClass()" [attr.aria-labelledby]="uid + '-t'">
      <div
        uiPopover
        style="display: contents"
        [open]="open() !== null"
        (openChange)="onPopoverChange($event)"
      >
        <header class="ui-tflc__head">
          <div class="ui-tflc__head-row">
            <dz-tflc-pixels [busy]="streaming() && !still()" />
            <span class="ui-tflc__title" [id]="uid + '-t'" dir="auto">{{
              title() || "Token flow"
            }}</span>
            <span
              uiRadioGroup
              class="ui-tflc__switch"
              aria-label="Show"
              [value]="current()"
              (valueChange)="pickUnit($event)"
            >
              <button
                uiRadio
                value="tokens"
                type="button"
                class="ui-tflc__opt"
                data-unit="tokens"
                aria-label="Tokens"
              >
                Tokens
              </button>
              <button
                uiRadio
                value="cost"
                type="button"
                class="ui-tflc__opt"
                data-unit="cost"
                aria-label="Cost in dollars"
              >
                $
              </button>
            </span>
          </div>
          <div class="ui-tflc__sum">
            <b class="ui-tflc__big">{{
              current() === "cost" ? money(shownUsd()) : tokenTotal(shownTok())
            }}</b>
            <span class="ui-tflc__unit">{{ unitText() }}</span>
            <span class="ui-tflc__other">{{
              current() === "cost" ? tokenTotal(shownTok()) + " tokens" : money(shownUsd())
            }}</span>
            @if (streaming() && diff(); as diff) {
              @if (diff.before > 0) {
                <span class="ui-tflc__delta" data-flat="">
                  Last run {{ current() === "cost" ? money(diff.before) : tokenText(diff.before) }}
                </span>
              }
            }
            @if (diff(); as diff) {
              @if (diff.change !== null && Number.isFinite(diff.change)) {
                <span
                  class="ui-tflc__delta"
                  [attr.data-up]="diff.change > 0.005 ? '' : null"
                  [attr.data-flat]="Math.abs(diff.change) <= 0.005 ? '' : null"
                >
                  {{
                    Math.abs(diff.change) <= 0.005
                      ? "Same as last run"
                      : (diff.change > 0 ? "+" : "−") +
                        Math.min(999, Math.round(Math.abs(diff.change) * 100)) +
                        "% vs last run"
                  }}
                </span>
              }
            }
          </div>
        </header>

        <div #scroll class="ui-tflc__scroll">
          @if (empty()) {
            <div class="ui-tflc__empty" [attr.style]="'height: ' + emptyHeight() + 'px'">
              No tokens yet
            </div>
          } @else {
            <div
              class="ui-tflc__chart"
              role="group"
              [attr.aria-label]="(title() || 'Token flow') + ': sources, models and outcomes'"
              [attr.style]="chartStyle()"
              (pointerleave)="hover.set(null)"
            >
              <svg
                class="ui-tflc__svg"
                [attr.width]="layout().width"
                [attr.height]="layout().height"
                [attr.viewBox]="'0 0 ' + layout().width + ' ' + layout().height"
                aria-hidden="true"
                [attr.data-active]="highlight().litCard ? '' : null"
              >
                <defs>
                  @for (gradient of gradients(); track gradient.id) {
                    <linearGradient
                      [attr.id]="gradient.id"
                      [attr.gradientUnits]="'userSpaceOnUse'"
                      [attr.x1]="gradient.x1"
                      y1="0"
                      [attr.x2]="gradient.x2"
                      y2="0"
                    >
                      <stop offset="0" [attr.style]="gradient.startStyle" />
                      <stop offset="1" [attr.style]="gradient.endStyle" />
                    </linearGradient>
                  }
                  @if (!still() && flows().length > 0) {
                    <linearGradient [attr.id]="uid + '-front'" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0" stop-color="#fff" stop-opacity="0" />
                      <stop offset="0.55" stop-color="#fff" stop-opacity="1" />
                      <stop offset="1" stop-color="#fff" stop-opacity="0" />
                    </linearGradient>
                    @for (duration of [streaming() ? 3.8 : 7]; track duration) {
                      <mask
                        [attr.id]="uid + '-wave'"
                        [attr.maskUnits]="'userSpaceOnUse'"
                        x="0"
                        y="0"
                        [attr.width]="layout().width"
                        [attr.height]="layout().height"
                      >
                        @for (offset of FRONT_OFFSETS; track offset) {
                          <rect
                            [attr.x]="-Math.round(layout().width * 0.42)"
                            y="0"
                            [attr.width]="Math.round(layout().width * 0.42)"
                            [attr.height]="layout().height"
                            [attr.fill]="'url(#' + uid + '-front)'"
                          >
                            <animate
                              attributeName="x"
                              [attr.from]="String(-Math.round(layout().width * 0.42))"
                              [attr.to]="String(layout().width)"
                              [attr.dur]="duration + 's'"
                              [attr.begin]="String(-(offset * duration)) + 's'"
                              repeatCount="indefinite"
                            />
                          </rect>
                        }
                      </mask>
                    }
                  }
                </defs>
                <g class="ui-tflc__bands">
                  @for (band of bands(); track band.key) {
                    <g class="ui-tflc__lane">
                      <path
                        class="ui-tflc__band"
                        [attr.d]="band.d"
                        [attr.fill]="'url(#' + band.gradient + ')'"
                        [attr.stroke]="'url(#' + band.gradient + ')'"
                        [attr.data-dim]="band.dim ? '' : null"
                      />
                      @if (band.litD) {
                        <path
                          class="ui-tflc__band-lit"
                          [attr.d]="band.litD"
                          [attr.fill]="'url(#' + band.gradient + ')'"
                          [attr.stroke]="'url(#' + band.gradient + ')'"
                        />
                      }
                      @if (!still() && flows().length > 0) {
                        <path
                          class="ui-tflc__wave"
                          [attr.d]="band.d"
                          [attr.fill]="'url(#' + band.gradient + ')'"
                          [attr.mask]="'url(#' + uid + '-wave)'"
                          [attr.data-dim]="band.waveDim ? '' : null"
                        />
                      }
                    </g>
                  }
                </g>
              </svg>

              @for (view of cardViews(); track view.card.key) {
                <button
                  type="button"
                  class="ui-tflc__card"
                  [attr.data-col]="view.card.col"
                  [attr.data-slim]="view.slim ? '' : null"
                  [attr.data-dim]="view.dim ? '' : null"
                  [attr.data-on]="highlighted() === view.card.key ? '' : null"
                  [attr.data-open]="open() === view.card.key ? '' : null"
                  [attr.data-compact]="view.compact ? '' : null"
                  [attr.data-card-key]="view.card.key"
                  [attr.style]="view.style"
                  [attr.aria-label]="view.label"
                  [attr.title]="view.card.label"
                  [attr.aria-expanded]="open() === view.card.key"
                  (pointerenter)="hover.set(view.card.key)"
                  (pointerleave)="hover.set(null)"
                  (focus)="onCardFocus(view.card, $event)"
                  (blur)="focus.set(null)"
                  (click)="toggleCard(view.card)"
                  (keydown)="walk($event, view.card)"
                >
                  <span class="ui-tflc__card-in">
                    <dz-tflc-icon
                      [card]="view.card"
                      [busy]="streaming() && !still()"
                      [broken]="broken()"
                      (onBroken)="markBroken($event)"
                    />
                    @if (view.compact && view.card.col !== 1) {
                      <span class="ui-tflc__meta">{{ view.primary }}</span>
                    } @else if (view.compact) {
                      <span class="ui-tflc__text">
                        <span class="ui-tflc__name" dir="auto">{{ view.card.label }}</span>
                        <span class="ui-tflc__meta"
                          ><span>{{ view.primary }}</span></span
                        >
                      </span>
                    } @else if (view.slim) {
                      <span class="ui-tflc__name" dir="auto">{{ view.card.label }}</span>
                      <span class="ui-tflc__meta">{{ view.primary }}</span>
                    } @else {
                      <span class="ui-tflc__text">
                        <span class="ui-tflc__name" dir="auto">{{ view.card.label }}</span>
                        <span class="ui-tflc__meta">
                          <span>
                            {{ view.primary }}
                            @if (!(view.card.col === 0 && view.hasApps)) {
                              <i class="ui-tflc__sep" aria-hidden="true"></i>
                              {{ view.secondary }}
                            }
                          </span>
                          @if (view.card.col === 0 && view.card.source) {
                            <dz-tflc-apps [source]="view.card.source!" />
                          }
                        </span>
                        @if (view.card.col !== 1 && !view.slim) {
                          <span class="ui-tflc__extra">
                            <span class="ui-tflc__share" aria-hidden="true">
                              <i [attr.style]="'width: ' + view.share * 100 + '%'"></i>
                            </span>
                            <span class="ui-tflc__per">{{ shareText(view.share) }} of all</span>
                          </span>
                        }
                        @if (view.card.col === 1) {
                          <span class="ui-tflc__extra">
                            <span class="ui-tflc__split" aria-hidden="true">
                              @for (split of view.splits; track split.key) {
                                <i [attr.style]="split.style"></i>
                              }
                            </span>
                            <span class="ui-tflc__per">{{ view.price }} / 1K</span>
                          </span>
                        }
                      </span>
                    }
                  </span>
                </button>
              }

              @if (tag(); as tag) {
                <div
                  class="ui-tflc__tag"
                  [attr.data-side]="tag.side"
                  [attr.style]="tag.style"
                  aria-hidden="true"
                >
                  <span class="ui-tflc__tag-title" dir="auto">{{ tag.title }}</span>
                  <span class="ui-tflc__tag-meta"
                    ><b>{{ tag.tok }}</b> tokens · <b>{{ tag.usd }}</b> · {{ tag.share }}</span
                  >
                </div>
              }

              @if (detail(); as detail) {
                <div
                  *uiPopoverContent="{ inline: true, initialFocus: 'none', finalFocus: 'none' }"
                  class="ui-tflc__detail"
                  [attr.style]="detail.style"
                  [attr.aria-label]="detail.label"
                >
                  <div class="ui-tflc__detail-head">
                    <dz-tflc-icon
                      [card]="detail.card"
                      [busy]="streaming() && !still()"
                      [broken]="broken()"
                      (onBroken)="markBroken($event)"
                    />
                    <span class="ui-tflc__detail-title" dir="auto">{{ detail.card.label }}</span>
                  </div>
                  <dl class="ui-tflc__stats">
                    @for (stat of detail.stats; track stat.label) {
                      <div>
                        <dt>{{ stat.label }}</dt>
                        <dd>{{ stat.value }}</dd>
                      </div>
                    }
                  </dl>
                  @for (list of detail.lists; track list.title) {
                    <div class="ui-tflc__list">
                      <span class="ui-tflc__list-title">{{ list.title }}</span>
                      <ul>
                        @for (row of list.rows; track row.key) {
                          <li [attr.style]="row.style">
                            <dz-tflc-icon
                              [card]="row.card"
                              [busy]="streaming() && !still()"
                              [broken]="broken()"
                              (onBroken)="markBroken($event)"
                            />
                            <span class="ui-tflc__list-name" dir="auto">{{ row.label }}</span>
                            <span class="ui-tflc__bar" aria-hidden="true">
                              <i [attr.style]="'width: ' + row.bar"></i>
                            </span>
                            <span class="ui-tflc__list-num">{{ row.amount }}</span>
                          </li>
                        }
                      </ul>
                      @if (list.more > 0) {
                        <span class="ui-tflc__list-more">and {{ list.more }} more</span>
                      }
                    </div>
                  }
                </div>
              }
            </div>
          }
        </div>
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TokenFlow {
  readonly sources = input<TokenSource[]>([]);
  readonly models = input<TokenModel[]>([]);
  readonly outcomes = input<TokenOutcome[]>([]);
  readonly links = input<TokenLink[]>([]);
  readonly previous = input<{ tokens?: number; cost?: number }>();
  readonly unit = input<TokenUnit>();
  readonly defaultUnit = input<TokenUnit>("tokens");
  readonly onUnitChange = output<TokenUnit>();
  readonly streaming = input(false);
  readonly title = input("Token flow");
  readonly height = input(400);
  readonly className = input("");

  protected readonly uid = `tflc-${++UID_SEQ}`;
  private readonly host = viewChild.required<ElementRef<HTMLElement>>("scroll");

  private readonly chosen = signal<TokenUnit>("tokens");
  private readonly width = signal(0);
  protected readonly still = signal(
    typeof matchMedia === "function"
      ? matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );
  protected readonly hover = signal<string | null>(null);
  protected readonly focus = signal<string | null>(null);
  protected readonly open = signal<string | null>(null);
  private readonly broken = signal<ReadonlySet<string>>(new Set());

  protected readonly PIXEL_CELLS = PIXEL_CELLS;
  protected readonly FRONT_OFFSETS = FRONT_OFFSETS;
  protected readonly Math = Math;
  protected readonly Number = Number;
  protected readonly String = String;
  protected readonly shareText = shareText;
  protected readonly money = money;
  protected readonly tokenText = tokenText;
  protected readonly tokenTotal = tokenTotal;

  protected readonly current = computed<TokenUnit>(() => {
    const unit = this.unit();
    return unit === "cost" || unit === "tokens" ? unit : this.chosen();
  });

  private readonly built = computed(() =>
    buildCards(this.sources(), this.models(), this.outcomes(), this.links()),
  );
  protected readonly cards = computed(() => this.built().cards);
  protected readonly flows = computed(() => this.built().flows);
  protected readonly byKey = computed(() => this.built().byKey);
  private readonly index = computed(() => indexFlows(this.flows()));

  protected readonly columns = computed<[Card[], Card[], Card[]]>(() => {
    const cards = this.cards();
    return [
      cards.filter((card) => card.col === 0),
      cards.filter((card) => card.col === 1),
      cards.filter((card) => card.col === 2),
    ];
  });

  protected readonly targets = computed(() => targetTotals(this.flows()));
  protected readonly reference = computed(() => ({
    tok: Math.max(this.targets().tok, this.streaming() ? countOf(this.previous()?.tokens) : 0),
    usd: Math.max(this.targets().usd, this.streaming() ? countOf(this.previous()?.cost) : 0),
  }));
  protected readonly eps = computed(() => ({
    tok: Math.max(1e-6, stageTotals(this.flows(), (flow) => flow.tokens) * 2e-4),
    usd: Math.max(1e-6, stageTotals(this.flows(), (flow) => flow.cost) * 2e-4),
  }));

  private readonly anim = signal<Anim>({
    at: clockNow(),
    links: new Map(),
    shown: new Map(),
    total: { tok: this.reference().tok, usd: this.reference().usd },
    mix: this.current() === "cost" ? 1 : 0,
  });
  private readonly stamp = signal(clockNow());
  private readonly since = computed(() => Math.max(0, this.stamp() - this.anim().at));

  private readonly flowView = computed(() => {
    const anim = this.anim();
    const still = this.still();
    const eps = this.eps();
    const map = new Map<string, View>();
    for (const flow of this.flows()) {
      const old = anim.links.get(flow.key);
      const known = anim.shown.get(flow.key);
      map.set(flow.key, {
        tok: this.eased(old?.tok ?? 0, flow.tokens, TAU_TOKENS, eps.tok),
        usd: this.eased(old?.usd ?? 0, flow.cost, TAU_COST, eps.usd),
        shownTok: still
          ? flow.tokens
          : Math.min(this.eased(known?.tok ?? 0, flow.tokens, TAU_SHOWN, eps.tok), flow.tokens),
        shownUsd: still
          ? flow.cost
          : Math.min(this.eased(known?.usd ?? 0, flow.cost, TAU_SHOWN, eps.usd), flow.cost),
      });
    }
    return map;
  });

  protected readonly stage = computed(() => {
    const views = this.flowView();
    let tokFrom = 0;
    let tokInto = 0;
    let usdFrom = 0;
    let usdInto = 0;
    let shownTokFrom = 0;
    let shownTokInto = 0;
    let shownUsdFrom = 0;
    let shownUsdInto = 0;
    for (const flow of this.flows()) {
      const view = views.get(flow.key);
      if (!view) continue;
      if (flow.a.col === 0) {
        tokFrom += view.tok;
        usdFrom += view.usd;
        shownTokFrom += view.shownTok;
        shownUsdFrom += view.shownUsd;
      } else {
        tokInto += view.tok;
        usdInto += view.usd;
        shownTokInto += view.shownTok;
        shownUsdInto += view.shownUsd;
      }
    }
    return {
      tok: Math.max(tokFrom, tokInto),
      usd: Math.max(usdFrom, usdInto),
      shownTok: Math.max(shownTokFrom, shownTokInto),
      shownUsd: Math.max(shownUsdFrom, shownUsdInto),
    };
  });

  protected readonly totalTok = computed(() =>
    this.eased(this.anim().total.tok, this.reference().tok, TAU_TOKENS, this.eps().tok),
  );
  protected readonly totalUsd = computed(() =>
    this.eased(this.anim().total.usd, this.reference().usd, TAU_TOKENS, this.eps().usd),
  );
  protected readonly mix = computed(() => {
    const target = this.current() === "cost" ? 1 : 0;
    if (this.still()) return target;
    const anim = this.anim();
    if (Math.abs(target - anim.mix) < 0.004) return target;
    return anim.mix + (target - anim.mix) * (1 - Math.exp(-this.since() / TAU_SHOWN));
  });

  protected readonly shares = computed(() => {
    const views = this.flowView();
    const stage = this.stage();
    const totalTok = this.totalTok();
    const totalUsd = this.totalUsd();
    const mix = this.mix();
    const bandTok = Math.max(stage.tok, totalTok);
    const bandUsd = Math.max(stage.usd, totalUsd);
    const map = new Map<string, number>();
    for (const flow of this.flows()) {
      const view = views.get(flow.key);
      if (!view) {
        map.set(flow.key, 0);
        continue;
      }
      const tokenShare = bandTok > 0 ? view.tok / bandTok : 0;
      const costShare = bandUsd > 0 ? view.usd / bandUsd : 0;
      map.set(flow.key, tokenShare * (1 - mix) + costShare * mix);
    }
    return map;
  });

  protected readonly layout = computed(() =>
    buildLayout(this.columns(), this.index(), this.shares(), this.width(), this.height()),
  );

  protected readonly highlighted = computed(() => this.hover() ?? this.focus() ?? this.open());

  protected readonly highlight = computed(() => {
    const key = this.highlighted();
    const litCard = key ? this.byKey().get(key) : undefined;
    const glow = new Map<string, number>();
    if (litCard) {
      const near = this.around(litCard.key);
      const shares = this.shares();
      if (litCard.col === 1) {
        for (const flow of near.incoming) glow.set(flow.key, 1);
        for (const flow of near.outgoing) glow.set(flow.key, 1);
      } else if (litCard.col === 0) {
        for (const flow of near.outgoing) {
          glow.set(flow.key, 1);
          const into = this.around(flow.b.key).incoming;
          const weight = clampShare(
            shares.get(flow.key) ?? 0,
            into.reduce((sum, entry) => sum + (shares.get(entry.key) ?? 0), 0),
          );
          for (const next of this.around(flow.b.key).outgoing) {
            glow.set(next.key, Math.min(1, (glow.get(next.key) ?? 0) + weight));
          }
        }
      } else if (litCard.col === 2) {
        for (const flow of near.incoming) {
          glow.set(flow.key, 1);
          const out = this.around(flow.a.key).outgoing;
          const weight = clampShare(
            shares.get(flow.key) ?? 0,
            out.reduce((sum, entry) => sum + (shares.get(entry.key) ?? 0), 0),
          );
          for (const next of this.around(flow.a.key).incoming) {
            glow.set(next.key, Math.min(1, (glow.get(next.key) ?? 0) + weight));
          }
        }
      }
    }
    return { litCard, glow };
  });

  protected readonly gradients = computed(() =>
    this.flows().map((flow, flowIndex) => {
      const layout = this.layout();
      const from = layout.boxes.get(flow.a.key);
      const to = layout.boxes.get(flow.b.key);
      const x1 = (from?.x ?? 0) + (from?.w ?? 0) - BAND_X;
      const x2 = (to?.x ?? 0) + BAND_X;
      const mutedStart = flow.a.col === 1 && !textOf(flow.a.model?.color);
      const mutedEnd = flow.b.col === 1 && !textOf(flow.b.model?.color);
      const start = mutedStart ? flow.b.color : flow.a.color;
      const end = mutedEnd ? flow.a.color : flow.b.color;
      return {
        id: `${this.uid}-g-${flowIndex}`,
        x1,
        x2,
        startStyle: `stop-color: ${start}; stop-opacity: ${mutedStart ? 0.6 : 1};`,
        endStyle: `stop-color: ${end}; stop-opacity: ${mutedEnd ? 0.6 : 1};`,
      };
    }),
  );

  protected readonly bands = computed<BandView[]>(() => {
    const layout = this.layout();
    const shares = this.shares();
    const highlight = this.highlight();
    const litCard = highlight.litCard;
    const glow = highlight.glow;
    const flows = this.flows();
    const views: BandView[] = [];
    flows.forEach((flow, flowIndex) => {
      const from = layout.boxes.get(flow.a.key);
      const to = layout.boxes.get(flow.b.key);
      if (!from || !to) return;
      const bandWidth = (shares.get(flow.key) ?? 0) * layout.scale;
      if (bandWidth < 0.05) return;
      const departure = this.around(flow.a.key).outgoing;
      const arrival = this.around(flow.b.key).incoming;
      const sortedOut = departure
        .slice()
        .sort((left, right) => this.centerOf(left.b) - this.centerOf(right.b));
      const sortedIn = arrival
        .slice()
        .sort((left, right) => this.centerOf(left.a) - this.centerOf(right.a));
      const outTotal = sortedOut.reduce((sum, entry) => sum + (shares.get(entry.key) ?? 0), 0);
      const inTotal = sortedIn.reduce((sum, entry) => sum + (shares.get(entry.key) ?? 0), 0);
      let y0 = from.y + Math.max(0, from.h - outTotal * layout.scale) / 2;
      let y1 = to.y + Math.max(0, to.h - inTotal * layout.scale) / 2;
      for (const entry of sortedOut) {
        if (entry.key === flow.key) break;
        y0 += (shares.get(entry.key) ?? 0) * layout.scale;
      }
      for (const entry of sortedIn) {
        if (entry.key === flow.key) break;
        y1 += (shares.get(entry.key) ?? 0) * layout.scale;
      }
      const x0 = from.x + from.w - BAND_X;
      const x1 = to.x + BAND_X;
      const d = bandPath(x0, y0, x1, y1, bandWidth);
      const strength = glow.get(flow.key) ?? 0;
      const dim = litCard ? strength < 1 : false;
      views.push({
        key: flow.key,
        gradient: `${this.uid}-g-${flowIndex}`,
        d,
        litD:
          litCard && strength > 0 && strength < 1
            ? bandPath(x0, y0, x1, y1, bandWidth * strength)
            : null,
        dim,
        waveDim: litCard ? strength === 0 : false,
      });
    });
    return views;
  });

  protected readonly cardViews = computed<CardView[]>(() => {
    const layout = this.layout();
    const shares = this.shares();
    const stage = this.stage();
    const current = this.current();
    const views: CardView[] = [];
    for (const card of this.cards()) {
      const box = layout.boxes.get(card.key);
      if (!box) continue;
      const near = this.around(card.key);
      const splits =
        card.col === 1 ? near.outgoing.filter((flow) => (shares.get(flow.key) ?? 0) > 0) : [];
      const splitTotal = splits.reduce((sum, flow) => sum + (shares.get(flow.key) ?? 0), 0);
      const dim = !this.related(card);
      const shown = this.cardShown(card);
      const primary = current === "cost" ? cardMoney(shown.usd) : tokenText(shown.tok);
      const secondary =
        current === "cost" ? `${tokenText(shown.tok)} tokens` : cardMoney(shown.usd);
      const cardShare =
        current === "cost"
          ? clampShare(shown.usd, stage.shownUsd)
          : clampShare(shown.tok, stage.shownTok);
      const splitViews = splits.map((flow) => ({
        key: flow.key,
        style: cssText({
          "flex-grow": (shares.get(flow.key) ?? 0) / (splitTotal || 1),
          background: flow.b.color,
        }),
      }));
      const price = unitPrice(
        card.price || (shown.tok > 0 ? (shown.usd / shown.tok) * 1_000_000 : 0),
      );
      views.push({
        card,
        style: cssText({
          left: `${box.x}px`,
          top: `${box.y}px`,
          width: `${box.w}px`,
          height: `${box.h}px`,
          "--ui-tflc-c": card.color,
        }),
        dim,
        slim: layout.slim[card.col],
        compact: layout.compact,
        primary,
        secondary,
        share: cardShare,
        splits: splitViews,
        hasApps: appsOf(card.source).length > 0,
        label: this.labelOf(card),
        price,
      });
    }
    return views;
  });

  protected readonly tag = computed(() => {
    const layout = this.layout();
    const litCard = this.highlight().litCard;
    if (this.open() || !litCard || litCard.col !== 1) return null;
    const box = layout.boxes.get(litCard.key);
    if (!box) return null;
    const target = this.cardTargets(litCard);
    const tagRight = layout.xs[1] + layout.midW + 230 < layout.width;
    return {
      side: tagRight ? "right" : "left",
      style: cssText({
        left: `${tagRight ? box.x + box.w + 10 : box.x - 10}px`,
        top: `${Math.max(30, Math.min(layout.height - 30, box.y + box.h / 2))}px`,
      }),
      title: litCard.label,
      tok: tokenText(target.tok),
      usd: money(target.usd),
      share: shareText(clampShare(target.tok, this.targets().tok)),
    };
  });

  protected readonly detail = computed<DetailView | null>(() => {
    const openKey = this.open();
    if (!openKey) return null;
    const card = this.byKey().get(openKey);
    if (!card) return null;
    const layout = this.layout();
    const box = layout.boxes.get(card.key);
    const center = box ? box.y + box.h / 2 : 0;
    const detailWidth = Math.min(256, layout.width - 16);
    const x = layout.compact
      ? Math.round((layout.width - detailWidth) / 2)
      : card.col === 0
        ? layout.sideW + 12
        : card.col === 2
          ? layout.width - layout.sideW - 12 - detailWidth
          : layout.xs[1] + layout.midW + 12 + detailWidth < layout.width
            ? layout.xs[1] + layout.midW + 12
            : layout.xs[1] - 12 - detailWidth;
    const lists = this.detailLists(card);
    const rows = lists.reduce(
      (sum, list) => sum + Math.min(3, list.rows.length) + (list.more > 0 ? 1 : 0),
      0,
    );
    const needed = 104 + (card.col === 1 ? 44 : 0) + lists.length * 26 + rows * 26;
    const top = Math.max(
      4,
      Math.min(layout.height - Math.min(needed, layout.height - 8) - 4, center - 56),
    );
    const openShown = this.cardShown(card);
    const stats = [
      { label: "Tokens", value: tokenText(openShown.tok) },
      { label: "Cost", value: money(openShown.usd) },
      {
        label: "Share",
        value: shareText(
          this.current() === "cost"
            ? clampShare(openShown.usd, this.stage().shownUsd)
            : clampShare(openShown.tok, this.stage().shownTok),
        ),
      },
    ];
    if (card.col === 1) {
      stats.push({
        label: "$ / 1K",
        value: unitPrice(
          card.price ||
            (openShown.tok > 0 ? (openShown.usd / Math.max(1, openShown.tok)) * 1_000_000 : 0),
        ),
      });
    }
    return {
      card,
      label: `${card.label} details`,
      style: cssText({
        left: `${x}px`,
        top: `${top}px`,
        width: `${detailWidth}px`,
        "max-height": `${layout.inner - 8}px`,
      }),
      top,
      min: 4,
      stats,
      lists,
    };
  });

  protected readonly rootClass = computed(() => cn("ui-tflc", this.className()));
  protected readonly empty = computed(() => this.cards().length === 0);
  protected readonly emptyHeight = computed(() => Math.max(120, countOf(this.height()) || 400));
  protected readonly chartStyle = computed(() =>
    cssText({
      width: `${this.layout().width}px`,
      height: `${this.layout().height}px`,
    }),
  );
  protected readonly unitText = computed(() =>
    this.current() === "cost"
      ? "spent"
      : Math.round(this.stage().shownTok) === 1
        ? "token"
        : "tokens",
  );
  protected readonly shownTok = computed(() => this.stage().shownTok);
  protected readonly shownUsd = computed(() => this.stage().shownUsd);

  protected readonly diff = computed(() => {
    const previous = this.previous();
    if (!previous) return null;
    const current = this.current();
    const before = countOf(current === "cost" ? previous.cost : previous.tokens);
    const now = current === "cost" ? this.stage().shownUsd : this.stage().shownTok;
    const change = !this.streaming() && before > 0 ? (now - before) / before : null;
    return { before, change };
  });

  private readonly settled = computed(() => {
    const eps = this.eps();
    const still = this.still();
    const flows = this.flows();
    const views = this.flowView();
    const totalTok = this.totalTok();
    const totalUsd = this.totalUsd();
    const mix = this.mix();
    return (
      !still &&
      flows.every((flow) => {
        const view = views.get(flow.key);
        return (
          !view ||
          (Math.abs(view.tok - flow.tokens) <= eps.tok &&
            Math.abs(view.usd - flow.cost) <= eps.usd &&
            Math.abs(view.shownTok - flow.tokens) <= eps.tok &&
            Math.abs(view.shownUsd - flow.cost) <= eps.usd)
        );
      }) &&
      Math.abs(totalTok - this.reference().tok) <= eps.tok &&
      Math.abs(totalUsd - this.reference().usd) <= eps.usd &&
      mix === (this.current() === "cost" ? 1 : 0)
    );
  });

  constructor() {
    effect(() => {
      this.flows();
      this.current();
      this.still();
      const reference = this.reference();
      const eps = this.eps();
      const now = clockNow();
      untracked(() => {
        this.anim.update((prev) => {
          const links = new Map<string, Observed>();
          const shown = new Map<string, Observed>();
          const still = this.still();
          const targetMix = this.current() === "cost" ? 1 : 0;
          for (const flow of this.flows()) {
            const old = prev.links.get(flow.key);
            const known = prev.shown.get(flow.key);
            links.set(flow.key, {
              tok: still
                ? flow.tokens
                : settle(old?.tok ?? 0, flow.tokens, prev.at, now, TAU_TOKENS, eps.tok),
              usd: still
                ? flow.cost
                : settle(old?.usd ?? 0, flow.cost, prev.at, now, TAU_COST, eps.usd),
            });
            shown.set(flow.key, {
              tok: still
                ? flow.tokens
                : Math.min(
                    settle(known?.tok ?? 0, flow.tokens, prev.at, now, TAU_SHOWN, eps.tok),
                    flow.tokens,
                  ),
              usd: still
                ? flow.cost
                : Math.min(
                    settle(known?.usd ?? 0, flow.cost, prev.at, now, TAU_SHOWN, eps.usd),
                    flow.cost,
                  ),
            });
          }
          return {
            at: now,
            links,
            shown,
            total: still
              ? { tok: reference.tok, usd: reference.usd }
              : {
                  tok: settle(prev.total.tok, reference.tok, prev.at, now, TAU_TOKENS, eps.tok),
                  usd: settle(prev.total.usd, reference.usd, prev.at, now, TAU_TOKENS, eps.usd),
                },
            mix: still ? targetMix : settleMix(prev.mix, targetMix, prev.at, now),
          };
        });
      });
    });

    effect((onCleanup) => {
      if (typeof matchMedia !== "function") return;
      const media = matchMedia("(prefers-reduced-motion: reduce)");
      const sync = () => this.still.set(media.matches);
      sync();
      media.addEventListener?.("change", sync);
      onCleanup(() => media.removeEventListener?.("change", sync));
    });

    effect((onCleanup) => {
      const element = this.host()?.nativeElement;
      if (!element || typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(() => this.measure());
      observer.observe(element);
      onCleanup(() => observer.disconnect());
    });

    // The clock is advanced by a self-scheduling loop, not by an effect gated on `settled`:
    // at creation that computed can be vacuously true (no views yet), and then nothing would
    // ever schedule the frame that makes it false.
    let loopFrame = 0;
    let loopOn = false;
    const tick = () => {
      loopFrame = 0;
      if (!loopOn) return;
      if (this.still() || this.settled()) {
        loopOn = false;
        return;
      }
      this.stamp.set(clockNow());
      loopFrame = requestAnimationFrame(tick);
    };
    const startLoop = () => {
      if (loopOn || typeof requestAnimationFrame !== "function") return;
      loopOn = true;
      loopFrame = requestAnimationFrame(tick);
    };
    afterNextRender(() => startLoop());
    // A settled demo stops the loop; new targets or a unit change restart it.
    effect(() => {
      this.flows();
      this.current();
      this.still();
      startLoop();
    });
    inject(DestroyRef).onDestroy(() => {
      loopOn = false;
      if (loopFrame) cancelAnimationFrame(loopFrame);
      loopFrame = 0;
    });

    afterNextRender(() => this.measure());

    afterRenderEffect(() => {
      const detail = this.detail();
      if (!detail) return;
      const scroll = this.host()?.nativeElement as HTMLElement | undefined;
      untracked(() => {
        const panel = scroll?.querySelector(".ui-tflc__detail") as HTMLElement | null;
        if (!panel) return;
        panel.style.top = `${Math.max(
          detail.min,
          Math.min(detail.top, this.layout().height - 4 - panel.offsetHeight),
        )}px`;
      });
    });
  }

  private measure(): void {
    const element = this.host()?.nativeElement as HTMLElement | undefined;
    if (!element) return;
    const style = typeof getComputedStyle === "function" ? getComputedStyle(element) : null;
    const inset =
      (style ? Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight) : 0) ||
      0;
    this.width.set(Math.max(0, element.clientWidth - inset));
  }

  private eased(origin: number, target: number, tau: number, eps: number): number {
    if (this.still()) return target;
    const moved = origin + (target - origin) * (1 - Math.exp(-this.since() / tau));
    return Math.abs(moved - target) <= eps ? target : moved;
  }

  private around(key: string): { incoming: Flow[]; outgoing: Flow[] } {
    return {
      incoming: this.index().incoming.get(key) ?? [],
      outgoing: this.index().outgoing.get(key) ?? [],
    };
  }

  private centerOf(card: Card): number {
    const box = this.layout().boxes.get(card.key);
    return box ? box.y + box.h / 2 : 0;
  }

  private related(card: Card): boolean {
    const litCard = this.highlight().litCard;
    if (!litCard) return true;
    if (litCard.key === card.key) return true;
    const near = this.around(card.key);
    return [...near.incoming, ...near.outgoing].some(
      (flow) => (this.highlight().glow.get(flow.key) ?? 0) > 0,
    );
  }

  /** Card totals for the buttons and the copy: targets, not the eased clocks. */
  private cardTargets(card: Card): Observed {
    const near = this.around(card.key);
    return {
      tok: Math.max(
        near.incoming.reduce((sum, flow) => sum + flow.tokens, 0),
        near.outgoing.reduce((sum, flow) => sum + flow.tokens, 0),
      ),
      usd: Math.max(
        near.incoming.reduce((sum, flow) => sum + flow.cost, 0),
        near.outgoing.reduce((sum, flow) => sum + flow.cost, 0),
      ),
    };
  }

  private cardShown(card: Card): Observed {
    const near = this.around(card.key);
    let tokIn = 0;
    let tokOut = 0;
    let usdIn = 0;
    let usdOut = 0;
    const views = this.flowView();
    for (const flow of near.incoming) {
      const view = views.get(flow.key);
      tokIn += view?.shownTok ?? 0;
      usdIn += view?.shownUsd ?? 0;
    }
    for (const flow of near.outgoing) {
      const view = views.get(flow.key);
      tokOut += view?.shownTok ?? 0;
      usdOut += view?.shownUsd ?? 0;
    }
    return { tok: Math.max(tokIn, tokOut), usd: Math.max(usdIn, usdOut) };
  }

  private linksTo(card: Card): string {
    const near = this.around(card.key);
    const list = (card.col === 2 ? near.incoming : near.outgoing).filter(
      (flow) => flow.tokens > 0 || flow.cost > 0,
    );
    if (list.length === 0) return "";
    const parts = list.map(
      (flow) => `${(card.col === 2 ? flow.a : flow.b).label} ${tokenText(flow.tokens)}`,
    );
    return ` – ${card.col === 2 ? "from" : "to"} ${parts.join(", ")}`;
  }

  private labelOf(card: Card): string {
    const target = this.cardTargets(card);
    const tokens = `${tokenText(target.tok)} ${Math.round(target.tok) === 1 ? "token" : "tokens"}`;
    const price = card.col === 1 && card.price ? `, ${unitPrice(card.price)} per 1K tokens` : "";
    return `${card.label}, ${tokens}, ${money(target.usd)}, ${shareText(clampShare(target.tok, this.targets().tok))} of all${price}${this.linksTo(card)}`;
  }

  private detailLists(card: Card): DetailList[] {
    const current = this.current();
    const views = this.flowView();
    const near = this.around(card.key);
    const lists: Array<{ title: string; flows: Flow[]; from: boolean }> = [];
    if (card.col !== 0) lists.push({ title: "From", flows: near.incoming, from: true });
    if (card.col !== 2) lists.push({ title: "To", flows: near.outgoing, from: false });
    return lists.map((list) => {
      const rows = list.flows
        .map((flow) => ({
          key: flow.key,
          card: list.from ? flow.a : flow.b,
          tokens: views.get(flow.key)?.shownTok ?? 0,
          cost: views.get(flow.key)?.shownUsd ?? 0,
        }))
        .sort((left, right) =>
          current === "cost" ? right.cost - left.cost : right.tokens - left.tokens,
        );
      const listTotal = rows.reduce(
        (sum, row) => sum + (current === "cost" ? row.cost : row.tokens),
        0,
      );
      return {
        title: list.title,
        rows: rows.slice(0, 3).map((row) => {
          const amount = current === "cost" ? row.cost : row.tokens;
          return {
            key: row.key,
            card: row.card,
            label: row.card.label,
            style: cssText({ "--ui-tflc-c": row.card.color }),
            bar: `${Math.max(2, clampShare(amount, listTotal) * 100)}%`,
            amount: current === "cost" ? money(row.cost) : tokenText(row.tokens),
          };
        }),
        more: Math.max(0, rows.length - 3),
      };
    });
  }

  protected onCardFocus(card: Card, event: FocusEvent): void {
    if ((event.currentTarget as HTMLElement | null)?.matches(":focus-visible")) {
      this.focus.set(card.key);
    }
  }

  protected toggleCard(card: Card): void {
    this.open.set(this.open() === card.key ? null : card.key);
  }

  protected onPopoverChange(next: boolean): void {
    if (next) return;
    this.open.set(null);
    this.focus.set(null);
    this.hover.set(null);
  }

  protected markBroken(avatar: string): void {
    this.broken.set(new Set(this.broken()).add(avatar));
  }

  protected pickUnit(next: string | null): void {
    if (next === "tokens" || next === "cost") this.move(next);
  }

  private move(next: TokenUnit): void {
    if (this.unit() === undefined) this.chosen.set(next);
    this.onUnitChange.emit(next);
  }

  private focusCard(key: string): void {
    const host = this.host()?.nativeElement as HTMLElement | undefined;
    const button = host?.querySelector(`[data-card-key="${key}"]`) as HTMLElement | null;
    button?.focus();
  }

  private walkTo(from: Card, stepColumn: number, stepIndex: number): void {
    let target: Card | undefined;
    if (stepIndex !== 0) {
      const column = this.columns()[from.col] ?? [];
      target = column[Math.max(0, Math.min(column.length - 1, from.index + stepIndex))];
    } else {
      const column = this.columns()[Math.max(0, Math.min(2, from.col + stepColumn))] ?? [];
      const center = this.centerOf(from);
      target = column
        .slice()
        .sort(
          (left, right) =>
            Math.abs(this.centerOf(left) - center) - Math.abs(this.centerOf(right) - center),
        )[0];
    }
    if (target) this.focusCard(target.key);
  }

  protected walk(event: KeyboardEvent, card: Card): void {
    switch (event.key) {
      case "ArrowDown":
        this.walkTo(card, 0, 1);
        break;
      case "ArrowUp":
        this.walkTo(card, 0, -1);
        break;
      case "ArrowRight":
        this.walkTo(card, 1, 0);
        break;
      case "ArrowLeft":
        this.walkTo(card, -1, 0);
        break;
      case "Home":
        if (this.cards()[0]) this.focusCard(this.cards()[0]!.key);
        break;
      case "End": {
        const last = this.cards()[this.cards().length - 1];
        if (last) this.focusCard(last.key);
        break;
      }
      case "Enter":
      case " ":
        this.open.set(this.open() === card.key ? null : card.key);
        break;
      default:
        return;
    }
    event.preventDefault();
  }
}
