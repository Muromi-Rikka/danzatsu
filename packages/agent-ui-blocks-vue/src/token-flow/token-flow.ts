/* oxlint-disable */

import {
  computed,
  defineComponent,
  h,
  onMounted,
  onScopeDispose,
  shallowRef,
  useId,
  watch,
  watchEffect,
  type PropType,
  type VNode,
} from "vue";
import { Radio as UIRadio, RadioGroup as UIRadioGroup } from "@ui-sdk/vue/radio";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/token-flow/token-flow.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Popover, PopoverContent } from "@danzatsu/agent-ui-vue/popover";

export type TokenSourceKind = "system" | "user" | "agent" | "tool" | "file" | "memory";
export type TokenOutcomeTone = "delivered" | "retried" | "wasted";
export type TokenUnit = "tokens" | "cost";

export interface TokenApp {
  name: string;
  path?: string;
  icon?: VNode | string | number | null;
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
  logo?: VNode | string | number | null;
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

/** The lit cells of the agent mark, row by row – the glyph derived from "agent". */
const PIXELS = [false, true, false, true, false, true, true, false, true];
const ALL_PIXELS = [true, true, true, true, true, true, true, true, true];
const PIXEL_DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];
const PIXEL_CELLS = PIXELS.map((on, index) => ({
  key: `px-${String(index)}`,
  on,
  delay: PIXEL_DELAYS[index] ?? 0,
}));
const ALL_CELLS = ALL_PIXELS.map((on, index) => ({
  key: `all-${String(index)}`,
  on,
  delay: PIXEL_DELAYS[index] ?? 0,
}));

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

const tokenText = (value: number): string => {
  const count = Math.max(0, Math.round(value));
  if (count < 1_000) return String(count);
  if (count < 99_950) return `${(count / 1_000).toFixed(1)}K`;
  if (count < 999_500) return `${Math.round(count / 1_000)}K`;
  if (count < 9_999_500) return `${(count / 1_000_000).toFixed(1)}M`;
  return `${(count / 1_000_000_000).toFixed(1)}B`;
};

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

const cardMoney = (value: number): string =>
  value < 99.995 ? `$${Math.max(0, value).toFixed(2)}` : money(value);

const unitPrice = (price: number): string => {
  const perThousand = price / 1_000;
  return perThousand <= 0
    ? "–"
    : perThousand < 0.0001
      ? "<$0.0001"
      : `$${perThousand.toFixed(perThousand < 0.01 ? 4 : 3)}`;
};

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
  const xs = [0, midX, W - sideW] as [number, number, number];
  const ys = [sideW, midW, sideW] as [number, number, number];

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

function glyph(children: VNode[]): VNode {
  return h(
    "svg",
    {
      class: "ui-tflc__glyph",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    children,
  );
}

const systemGlyph = (): VNode =>
  glyph([
    h("path", {
      d: "M15.5 12C15.5 13.933 13.933 15.5 12 15.5C10.067 15.5 8.5 13.933 8.5 12C8.5 10.067 10.067 8.5 12 8.5C13.933 8.5 15.5 10.067 15.5 12Z",
    }),
    h("path", {
      d: "M21.011 14.0965C21.5329 13.9558 21.7939 13.8854 21.8969 13.7508C22 13.6163 22 13.3998 22 12.9669V11.0332C22 10.6003 22 10.3838 21.8969 10.2493C21.7938 10.1147 21.5329 10.0443 21.011 9.90358C19.0606 9.37759 17.8399 7.33851 18.3433 5.40087C18.4817 4.86799 18.5509 4.60156 18.4848 4.44529C18.4187 4.28902 18.2291 4.18134 17.8497 3.96596L16.125 2.98673C15.7528 2.77539 15.5667 2.66972 15.3997 2.69222C15.2326 2.71472 15.0442 2.90273 14.6672 3.27873C13.208 4.73448 10.7936 4.73442 9.33434 3.27864C8.95743 2.90263 8.76898 2.71463 8.60193 2.69212C8.43489 2.66962 8.24877 2.77529 7.87653 2.98663L6.15184 3.96587C5.77253 4.18123 5.58287 4.28891 5.51678 4.44515C5.45068 4.6014 5.51987 4.86787 5.65825 5.4008C6.16137 7.3385 4.93972 9.37763 2.98902 9.9036C2.46712 10.0443 2.20617 10.1147 2.10308 10.2492C2 10.3838 2 10.6003 2 11.0332V12.9669C2 13.3998 2 13.6163 2.10308 13.7508C2.20615 13.8854 2.46711 13.9558 2.98902 14.0965C4.9394 14.6225 6.16008 16.6616 5.65672 18.5992C5.51829 19.1321 5.44907 19.3985 5.51516 19.5548C5.58126 19.7111 5.77092 19.8188 6.15025 20.0341L7.87495 21.0134C8.24721 21.2247 8.43334 21.3304 8.6004 21.3079C8.76746 21.2854 8.95588 21.0973 9.33271 20.7213C10.7927 19.2644 13.2088 19.2643 14.6689 20.7212C15.0457 21.0973 15.2341 21.2853 15.4012 21.3078C15.5682 21.3303 15.7544 21.2246 16.1266 21.0133L17.8513 20.034C18.2307 19.8187 18.4204 19.711 18.4864 19.5547C18.5525 19.3984 18.4833 19.132 18.3448 18.5991C17.8412 16.6616 19.0609 14.6226 21.011 14.0965Z",
    }),
  ]);

const toolGlyph = (): VNode =>
  glyph([
    h("path", {
      d: "M20.3584 13.3567C19.1689 14.546 16.9308 14.4998 13.4992 14.4998C11.2914 14.4998 9.50138 12.7071 9.50024 10.4993C9.50024 7.07001 9.454 4.83065 10.6435 3.64138C11.8329 2.45212 12.3583 2.50027 17.6274 2.50027C18.1366 2.49809 18.3929 3.11389 18.0329 3.47394L15.3199 6.18714C14.6313 6.87582 14.6294 7.99233 15.3181 8.68092C16.0068 9.36952 17.1234 9.36959 17.8122 8.68109L20.5259 5.96855C20.886 5.60859 21.5019 5.86483 21.4997 6.37395C21.4997 11.6422 21.5479 12.1675 20.3584 13.3567Z",
    }),
    h("path", {
      d: "M13.5 14.5L7.32842 20.6716C6.22386 21.7761 4.433 21.7761 3.32843 20.6716C2.22386 19.567 2.22386 17.7761 3.32843 16.6716L9.5 10.5",
    }),
    h("path", { d: "M5.50896 18.5H5.5" }),
  ]);

const memoryGlyph = (): VNode =>
  glyph([
    h("path", {
      d: "M16.998 7.12652C17.3182 7.04393 17.654 7 18 7C20.2091 7 22 8.79086 22 11C22 13.2091 20.2091 15 18 15C17.6451 15 17.3009 14.9538 16.9733 14.867M16.998 7.12652C16.9993 7.08451 17 7.04233 17 7C17 4.79086 15.2091 3 13 3C11.0824 3 9.47994 4.34939 9.09041 6.15043M16.998 7.12652C16.9769 7.80763 16.7854 8.44584 16.4649 9M16.9733 14.867C16.9909 14.7472 17 14.6247 17 14.5C17 13.2905 16.1411 12.2816 15 12.05M16.9733 14.867C16.7957 16.0737 15.756 17 14.5 17H14C11.7909 17 10 18.7909 10 21M9.09041 6.15043C8.74377 6.05243 8.37801 6 8 6C5.79086 6 4 7.79086 4 10C4 10.3886 4.05542 10.7643 4.15878 11.1195M9.09041 6.15043C10.1015 6.43625 10.9498 7.10965 11.4649 8M4.15878 11.1195C2.9114 11.4832 2 12.6352 2 14C2 15.6569 3.34315 17 5 17C6.30622 17 7.41746 16.1652 7.82929 15M4.15878 11.1195C4.24921 11.4303 4.37632 11.7255 4.53513 12",
    }),
    h("path", {
      d: "M11.8361 11.7435C11.3257 12.2353 10.453 12.3202 9.70713 11.9008C8.9612 11.4814 8.58031 10.6917 8.73535 10",
    }),
  ]);

const deliveredGlyph = (): VNode =>
  glyph([
    h("path", {
      d: "M22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12Z",
    }),
    h("path", { d: "M8 12.5L10.5 15L16 9" }),
  ]);

const retriedGlyph = (): VNode =>
  glyph([
    h("path", {
      d: "M16.3884 3L17.3913 3.97574C17.8393 4.41165 18.0633 4.62961 17.9844 4.81481C17.9056 5 17.5888 5 16.9552 5H9.19422C5.22096 5 2 8.13401 2 12C2 13.4872 2.47668 14.8662 3.2895 16",
    }),
    h("path", {
      d: "M7.61156 21L6.60875 20.0243C6.16074 19.5883 5.93673 19.3704 6.01557 19.1852C6.09441 19 6.4112 19 7.04478 19H14.8058C18.779 19 22 15.866 22 12C22 10.5128 21.5233 9.13383 20.7105 8",
    }),
  ]);

const wastedGlyph = (): VNode =>
  glyph([
    h("path", {
      d: "M22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12Z",
    }),
    h("path", { d: "M14.9994 15L9 9M9.00064 15L15 9" }),
  ]);

const pageColor: Record<string, string> = {
  pdf: "var(--ui-tflc-x-red)",
  docx: "var(--ui-tflc-x-blue)",
  doc: "var(--ui-tflc-x-blue)",
  md: "var(--ui-tflc-x-teal)",
  txt: "var(--ui-tflc-x-gray)",
  csv: "var(--ui-tflc-x-green)",
  xls: "var(--ui-tflc-x-green)",
  xlsx: "var(--ui-tflc-x-green)",
  png: "var(--ui-tflc-x-purple)",
  jpg: "var(--ui-tflc-x-purple)",
  json: "var(--ui-tflc-x-amber)",
  yaml: "var(--ui-tflc-x-amber)",
  yml: "var(--ui-tflc-x-amber)",
  html: "var(--ui-tflc-x-amber)",
};

function FileGlyph(ext?: string): VNode {
  const label = (ext ?? "PDF").toUpperCase().slice(0, 4);
  const fill = pageColor[label.toLowerCase()] ?? "var(--ui-tflc-x-gray)";
  return h("svg", { class: "ui-tflc__doc", viewBox: "0 0 16 20", "aria-hidden": "true" }, [
    h("path", {
      class: "ui-tflc__doc-page",
      d: "M3 1.25h6.6l4.15 4.15V17.5a1.25 1.25 0 0 1-1.25 1.25H3A1.25 1.25 0 0 1 1.75 17.5v-15A1.25 1.25 0 0 1 3 1.25Z",
    }),
    h("path", { class: "ui-tflc__doc-fold", d: "M9.6 1.25v3.2a.95.95 0 0 0 .95.95h3.2" }),
    h(
      "text",
      {
        class: "ui-tflc__doc-ext",
        x: "7.75",
        y: "15.6",
        "text-anchor": "middle",
        "font-size": "4.4",
        style: { fill },
      },
      label,
    ),
  ]);
}

const TONE_GLYPH: Record<TokenOutcomeTone, () => VNode> = {
  delivered: deliveredGlyph,
  retried: retriedGlyph,
  wasted: wastedGlyph,
};

const KIND_GLYPH: Record<TokenSourceKind, (() => VNode) | null> = {
  system: systemGlyph,
  user: null,
  agent: null,
  tool: toolGlyph,
  file: null,
  memory: memoryGlyph,
};

function PixelMark(cells: typeof PIXEL_CELLS, busy: boolean, color?: string): VNode {
  return h(
    "span",
    {
      class: "ui-tflc__mark",
      "data-busy": busy ? "" : undefined,
      "aria-hidden": "true",
      style: color ? { "--ui-tflc-mark": color } : undefined,
    },
    cells.map((cell) =>
      h("i", {
        key: cell.key,
        "data-on": cell.on ? "" : undefined,
        style: { animationDelay: `${cell.delay}ms` },
      }),
    ),
  );
}

function appsOf(source: TokenSource | undefined): TokenApp[] {
  if (!source || !Array.isArray(source.apps)) return [];
  return source.apps.filter((app) => app && typeof app.name === "string" && app.name.trim());
}

function Apps(source: TokenSource): VNode | null {
  const apps = appsOf(source);
  if (apps.length === 0) return null;
  const shown = apps.slice(0, 3);
  const more = Math.max(0, Math.round(countOf(source.total) || apps.length) - shown.length);
  return h("span", { class: "ui-tflc__apps", "aria-hidden": "true" }, [
    ...shown.map((app, index) =>
      h(
        "span",
        {
          class: "ui-tflc__app",
          key: `${app.name}${String(index)}`,
          style: app.tile ? { background: app.tile } : undefined,
        },
        [
          app.icon
            ? h("span", { class: "ui-tflc__app-icon", "aria-hidden": "true" }, [app.icon])
            : app.path
              ? h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
                  h("path", { d: app.path, fill: app.color ?? "currentColor" }),
                ])
              : h(
                  "span",
                  { class: "ui-tflc__app-letter", "aria-hidden": "true" },
                  (app.name.trim()[0] ?? "?").toUpperCase(),
                ),
        ],
      ),
    ),
    more > 0
      ? h("span", { class: "ui-tflc__app-more" }, `+${more > 99 ? "99" : String(more)}`)
      : null,
  ]);
}

function CardIcon(
  card: Card,
  busy: boolean,
  broken: Set<string>,
  onBroken: (avatar: string) => void,
): VNode {
  if (card.col === 1) {
    return h("span", { class: "ui-tflc__logo", "aria-hidden": "true" }, [
      card.model?.logo ??
        h("span", { class: "ui-tflc__letter" }, (card.label.trim()[0] ?? "?").toUpperCase()),
    ]);
  }
  if (card.col === 2) {
    return h(
      "span",
      { class: "ui-tflc__icon", style: { color: card.color }, "aria-hidden": "true" },
      [TONE_GLYPH[card.tone]()],
    );
  }
  const source = card.source;
  const avatar = textOf(source?.avatar);
  return h(
    "span",
    { class: "ui-tflc__icon", style: { color: card.color }, "aria-hidden": "true" },
    [
      card.kind === "user"
        ? avatar && !broken.has(avatar)
          ? h("img", {
              class: "ui-tflc__avatar",
              src: avatar,
              alt: "",
              onError: () => onBroken(avatar),
            })
          : PixelMark(ALL_CELLS, false, "var(--ui-tflc-ink)")
        : card.kind === "agent"
          ? PixelMark(PIXEL_CELLS, busy, card.color)
          : card.kind === "file"
            ? FileGlyph(textOf(source?.file) || (/\.([a-z0-9]{1,4})$/i.exec(card.label)?.[1] ?? ""))
            : KIND_GLYPH[card.kind]?.(),
    ],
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

export const TokenFlow = defineComponent({
  name: "TokenFlow",
  inheritAttrs: false,
  props: {
    sources: { type: Array as PropType<TokenSource[]>, required: true },
    models: { type: Array as PropType<TokenModel[]>, required: true },
    outcomes: { type: Array as PropType<TokenOutcome[]>, required: true },
    links: { type: Array as PropType<TokenLink[]>, required: true },
    previous: {
      type: Object as PropType<{ tokens?: number; cost?: number }>,
      default: undefined,
    },
    unit: { type: String as PropType<TokenUnit>, default: undefined },
    defaultUnit: { type: String as PropType<TokenUnit>, default: "tokens" },
    onUnitChange: { type: Function as PropType<(unit: TokenUnit) => void>, default: undefined },
    streaming: { type: Boolean, default: false },
    title: { type: String, default: "Token flow" },
    height: { type: Number, default: 400 },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const { class: attrClass, ...rest } = attrs;
    const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
    const rootRef = shallowRef<HTMLElement | null>(null);
    const scrollRef = shallowRef<HTMLDivElement | null>(null);
    const detailRef = shallowRef<HTMLElement | null>(null);
    const cardRefs = new Map<string, HTMLButtonElement>();
    const chosen = shallowRef<TokenUnit>(props.defaultUnit === "cost" ? "cost" : "tokens");
    const current = computed<TokenUnit>(() =>
      props.unit === "cost" || props.unit === "tokens" ? props.unit : chosen.value,
    );
    const width = shallowRef(0);
    const still = shallowRef(
      typeof matchMedia === "function"
        ? matchMedia("(prefers-reduced-motion: reduce)").matches
        : false,
    );
    const hover = shallowRef<string | null>(null);
    const focus = shallowRef<string | null>(null);
    const open = shallowRef<string | null>(null);
    const broken = shallowRef<Set<string>>(new Set());

    const built = computed(() =>
      buildCards(props.sources, props.models, props.outcomes, props.links),
    );
    const cards = computed(() => built.value.cards);
    const flows = computed(() => built.value.flows);
    const byKey = computed(() => built.value.byKey);
    const index = computed(() => indexFlows(flows.value));
    const around = (key: string) => ({
      incoming: index.value.incoming.get(key) ?? [],
      outgoing: index.value.outgoing.get(key) ?? [],
    });
    const columns = computed<[Card[], Card[], Card[]]>(() => [
      cards.value.filter((card) => card.col === 0),
      cards.value.filter((card) => card.col === 1),
      cards.value.filter((card) => card.col === 2),
    ]);
    const targets = computed(() => targetTotals(flows.value));
    const reference = computed(() => ({
      tok: Math.max(targets.value.tok, props.streaming ? countOf(props.previous?.tokens) : 0),
      usd: Math.max(targets.value.usd, props.streaming ? countOf(props.previous?.cost) : 0),
    }));

    const anim = shallowRef<Anim>({
      at: clockNow(),
      links: new Map(),
      shown: new Map(),
      total: { tok: reference.value.tok, usd: reference.value.usd },
      mix: current.value === "cost" ? 1 : 0,
    });
    const stamp = shallowRef(clockNow());

    onMounted(() => {
      if (typeof matchMedia !== "function") return;
      const media = matchMedia("(prefers-reduced-motion: reduce)");
      const sync = () => {
        still.value = media.matches;
      };
      sync();
      media.addEventListener?.("change", sync);
      onScopeDispose(() => media.removeEventListener?.("change", sync));
    });

    onMounted(() => {
      const element = scrollRef.value;
      if (!element) return;
      const read = () => {
        const style = typeof getComputedStyle === "function" ? getComputedStyle(element) : null;
        const inset =
          (style
            ? Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight)
            : 0) || 0;
        width.value = Math.max(0, element.clientWidth - inset);
      };
      read();
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(read);
      observer.observe(element);
      onScopeDispose(() => observer.disconnect());
    });

    const epsTok = computed(() =>
      Math.max(1e-6, stageTotals(flows.value, (flow) => flow.tokens) * 2e-4),
    );
    const epsUsd = computed(() =>
      Math.max(1e-6, stageTotals(flows.value, (flow) => flow.cost) * 2e-4),
    );

    watch(
      [
        () => props.sources,
        () => props.models,
        () => props.outcomes,
        () => props.links,
        current,
        still,
        () => reference.value.tok,
        () => reference.value.usd,
        () => epsTok.value,
        () => epsUsd.value,
      ],
      () => {
        const now = clockNow();
        const prev = anim.value;
        const cachedLinks = new Map<string, Observed>();
        const shown = new Map<string, Observed>();
        const isStill = still.value;
        const cur = current.value;
        for (const flow of flows.value) {
          const old = prev.links.get(flow.key);
          const known = prev.shown.get(flow.key);
          const tok = isStill
            ? flow.tokens
            : settle(old?.tok ?? 0, flow.tokens, prev.at, now, TAU_TOKENS, epsTok.value);
          const usd = isStill
            ? flow.cost
            : settle(old?.usd ?? 0, flow.cost, prev.at, now, TAU_COST, epsUsd.value);
          const shownTok = isStill
            ? flow.tokens
            : Math.min(
                settle(known?.tok ?? 0, flow.tokens, prev.at, now, TAU_SHOWN, epsTok.value),
                flow.tokens,
              );
          const shownUsd = isStill
            ? flow.cost
            : Math.min(
                settle(known?.usd ?? 0, flow.cost, prev.at, now, TAU_SHOWN, epsUsd.value),
                flow.cost,
              );
          cachedLinks.set(flow.key, { tok, usd });
          shown.set(flow.key, { tok: shownTok, usd: shownUsd });
        }
        const targetMix = cur === "cost" ? 1 : 0;
        anim.value = {
          at: now,
          links: cachedLinks,
          shown,
          total: isStill
            ? { tok: reference.value.tok, usd: reference.value.usd }
            : {
                tok: settle(
                  prev.total.tok,
                  reference.value.tok,
                  prev.at,
                  now,
                  TAU_TOKENS,
                  epsTok.value,
                ),
                usd: settle(
                  prev.total.usd,
                  reference.value.usd,
                  prev.at,
                  now,
                  TAU_TOKENS,
                  epsUsd.value,
                ),
              },
          mix: isStill ? targetMix : settleMix(prev.mix, targetMix, prev.at, now),
        };
        if (!isStill) restartLoop();
      },
      { flush: "post" },
    );

    const flowView = computed(() => {
      const since = Math.max(0, stamp.value - anim.value.at);
      const easedAt = (origin: number, target: number, tau: number, eps: number): number => {
        if (still.value) return target;
        const moved = origin + (target - origin) * (1 - Math.exp(-since / tau));
        return Math.abs(moved - target) <= eps ? target : moved;
      };
      const shownAt = (origin: number, target: number, eps: number): number =>
        still.value ? target : Math.min(easedAt(origin, target, TAU_SHOWN, eps), target);
      const view = new Map<string, View>();
      for (const flow of flows.value) {
        view.set(flow.key, {
          tok: easedAt(
            anim.value.links.get(flow.key)?.tok ?? 0,
            flow.tokens,
            TAU_TOKENS,
            epsTok.value,
          ),
          usd: easedAt(anim.value.links.get(flow.key)?.usd ?? 0, flow.cost, TAU_COST, epsUsd.value),
          shownTok: shownAt(anim.value.shown.get(flow.key)?.tok ?? 0, flow.tokens, epsTok.value),
          shownUsd: shownAt(anim.value.shown.get(flow.key)?.usd ?? 0, flow.cost, epsUsd.value),
        });
      }
      return view;
    });

    const since = computed(() => Math.max(0, stamp.value - anim.value.at));
    const mix = computed(() => {
      if (still.value) return current.value === "cost" ? 1 : 0;
      const target = current.value === "cost" ? 1 : 0;
      return Math.abs(target - anim.value.mix) < 0.004
        ? target
        : anim.value.mix + (target - anim.value.mix) * (1 - Math.exp(-since.value / TAU_SHOWN));
    });

    const totalTok = computed(() => {
      if (still.value) return reference.value.tok;
      const origin = anim.value.total.tok;
      const moved =
        origin + (reference.value.tok - origin) * (1 - Math.exp(-since.value / TAU_TOKENS));
      return Math.abs(moved - reference.value.tok) <= epsTok.value ? reference.value.tok : moved;
    });
    const totalUsd = computed(() => {
      if (still.value) return reference.value.usd;
      const origin = anim.value.total.usd;
      const moved =
        origin + (reference.value.usd - origin) * (1 - Math.exp(-since.value / TAU_TOKENS));
      return Math.abs(moved - reference.value.usd) <= epsUsd.value ? reference.value.usd : moved;
    });

    const stage = (pick: (key: string, view: View) => number): number => {
      let from = 0;
      let into = 0;
      for (const flow of flows.value) {
        const view = flowView.value.get(flow.key);
        if (!view) continue;
        if (flow.a.col === 0) from += pick(flow.key, view);
        else into += pick(flow.key, view);
      }
      return Math.max(from, into);
    };
    const observedTok = computed(() => stage((_, view) => view.tok));
    const observedUsd = computed(() => stage((_, view) => view.usd));
    const shownTokTotal = computed(() => stage((_, view) => view.shownTok));
    const shownUsdTotal = computed(() => stage((_, view) => view.shownUsd));

    const shares = computed(() => {
      const map = new Map<string, number>();
      for (const flow of flows.value) {
        const view = flowView.value.get(flow.key);
        if (!view) {
          map.set(flow.key, 0);
          continue;
        }
        const bandTok = Math.max(observedTok.value, totalTok.value);
        const bandUsd = Math.max(observedUsd.value, totalUsd.value);
        const tokenShare = bandTok > 0 ? view.tok / bandTok : 0;
        const costShare = bandUsd > 0 ? view.usd / bandUsd : 0;
        map.set(flow.key, tokenShare * (1 - mix.value) + costShare * mix.value);
      }
      return map;
    });

    const layout = computed(() =>
      buildLayout(columns.value, index.value, shares.value, width.value, props.height),
    );

    const settled = computed(() => {
      if (still.value) return true;
      return (
        flows.value.every((flow) => {
          const view = flowView.value.get(flow.key);
          return (
            !view ||
            (Math.abs(view.tok - flow.tokens) <= epsTok.value &&
              Math.abs(view.usd - flow.cost) <= epsUsd.value &&
              Math.abs(view.shownTok - flow.tokens) <= epsTok.value &&
              Math.abs(view.shownUsd - flow.cost) <= epsUsd.value)
          );
        }) &&
        Math.abs(totalTok.value - reference.value.tok) <= epsTok.value &&
        Math.abs(totalUsd.value - reference.value.usd) <= epsUsd.value &&
        mix.value === (current.value === "cost" ? 1 : 0)
      );
    });

    let loopFrame = 0;
    function tick(): void {
      if (still.value || settled.value) {
        loopFrame = 0;
        return;
      }
      stamp.value = clockNow();
      loopFrame = requestAnimationFrame(tick);
    }
    function restartLoop(): void {
      if (loopFrame || typeof requestAnimationFrame !== "function") return;
      loopFrame = requestAnimationFrame(tick);
    }
    onMounted(restartLoop);
    onScopeDispose(() => {
      if (loopFrame) cancelAnimationFrame(loopFrame);
      loopFrame = 0;
    });

    function move(next: TokenUnit): void {
      if (props.unit === undefined) chosen.value = next;
      props.onUnitChange?.(next);
    }

    const centerOf = (card: Card): number => {
      const box = layout.value.boxes.get(card.key);
      return box ? box.y + box.h / 2 : 0;
    };

    function focusCard(key: string): void {
      cardRefs.get(key)?.focus();
    }

    function walkTo(from: Card, stepColumn: number, stepIndex: number): void {
      let target: Card | undefined;
      if (stepIndex !== 0) {
        target = (columns.value[from.col] ?? [])[
          Math.max(0, Math.min((columns.value[from.col] ?? []).length - 1, from.index + stepIndex))
        ];
      } else {
        const column = columns.value[Math.max(0, Math.min(2, from.col + stepColumn))] ?? [];
        const center = centerOf(from);
        target = column
          .slice()
          .sort(
            (left, right) => Math.abs(centerOf(left) - center) - Math.abs(centerOf(right) - center),
          )[0];
      }
      if (target) focusCard(target.key);
    }

    function walk(event: KeyboardEvent, card: Card): void {
      switch (event.key) {
        case "ArrowDown":
          walkTo(card, 0, 1);
          break;
        case "ArrowUp":
          walkTo(card, 0, -1);
          break;
        case "ArrowRight":
          walkTo(card, 1, 0);
          break;
        case "ArrowLeft":
          walkTo(card, -1, 0);
          break;
        case "Home":
          if (cards.value[0]) focusCard(cards.value[0].key);
          break;
        case "End": {
          const last = cards.value[cards.value.length - 1];
          if (last) focusCard(last.key);
          break;
        }
        case "Enter":
        case " ":
          open.value = open.value === card.key ? null : card.key;
          break;
        default:
          return;
      }
      event.preventDefault();
    }

    function cardTargets(card: Card): Observed {
      const near = around(card.key);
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

    function cardShown(card: Card): Observed {
      const near = around(card.key);
      let tokIn = 0;
      let tokOut = 0;
      let usdIn = 0;
      let usdOut = 0;
      for (const flow of near.incoming) {
        const view = flowView.value.get(flow.key);
        tokIn += view?.shownTok ?? 0;
        usdIn += view?.shownUsd ?? 0;
      }
      for (const flow of near.outgoing) {
        const view = flowView.value.get(flow.key);
        tokOut += view?.shownTok ?? 0;
        usdOut += view?.shownUsd ?? 0;
      }
      return { tok: Math.max(tokIn, tokOut), usd: Math.max(usdIn, usdOut) };
    }

    function linksTo(card: Card): string {
      const near = around(card.key);
      const list = (card.col === 2 ? near.incoming : near.outgoing).filter(
        (flow) => flow.tokens > 0 || flow.cost > 0,
      );
      if (list.length === 0) return "";
      const parts = list.map(
        (flow) => `${(card.col === 2 ? flow.a : flow.b).label} ${tokenText(flow.tokens)}`,
      );
      return ` – ${card.col === 2 ? "from" : "to"} ${parts.join(", ")}`;
    }

    function labelOf(card: Card): string {
      const target = cardTargets(card);
      const tok = `${tokenText(target.tok)} ${Math.round(target.tok) === 1 ? "token" : "tokens"}`;
      const price = card.col === 1 && card.price ? `, ${unitPrice(card.price)} per 1K tokens` : "";
      return `${card.label}, ${tok}, ${money(target.usd)}, ${shareText(clampShare(target.tok, targets.value.tok))} of all${price}${linksTo(card)}`;
    }

    function detailLists(card: Card): Array<{
      title: string;
      rows: Array<{ key: string; card: Card; tokens: number; cost: number }>;
    }> {
      const lists: Array<{
        title: string;
        rows: Array<{ key: string; card: Card; tokens: number; cost: number }>;
      }> = [];
      const near = around(card.key);
      if (card.col !== 0) {
        lists.push({
          title: "From",
          rows: near.incoming.map((flow) => ({
            key: flow.key,
            card: flow.a,
            tokens: flowView.value.get(flow.key)?.shownTok ?? 0,
            cost: flowView.value.get(flow.key)?.shownUsd ?? 0,
          })),
        });
      }
      if (card.col !== 2) {
        lists.push({
          title: "To",
          rows: near.outgoing.map((flow) => ({
            key: flow.key,
            card: flow.b,
            tokens: flowView.value.get(flow.key)?.shownTok ?? 0,
            cost: flowView.value.get(flow.key)?.shownUsd ?? 0,
          })),
        });
      }
      for (const list of lists) {
        list.rows.sort((left, right) =>
          current.value === "cost" ? right.cost - left.cost : right.tokens - left.tokens,
        );
      }
      return lists;
    }

    const detail = computed(() => {
      const openKey = open.value;
      if (!openKey) return null;
      const card = byKey.value.get(openKey);
      if (!card) return null;
      const layoutNow = layout.value;
      const detailWidth = Math.min(256, layoutNow.width - 16);
      const box = layoutNow.boxes.get(card.key);
      const center = box ? box.y + box.h / 2 : 0;
      const x = layoutNow.compact
        ? Math.round((layoutNow.width - detailWidth) / 2)
        : card.col === 0
          ? layoutNow.sideW + 12
          : card.col === 2
            ? layoutNow.width - layoutNow.sideW - 12 - detailWidth
            : layoutNow.xs[1] + layoutNow.midW + 12 + detailWidth < layoutNow.width
              ? layoutNow.xs[1] + layoutNow.midW + 12
              : layoutNow.xs[1] - 12 - detailWidth;
      const lists = detailLists(card);
      const rowCount = lists.reduce(
        (sum, list) => sum + Math.min(3, list.rows.length) + (list.rows.length > 3 ? 1 : 0),
        0,
      );
      const needed = 104 + (card.col === 1 ? 44 : 0) + lists.length * 26 + rowCount * 26;
      const top = Math.max(
        4,
        Math.min(layoutNow.height - Math.min(needed, layoutNow.height - 8) - 4, center - 56),
      );
      return { x, top, min: 4, width: detailWidth };
    });

    watch(
      [open, detail, () => layout.value.height],
      () => {
        const element = detailRef.value;
        const position = detail.value;
        if (!open.value || !element || !position) return;
        element.style.top = `${Math.max(
          position.min,
          Math.min(position.top, layout.value.height - 4 - element.offsetHeight),
        )}px`;
      },
      { flush: "post" },
    );

    return () => {
      const layoutNow = layout.value;
      const flowsNow = flows.value;
      const cardsNow = cards.value;
      const columnsNow = columns.value;
      const sharesNow = shares.value;
      const view = flowView.value;
      const hovered = hover.value ?? focus.value ?? open.value;
      const glow = new Map<string, number>();
      const litCard = hovered ? byKey.value.get(hovered) : undefined;
      if (litCard) {
        const near = around(litCard.key);
        if (litCard.col === 1) {
          for (const flow of near.incoming) glow.set(flow.key, 1);
          for (const flow of near.outgoing) glow.set(flow.key, 1);
        } else if (litCard.col === 0) {
          for (const flow of near.outgoing) {
            glow.set(flow.key, 1);
            const into = around(flow.b.key).incoming;
            const weight = clampShare(
              sharesNow.get(flow.key) ?? 0,
              into.reduce((sum, entry) => sum + (sharesNow.get(entry.key) ?? 0), 0),
            );
            for (const next of around(flow.b.key).outgoing) {
              glow.set(next.key, Math.min(1, (glow.get(next.key) ?? 0) + weight));
            }
          }
        } else if (litCard.col === 2) {
          for (const flow of near.incoming) {
            glow.set(flow.key, 1);
            const out = around(flow.a.key).outgoing;
            const weight = clampShare(
              sharesNow.get(flow.key) ?? 0,
              out.reduce((sum, entry) => sum + (sharesNow.get(entry.key) ?? 0), 0),
            );
            for (const next of around(flow.a.key).incoming) {
              glow.set(next.key, Math.min(1, (glow.get(next.key) ?? 0) + weight));
            }
          }
        }
      }

      const related = (card: Card): boolean => {
        if (!litCard) return true;
        if (litCard.key === card.key) return true;
        const near = around(card.key);
        return [...near.incoming, ...near.outgoing].some((flow) => (glow.get(flow.key) ?? 0) > 0);
      };

      const diff = (() => {
        if (!props.previous) return null;
        const before = countOf(
          current.value === "cost" ? props.previous.cost : props.previous.tokens,
        );
        const now = current.value === "cost" ? shownUsdTotal.value : shownTokTotal.value;
        const change = !props.streaming && before > 0 ? (now - before) / before : null;
        return { before, change };
      })();

      const openCard = open.value ? byKey.value.get(open.value) : undefined;
      const tagCard = !open.value && litCard?.col === 1 ? litCard : undefined;
      const tagBox = tagCard ? layoutNow.boxes.get(tagCard.key) : undefined;
      const tagRight = layoutNow.xs[1] + layoutNow.midW + 230 < layoutNow.width;
      const tagTarget = tagCard ? cardTargets(tagCard) : undefined;
      const openShown = openCard ? cardShown(openCard) : undefined;
      const detailNow = detail.value ?? {
        x: 0,
        top: 0,
        min: 4,
        width: Math.min(256, layoutNow.width - 16),
      };

      const empty = cardsNow.length === 0;
      const unitText =
        current.value === "cost"
          ? "spent"
          : Math.round(shownTokTotal.value) === 1
            ? "token"
            : "tokens";

      const radioNodes = (["tokens", "cost"] as const).map((option) =>
        h(
          UIRadio,
          { value: option, key: option },
          {
            default: () => (option === "tokens" ? "Tokens" : "$"),
            render: ({ props: radioProps }: { props: Record<string, unknown> }) =>
              h(
                Button,
                {
                  ...radioProps,
                  unstyled: true,
                  type: "button",
                  class: "ui-tflc__opt",
                  "data-unit": option,
                  "aria-label": option === "tokens" ? "Tokens" : "Cost in dollars",
                },
                { default: () => (option === "tokens" ? "Tokens" : "$") },
              ),
          },
        ),
      );

      const chart = empty
        ? h(
            "div",
            {
              class: "ui-tflc__empty",
              style: { height: `${Math.max(120, countOf(props.height) || 400)}px` },
            },
            "No tokens yet",
          )
        : h(
            "div",
            {
              class: "ui-tflc__chart",
              role: "group",
              "aria-label": `${props.title || "Token flow"}: sources, models and outcomes`,
              style: { width: `${layoutNow.width}px`, height: `${layoutNow.height}px` },
              onPointerleave: () => {
                hover.value = null;
              },
            },
            [
              h(
                "svg",
                {
                  class: "ui-tflc__svg",
                  width: layoutNow.width,
                  height: layoutNow.height,
                  viewBox: `0 0 ${layoutNow.width} ${layoutNow.height}`,
                  "aria-hidden": "true",
                  "data-active": litCard ? "" : undefined,
                },
                [
                  h("defs", {}, [
                    ...flowsNow.map((flow, flowIndex) => {
                      const gradient = `${uid}-g-${flowIndex}`;
                      const from = layoutNow.boxes.get(flow.a.key);
                      const to = layoutNow.boxes.get(flow.b.key);
                      const x1 = (from?.x ?? 0) + (from?.w ?? 0) - BAND_X;
                      const x2 = (to?.x ?? 0) + BAND_X;
                      const mutedStart = flow.a.col === 1 && !textOf(flow.a.model?.color);
                      const mutedEnd = flow.b.col === 1 && !textOf(flow.b.model?.color);
                      const start = mutedStart ? flow.b.color : flow.a.color;
                      const end = mutedEnd ? flow.a.color : flow.b.color;
                      return h(
                        "linearGradient",
                        {
                          key: gradient,
                          id: gradient,
                          gradientUnits: "userSpaceOnUse",
                          x1,
                          y1: "0",
                          x2,
                          y2: "0",
                        },
                        [
                          h("stop", {
                            offset: "0",
                            style: { stopColor: start, stopOpacity: mutedStart ? 0.6 : 1 },
                          }),
                          h("stop", {
                            offset: "1",
                            style: { stopColor: end, stopOpacity: mutedEnd ? 0.6 : 1 },
                          }),
                        ],
                      );
                    }),
                    !still.value && flowsNow.length > 0
                      ? [
                          h(
                            "linearGradient",
                            { id: `${uid}-front`, x1: "0", y1: "0", x2: "1", y2: "0" },
                            [
                              h("stop", { offset: "0", stopColor: "#fff", stopOpacity: "0" }),
                              h("stop", { offset: "0.55", stopColor: "#fff", stopOpacity: "1" }),
                              h("stop", { offset: "1", stopColor: "#fff", stopOpacity: "0" }),
                            ],
                          ),
                          h(
                            "mask",
                            {
                              key: props.streaming ? "live" : "idle",
                              id: `${uid}-wave`,
                              maskUnits: "userSpaceOnUse",
                              x: "0",
                              y: "0",
                              width: layoutNow.width,
                              height: layoutNow.height,
                            },
                            [0, 0.5].map((offset) =>
                              h(
                                "rect",
                                {
                                  key: String(offset),
                                  x: -Math.round(layoutNow.width * 0.42),
                                  y: "0",
                                  width: Math.round(layoutNow.width * 0.42),
                                  height: layoutNow.height,
                                  fill: `url(#${uid}-front)`,
                                },
                                [
                                  h("animate", {
                                    attributeName: "x",
                                    from: String(-Math.round(layoutNow.width * 0.42)),
                                    to: String(layoutNow.width),
                                    dur: `${props.streaming ? 3.8 : 7}s`,
                                    begin: `${-(offset * (props.streaming ? 3.8 : 7))}s`,
                                    repeatCount: "indefinite",
                                  }),
                                ],
                              ),
                            ),
                          ),
                        ]
                      : null,
                  ]),
                  h(
                    "g",
                    { class: "ui-tflc__bands" },
                    flowsNow.map((flow, flowIndex) => {
                      const from = layoutNow.boxes.get(flow.a.key);
                      const to = layoutNow.boxes.get(flow.b.key);
                      if (!from || !to) return null;
                      const bandWidth = (sharesNow.get(flow.key) ?? 0) * layoutNow.scale;
                      if (bandWidth < 0.05) return null;
                      const departure = around(flow.a.key).outgoing;
                      const arrival = around(flow.b.key).incoming;
                      const sortedOut = departure
                        .slice()
                        .sort((left, right) => centerOf(left.b) - centerOf(right.b));
                      const sortedIn = arrival
                        .slice()
                        .sort((left, right) => centerOf(left.a) - centerOf(right.a));
                      const outTotal = sortedOut.reduce(
                        (sum, entry) => sum + (sharesNow.get(entry.key) ?? 0),
                        0,
                      );
                      const inTotal = sortedIn.reduce(
                        (sum, entry) => sum + (sharesNow.get(entry.key) ?? 0),
                        0,
                      );
                      let y0 = from.y + Math.max(0, from.h - outTotal * layoutNow.scale) / 2;
                      let y1 = to.y + Math.max(0, to.h - inTotal * layoutNow.scale) / 2;
                      for (const entry of sortedOut) {
                        if (entry.key === flow.key) break;
                        y0 += (sharesNow.get(entry.key) ?? 0) * layoutNow.scale;
                      }
                      for (const entry of sortedIn) {
                        if (entry.key === flow.key) break;
                        y1 += (sharesNow.get(entry.key) ?? 0) * layoutNow.scale;
                      }
                      const x0 = from.x + from.w - BAND_X;
                      const x1 = to.x + BAND_X;
                      const d = bandPath(x0, y0, x1, y1, bandWidth);
                      const strength = glow.get(flow.key) ?? 0;
                      const dim = litCard ? strength < 1 : false;
                      return h("g", { class: "ui-tflc__lane", key: flow.key }, [
                        h("path", {
                          class: "ui-tflc__band",
                          d,
                          fill: `url(#${uid}-g-${flowIndex})`,
                          stroke: `url(#${uid}-g-${flowIndex})`,
                          "data-dim": dim ? "" : undefined,
                        }),
                        litCard && strength > 0 && strength < 1
                          ? h("path", {
                              class: "ui-tflc__band-lit",
                              d: bandPath(x0, y0, x1, y1, bandWidth * strength),
                              fill: `url(#${uid}-g-${flowIndex})`,
                              stroke: `url(#${uid}-g-${flowIndex})`,
                            })
                          : null,
                        !still.value && flowsNow.length > 0
                          ? h("path", {
                              class: "ui-tflc__wave",
                              d,
                              fill: `url(#${uid}-g-${flowIndex})`,
                              mask: `url(#${uid}-wave)`,
                              "data-dim": litCard && strength === 0 ? "" : undefined,
                            })
                          : null,
                      ]);
                    }),
                  ),
                ],
              ),
              ...cardsNow.map((card) => {
                const box = layoutNow.boxes.get(card.key);
                if (!box) return null;
                const splits =
                  card.col === 1
                    ? around(card.key).outgoing.filter((flow) => (sharesNow.get(flow.key) ?? 0) > 0)
                    : [];
                const splitTotal = splits.reduce(
                  (sum, flow) => sum + (sharesNow.get(flow.key) ?? 0),
                  0,
                );
                const dim = !related(card);
                const shown = cardShown(card);
                const primary =
                  current.value === "cost" ? cardMoney(shown.usd) : tokenText(shown.tok);
                const secondary =
                  current.value === "cost"
                    ? `${tokenText(shown.tok)} tokens`
                    : cardMoney(shown.usd);
                const cardShare =
                  current.value === "cost"
                    ? clampShare(shown.usd, shownUsdTotal.value)
                    : clampShare(shown.tok, shownTokTotal.value);
                const cardStyle = `left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px;--ui-tflc-c:${card.color};`;
                return h(
                  Button,
                  {
                    unstyled: true,
                    key: card.key,
                    type: "button",
                    class: "ui-tflc__card",
                    "data-col": card.col,
                    "data-slim": layoutNow.slim[card.col] ? "" : undefined,
                    "data-dim": dim ? "" : undefined,
                    "data-on": hovered === card.key ? "" : undefined,
                    "data-open": open.value === card.key ? "" : undefined,
                    "data-compact": layoutNow.compact ? "" : undefined,
                    style: cardStyle,
                    "aria-label": labelOf(card),
                    title: card.label,
                    "aria-expanded": open.value === card.key ? "true" : "false",
                    ref: (element: unknown) => {
                      if (element)
                        cardRefs.set(
                          card.key,
                          ((element as { $el?: HTMLElement }).$el ?? element) as HTMLButtonElement,
                        );
                      else cardRefs.delete(card.key);
                    },
                    onPointerenter: () => {
                      hover.value = card.key;
                    },
                    onPointerleave: () => {
                      hover.value = null;
                    },
                    onFocus: (event: FocusEvent) => {
                      if ((event.currentTarget as HTMLElement).matches(":focus-visible"))
                        focus.value = card.key;
                    },
                    onBlur: () => {
                      focus.value = null;
                    },
                    onClick: () => {
                      open.value = open.value === card.key ? null : card.key;
                    },
                    onKeydown: (event: KeyboardEvent) => walk(event, card),
                  },
                  {
                    default: () =>
                      h("span", { class: "ui-tflc__card-in" }, [
                        CardIcon(card, props.streaming && !still.value, broken.value, (avatar) => {
                          broken.value = new Set(broken.value).add(avatar);
                        }),
                        layoutNow.compact && card.col !== 1
                          ? h("span", { class: "ui-tflc__meta" }, primary)
                          : layoutNow.compact
                            ? h("span", { class: "ui-tflc__text" }, [
                                h("span", { class: "ui-tflc__name", dir: "auto" }, card.label),
                                h("span", { class: "ui-tflc__meta" }, [h("span", {}, primary)]),
                              ])
                            : layoutNow.slim[card.col]
                              ? [
                                  h("span", { class: "ui-tflc__name", dir: "auto" }, card.label),
                                  h("span", { class: "ui-tflc__meta" }, primary),
                                ]
                              : h("span", { class: "ui-tflc__text" }, [
                                  h("span", { class: "ui-tflc__name", dir: "auto" }, card.label),
                                  h("span", { class: "ui-tflc__meta" }, [
                                    h("span", {}, [
                                      primary,
                                      !(card.col === 0 && appsOf(card.source).length > 0)
                                        ? h("i", { class: "ui-tflc__sep", "aria-hidden": "true" })
                                        : null,
                                      !(card.col === 0 && appsOf(card.source).length > 0)
                                        ? secondary
                                        : null,
                                    ]),
                                    card.col === 0 && card.source ? Apps(card.source) : null,
                                  ]),
                                  card.col !== 1 && !layoutNow.slim[card.col]
                                    ? h("span", { class: "ui-tflc__extra" }, [
                                        h(
                                          "span",
                                          { class: "ui-tflc__share", "aria-hidden": "true" },
                                          [h("i", { style: { width: `${cardShare * 100}%` } })],
                                        ),
                                        h(
                                          "span",
                                          { class: "ui-tflc__per" },
                                          `${shareText(cardShare)} of all`,
                                        ),
                                      ])
                                    : null,
                                  card.col === 1
                                    ? h("span", { class: "ui-tflc__extra" }, [
                                        h(
                                          "span",
                                          { class: "ui-tflc__split", "aria-hidden": "true" },
                                          splits.map((flow) =>
                                            h("i", {
                                              key: flow.key,
                                              style: {
                                                flexGrow:
                                                  (sharesNow.get(flow.key) ?? 0) /
                                                  (splitTotal || 1),
                                                background: flow.b.color,
                                              },
                                            }),
                                          ),
                                        ),
                                        h(
                                          "span",
                                          { class: "ui-tflc__per" },
                                          `${unitPrice(
                                            card.price ||
                                              (shown.tok > 0
                                                ? (shown.usd / shown.tok) * 1_000_000
                                                : 0),
                                          )} / 1K`,
                                        ),
                                      ])
                                    : null,
                                ]),
                      ]),
                  },
                );
              }),
              tagCard && tagBox && tagTarget
                ? h(
                    "div",
                    {
                      class: "ui-tflc__tag",
                      "data-side": tagRight ? "right" : "left",
                      style: {
                        left: `${tagRight ? tagBox.x + tagBox.w + 10 : tagBox.x - 10}px`,
                        top: `${Math.max(30, Math.min(layoutNow.height - 30, tagBox.y + tagBox.h / 2))}px`,
                      },
                      "aria-hidden": "true",
                    },
                    [
                      h("span", { class: "ui-tflc__tag-title", dir: "auto" }, tagCard.label),
                      h("span", { class: "ui-tflc__tag-meta" }, [
                        h("b", {}, tokenText(tagTarget.tok)),
                        " tokens · ",
                        h("b", {}, money(tagTarget.usd)),
                        " · ",
                        shareText(clampShare(tagTarget.tok, targets.value.tok)),
                      ]),
                    ],
                  )
                : null,
              openCard
                ? h(
                    PopoverContent,
                    {
                      unstyled: true,
                      inline: true,
                      initialFocus: "none" as never,
                      finalFocus: "none" as never,
                      class: "ui-tflc__detail",
                      "aria-label": `${openCard.label} details`,
                    },
                    {
                      render: ({
                        props: drawerProps,
                        children,
                      }: {
                        props: Record<string, unknown>;
                        children?: unknown;
                      }) =>
                        h(
                          "div",
                          {
                            ...drawerProps,
                            ref: (element: unknown) => {
                              detailRef.value = element as HTMLElement | null;
                            },
                            class: cn("ui-tflc__detail", drawerProps.class as string | undefined),
                            role: "dialog",
                            "aria-label": `${openCard.label} details`,
                            style: {
                              left: `${detailNow.x}px`,
                              top: `${detailNow.top}px`,
                              width: `${detailNow.width}px`,
                              maxHeight: `${layoutNow.inner - 8}px`,
                            },
                          },
                          [
                            h("div", { class: "ui-tflc__detail-head" }, [
                              CardIcon(
                                openCard,
                                props.streaming && !still.value,
                                broken.value,
                                (avatar) => {
                                  broken.value = new Set(broken.value).add(avatar);
                                },
                              ),
                              h(
                                "span",
                                { class: "ui-tflc__detail-title", dir: "auto" },
                                openCard.label,
                              ),
                            ]),
                            h("dl", { class: "ui-tflc__stats" }, [
                              h("div", {}, [
                                h("dt", {}, "Tokens"),
                                h("dd", {}, tokenText(openShown?.tok ?? 0)),
                              ]),
                              h("div", {}, [
                                h("dt", {}, "Cost"),
                                h("dd", {}, money(openShown?.usd ?? 0)),
                              ]),
                              h("div", {}, [
                                h("dt", {}, "Share"),
                                h(
                                  "dd",
                                  {},
                                  shareText(
                                    current.value === "cost"
                                      ? clampShare(openShown?.usd ?? 0, shownUsdTotal.value)
                                      : clampShare(openShown?.tok ?? 0, shownTokTotal.value),
                                  ),
                                ),
                              ]),
                              openCard.col === 1
                                ? h("div", {}, [
                                    h("dt", {}, "$ / 1K"),
                                    h(
                                      "dd",
                                      {},
                                      unitPrice(
                                        openCard.price ||
                                          ((openShown?.tok ?? 0) > 0
                                            ? ((openShown?.usd ?? 0) / (openShown?.tok ?? 1)) *
                                              1_000_000
                                            : 0),
                                      ),
                                    ),
                                  ])
                                : null,
                            ]),
                            ...detailLists(openCard).map((list) => {
                              const listTotal = list.rows.reduce(
                                (sum, row) =>
                                  sum + (current.value === "cost" ? row.cost : row.tokens),
                                0,
                              );
                              return h("div", { class: "ui-tflc__list", key: list.title }, [
                                h("span", { class: "ui-tflc__list-title" }, list.title),
                                h("ul", {}, [
                                  ...list.rows.slice(0, 3).map((row) => {
                                    const amount = current.value === "cost" ? row.cost : row.tokens;
                                    return h(
                                      "li",
                                      {
                                        key: row.key,
                                        style: { "--ui-tflc-c": row.card.color },
                                      },
                                      [
                                        CardIcon(
                                          row.card,
                                          props.streaming && !still.value,
                                          broken.value,
                                          (avatar) => {
                                            broken.value = new Set(broken.value).add(avatar);
                                          },
                                        ),
                                        h(
                                          "span",
                                          { class: "ui-tflc__list-name", dir: "auto" },
                                          row.card.label,
                                        ),
                                        h(
                                          "span",
                                          { class: "ui-tflc__bar", "aria-hidden": "true" },
                                          [
                                            h("i", {
                                              style: {
                                                width: `${Math.max(2, clampShare(amount, listTotal) * 100)}%`,
                                              },
                                            }),
                                          ],
                                        ),
                                        h(
                                          "span",
                                          { class: "ui-tflc__list-num" },
                                          current.value === "cost"
                                            ? money(row.cost)
                                            : tokenText(row.tokens),
                                        ),
                                      ],
                                    );
                                  }),
                                ]),
                                list.rows.length > 3
                                  ? h(
                                      "span",
                                      { class: "ui-tflc__list-more" },
                                      `and ${list.rows.length - 3} more`,
                                    )
                                  : null,
                              ]);
                            }),
                            children as never,
                          ],
                        ),
                    },
                  )
                : null,
            ],
          );

      return h(
        "section",
        {
          ...rest,
          ref: rootRef,
          class: cn("ui-tflc", props.className, attrClass as string | undefined),
          "aria-labelledby": `${uid}-t`,
        },
        [
          h(
            Popover,
            {
              open: open.value !== null,
              onOpenChange: (next: boolean) => {
                if (next) return;
                open.value = null;
                focus.value = null;
                hover.value = null;
              },
            },
            {
              default: () => [
                h("header", { class: "ui-tflc__head" }, [
                  h("div", { class: "ui-tflc__head-row" }, [
                    PixelMark(PIXEL_CELLS, props.streaming && !still.value),
                    h(
                      "span",
                      { class: "ui-tflc__title", id: `${uid}-t`, dir: "auto" },
                      props.title || "Token flow",
                    ),
                    h(
                      UIRadioGroup,
                      {
                        value: current.value,
                        onValueChange: (next: string | null) => {
                          if (next === "tokens" || next === "cost") move(next);
                        },
                      },
                      {
                        default: () => radioNodes,
                        render: ({
                          props: groupProps,
                          children,
                        }: {
                          props: Record<string, unknown>;
                          children?: unknown;
                        }) =>
                          h(
                            "span",
                            {
                              ...groupProps,
                              class: cn("ui-tflc__switch", groupProps.class as string | undefined),
                              "aria-label": "Show",
                            },
                            children as never,
                          ),
                      },
                    ),
                  ]),
                  h("div", { class: "ui-tflc__sum" }, [
                    h(
                      "b",
                      { class: "ui-tflc__big" },
                      current.value === "cost"
                        ? money(shownUsdTotal.value)
                        : tokenTotal(shownTokTotal.value),
                    ),
                    h("span", { class: "ui-tflc__unit" }, unitText),
                    h(
                      "span",
                      { class: "ui-tflc__other" },
                      current.value === "cost"
                        ? `${tokenTotal(shownTokTotal.value)} tokens`
                        : money(shownUsdTotal.value),
                    ),
                    props.streaming && diff && diff.before > 0
                      ? h(
                          "span",
                          { class: "ui-tflc__delta", "data-flat": "" },
                          `Last run ${current.value === "cost" ? money(diff.before) : tokenText(diff.before)}`,
                        )
                      : null,
                    diff && diff.change !== null && Number.isFinite(diff.change)
                      ? h(
                          "span",
                          {
                            class: "ui-tflc__delta",
                            "data-up": diff.change > 0.005 ? "" : undefined,
                            "data-flat": Math.abs(diff.change) <= 0.005 ? "" : undefined,
                          },
                          Math.abs(diff.change) <= 0.005
                            ? "Same as last run"
                            : `${diff.change > 0 ? "+" : "−"}${Math.min(999, Math.round(Math.abs(diff.change) * 100))}% vs last run`,
                        )
                      : null,
                  ]),
                ]),
                h("div", { class: "ui-tflc__scroll", ref: scrollRef }, [chart]),
              ],
            },
          ),
        ],
      );
    };
  },
});
