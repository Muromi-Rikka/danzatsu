"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { Radio as UIRadio, RadioGroup as UIRadioGroup } from "@ui-sdk/react/radio";
import {
  FileGlyph,
  deliveredGlyph,
  memoryGlyph,
  retriedGlyph,
  systemGlyph,
  toolGlyph,
  wastedGlyph,
} from "./icons";
import "@danzatsu/agent-ui-core/css/token-flow/token-flow.css";
import { Button } from "@danzatsu/agent-ui/button";
import { Popover, PopoverContent } from "@danzatsu/agent-ui/popover";

export type TokenSourceKind = "system" | "user" | "agent" | "tool" | "file" | "memory";
export type TokenOutcomeTone = "delivered" | "retried" | "wasted";
export type TokenUnit = "tokens" | "cost";

export interface TokenApp {
  name: string;
  path?: string;
  icon?: ReactNode;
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
  logo?: ReactNode;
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

const TONE_GLYPH: Record<TokenOutcomeTone, ReactNode> = {
  delivered: deliveredGlyph,
  retried: retriedGlyph,
  wasted: wastedGlyph,
};

const KIND_GLYPH: Record<TokenSourceKind, ReactNode> = {
  system: systemGlyph,
  user: null,
  agent: null,
  tool: toolGlyph,
  file: null,
  memory: memoryGlyph,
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

type TflVars = CSSProperties & Record<`--ui-tflc-${string}`, string | number>;

const vars = (value: TflVars): CSSProperties => value;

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

function PixelMark({
  cells = PIXEL_CELLS,
  busy = false,
  color,
}: {
  cells?: typeof PIXEL_CELLS;
  busy?: boolean;
  color?: string;
}) {
  return (
    <span
      className="ui-tflc__mark"
      data-busy={busy ? "" : undefined}
      aria-hidden="true"
      style={color ? vars({ "--ui-tflc-mark": color }) : undefined}
    >
      {cells.map((cell) => (
        <i
          key={cell.key}
          data-on={cell.on ? "" : undefined}
          style={{ animationDelay: `${cell.delay}ms` }}
        />
      ))}
    </span>
  );
}

function appsOf(source: TokenSource | undefined): TokenApp[] {
  if (!source || !Array.isArray(source.apps)) return [];
  return source.apps.filter((app) => app && typeof app.name === "string" && app.name.trim());
}

function Apps({ source }: { source: TokenSource }) {
  const apps = appsOf(source);
  if (apps.length === 0) return null;
  const shown = apps.slice(0, 3);
  const more = Math.max(0, Math.round(countOf(source.total) || apps.length) - shown.length);
  return (
    <span className="ui-tflc__apps" aria-hidden="true">
      {shown.map((app, index) => (
        <span
          className="ui-tflc__app"
          key={`${app.name}${String(index)}`}
          style={app.tile ? { background: app.tile } : undefined}
        >
          {app.icon ? (
            <span className="ui-tflc__app-icon" aria-hidden="true">
              {app.icon}
            </span>
          ) : app.path ? (
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={app.path} fill={app.color ?? "currentColor"} />
            </svg>
          ) : (
            <span className="ui-tflc__app-letter" aria-hidden="true">
              {(app.name.trim()[0] ?? "?").toUpperCase()}
            </span>
          )}
        </span>
      ))}
      {more > 0 ? (
        <span className="ui-tflc__app-more">+{more > 99 ? "99" : String(more)}</span>
      ) : null}
    </span>
  );
}

function CardIcon({
  card,
  busy,
  broken,
  onBroken,
}: {
  card: Card;
  busy: boolean;
  broken: ReadonlySet<string>;
  onBroken: (avatar: string) => void;
}) {
  if (card.col === 1) {
    return (
      <span className="ui-tflc__logo" aria-hidden="true">
        {card.model?.logo ?? (
          <span className="ui-tflc__letter">{(card.label.trim()[0] ?? "?").toUpperCase()}</span>
        )}
      </span>
    );
  }
  if (card.col === 2) {
    return (
      <span className="ui-tflc__icon" style={{ color: card.color }} aria-hidden="true">
        {TONE_GLYPH[card.tone]}
      </span>
    );
  }
  const source = card.source;
  const avatar = textOf(source?.avatar);
  return (
    <span className="ui-tflc__icon" style={{ color: card.color }} aria-hidden="true">
      {card.kind === "user" ? (
        avatar && !broken.has(avatar) ? (
          <img className="ui-tflc__avatar" src={avatar} alt="" onError={() => onBroken(avatar)} />
        ) : (
          <PixelMark cells={ALL_CELLS} color="var(--ui-tflc-ink)" />
        )
      ) : card.kind === "agent" ? (
        <PixelMark color={card.color} busy={busy} />
      ) : card.kind === "file" ? (
        <FileGlyph
          ext={textOf(source?.file) || (/\.([a-z0-9]{1,4})$/i.exec(card.label)?.[1] ?? "")}
        />
      ) : (
        KIND_GLYPH[card.kind]
      )}
    </span>
  );
}

export function TokenFlow({
  sources,
  models,
  outcomes,
  links,
  previous,
  unit,
  defaultUnit = "tokens",
  onUnitChange,
  streaming = false,
  title = "Token flow",
  height = 400,
  className,
}: TokenFlowProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const rootRef = useRef<HTMLElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const detailRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef(new Map<string, HTMLButtonElement>());
  const [chosen, setChosen] = useState<TokenUnit>(defaultUnit === "cost" ? "cost" : "tokens");
  const current: TokenUnit = unit === "cost" || unit === "tokens" ? unit : chosen;
  const [width, setWidth] = useState(0);
  const [still, setStill] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [broken, setBroken] = useState<ReadonlySet<string>>(() => new Set());

  const built = useMemo(
    () => buildCards(sources, models, outcomes, links),
    [sources, models, outcomes, links],
  );
  const { cards, flows, byKey } = built;
  const index = useMemo(() => indexFlows(flows), [flows]);
  const around = (key: string) => ({
    incoming: index.incoming.get(key) ?? [],
    outgoing: index.outgoing.get(key) ?? [],
  });
  const columns = useMemo<[Card[], Card[], Card[]]>(
    () => [
      cards.filter((card) => card.col === 0),
      cards.filter((card) => card.col === 1),
      cards.filter((card) => card.col === 2),
    ],
    [cards],
  );
  const targets = targetTotals(flows);
  // While the run streams, the bands are measured against the last run's volume, so they
  // thicken as tokens arrive instead of jumping to their final shares.
  const reference = {
    tok: Math.max(targets.tok, streaming ? countOf(previous?.tokens) : 0),
    usd: Math.max(targets.usd, streaming ? countOf(previous?.cost) : 0),
  };

  const [anim, setAnim] = useState<Anim>(() => ({
    at: clockNow(),
    links: new Map(),
    shown: new Map(),
    total: { tok: reference.tok, usd: reference.usd },
    mix: current === "cost" ? 1 : 0,
  }));
  const [stamp, setStamp] = useState(() => clockNow());

  useEffect(() => {
    if (typeof matchMedia !== "function") return undefined;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setStill(media.matches);
    sync();
    media.addEventListener?.("change", sync);
    return () => media.removeEventListener?.("change", sync);
  }, []);

  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (!element) return undefined;
    const read = () => {
      const style = typeof getComputedStyle === "function" ? getComputedStyle(element) : null;
      const inset =
        (style
          ? Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight)
          : 0) || 0;
      setWidth(Math.max(0, element.clientWidth - inset));
    };
    read();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(read);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const epsTok = Math.max(1e-6, stageTotals(flows, (flow) => flow.tokens) * 2e-4);
  const epsUsd = Math.max(1e-6, stageTotals(flows, (flow) => flow.cost) * 2e-4);

  // Retarget the clocks when the flow or the unit changes; keep the current values so the
  // curves bend instead of jumping. Displayed numbers drop at once when the volume falls.
  useEffect(() => {
    const now = clockNow();
    // eslint-disable-next-line react/set-state-in-effect -- the clock is seeded from the props
    setAnim((prev) => {
      const cachedLinks = new Map<string, Observed>();
      const shown = new Map<string, Observed>();
      for (const flow of flows) {
        const old = prev.links.get(flow.key);
        const known = prev.shown.get(flow.key);
        const tok = still
          ? flow.tokens
          : settle(old?.tok ?? 0, flow.tokens, prev.at, now, TAU_TOKENS, epsTok);
        const usd = still
          ? flow.cost
          : settle(old?.usd ?? 0, flow.cost, prev.at, now, TAU_COST, epsUsd);
        const shownTok = still
          ? flow.tokens
          : Math.min(
              settle(known?.tok ?? 0, flow.tokens, prev.at, now, TAU_SHOWN, epsTok),
              flow.tokens,
            );
        const shownUsd = still
          ? flow.cost
          : Math.min(
              settle(known?.usd ?? 0, flow.cost, prev.at, now, TAU_SHOWN, epsUsd),
              flow.cost,
            );
        cachedLinks.set(flow.key, { tok, usd });
        shown.set(flow.key, { tok: shownTok, usd: shownUsd });
      }
      const targetMix = current === "cost" ? 1 : 0;
      return {
        at: now,
        links: cachedLinks,
        shown,
        total: still
          ? { tok: reference.tok, usd: reference.usd }
          : {
              tok: settle(prev.total.tok, reference.tok, prev.at, now, TAU_TOKENS, epsTok),
              usd: settle(prev.total.usd, reference.usd, prev.at, now, TAU_TOKENS, epsUsd),
            },
        mix: still ? targetMix : settleMix(prev.mix, targetMix, prev.at, now),
      };
    });
  }, [flows, current, still, reference.tok, reference.usd, epsTok, epsUsd]);

  const since = Math.max(0, stamp - anim.at);
  const eased = (origin: number, target: number, tau: number, eps: number): number => {
    if (still) return target;
    const moved = origin + (target - origin) * (1 - Math.exp(-since / tau));
    return Math.abs(moved - target) <= eps ? target : moved;
  };
  const shownValue = (origin: number, target: number, eps: number): number =>
    still ? target : Math.min(eased(origin, target, TAU_SHOWN, eps), target);

  const flowView = new Map<string, View>();
  for (const flow of flows) {
    flowView.set(flow.key, {
      tok: eased(anim.links.get(flow.key)?.tok ?? 0, flow.tokens, TAU_TOKENS, epsTok),
      usd: eased(anim.links.get(flow.key)?.usd ?? 0, flow.cost, TAU_COST, epsUsd),
      shownTok: shownValue(anim.shown.get(flow.key)?.tok ?? 0, flow.tokens, epsTok),
      shownUsd: shownValue(anim.shown.get(flow.key)?.usd ?? 0, flow.cost, epsUsd),
    });
  }

  const totalTok = eased(anim.total.tok, reference.tok, TAU_TOKENS, epsTok);
  const totalUsd = eased(anim.total.usd, reference.usd, TAU_TOKENS, epsUsd);
  const mix = still
    ? current === "cost"
      ? 1
      : 0
    : Math.abs((current === "cost" ? 1 : 0) - anim.mix) < 0.004
      ? current === "cost"
        ? 1
        : 0
      : anim.mix + ((current === "cost" ? 1 : 0) - anim.mix) * (1 - Math.exp(-since / TAU_SHOWN));

  const stage = (pick: (key: string, view: View) => number): number => {
    let from = 0;
    let into = 0;
    for (const flow of flows) {
      const view = flowView.get(flow.key);
      if (!view) continue;
      if (flow.a.col === 0) from += pick(flow.key, view);
      else into += pick(flow.key, view);
    }
    return Math.max(from, into);
  };
  const observedTok = stage((_, view) => view.tok);
  const observedUsd = stage((_, view) => view.usd);
  const shownTokTotal = stage((_, view) => view.shownTok);
  const shownUsdTotal = stage((_, view) => view.shownUsd);

  const shareOf = (flow: Flow): number => {
    const view = flowView.get(flow.key);
    if (!view) return 0;
    const bandTok = Math.max(observedTok, totalTok);
    const bandUsd = Math.max(observedUsd, totalUsd);
    const tokenShare = bandTok > 0 ? view.tok / bandTok : 0;
    const costShare = bandUsd > 0 ? view.usd / bandUsd : 0;
    return tokenShare * (1 - mix) + costShare * mix;
  };
  const shares = new Map(flows.map((flow) => [flow.key, shareOf(flow)]));

  const layout = buildLayout(columns, index, shares, width, height);

  const settled =
    !still &&
    flows.every((flow) => {
      const view = flowView.get(flow.key);
      return (
        !view ||
        (Math.abs(view.tok - flow.tokens) <= epsTok &&
          Math.abs(view.usd - flow.cost) <= epsUsd &&
          Math.abs(view.shownTok - flow.tokens) <= epsTok &&
          Math.abs(view.shownUsd - flow.cost) <= epsUsd)
      );
    }) &&
    Math.abs(totalTok - reference.tok) <= epsTok &&
    Math.abs(totalUsd - reference.usd) <= epsUsd &&
    mix === (current === "cost" ? 1 : 0);

  useEffect(() => {
    if (still || settled || typeof requestAnimationFrame !== "function") return undefined;
    const frame = requestAnimationFrame(() => setStamp(clockNow()));
    return () => cancelAnimationFrame(frame);
  });

  const move = (next: TokenUnit) => {
    if (unit === undefined) setChosen(next);
    onUnitChange?.(next);
  };

  const centerOf = (card: Card): number => {
    const box = layout.boxes.get(card.key);
    return box ? box.y + box.h / 2 : 0;
  };

  const focusCard = useCallback((key: string) => {
    cardRefs.current.get(key)?.focus();
  }, []);

  const walkTo = (from: Card, stepColumn: number, stepIndex: number) => {
    let target: Card | undefined;
    if (stepIndex !== 0) {
      target = (columns[from.col] ?? [])[
        Math.max(0, Math.min((columns[from.col] ?? []).length - 1, from.index + stepIndex))
      ];
    } else {
      const column = columns[Math.max(0, Math.min(2, from.col + stepColumn))] ?? [];
      const center = centerOf(from);
      target = column.toSorted(
        (left, right) => Math.abs(centerOf(left) - center) - Math.abs(centerOf(right) - center),
      )[0];
    }
    if (target) focusCard(target.key);
  };

  const walk = (event: KeyboardEvent<HTMLButtonElement>, card: Card) => {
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
        if (cards[0]) focusCard(cards[0].key);
        break;
      case "End": {
        const last = cards[cards.length - 1];
        if (last) focusCard(last.key);
        break;
      }
      case "Enter":
      case " ":
        setOpen((previousOpen) => (previousOpen === card.key ? null : card.key));
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  const hovered = hover ?? focus ?? open;
  const glow = new Map<string, number>();
  const litCard = hovered ? byKey.get(hovered) : undefined;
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
          shares.get(flow.key) ?? 0,
          into.reduce((sum, entry) => sum + (shares.get(entry.key) ?? 0), 0),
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
          shares.get(flow.key) ?? 0,
          out.reduce((sum, entry) => sum + (shares.get(entry.key) ?? 0), 0),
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

  // Card totals for the buttons and the copy: targets, not the eased clocks.
  const cardTargets = (card: Card): Observed => {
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
  };
  const cardShown = (card: Card): Observed => {
    const near = around(card.key);
    let tokIn = 0;
    let tokOut = 0;
    let usdIn = 0;
    let usdOut = 0;
    for (const flow of near.incoming) {
      const view = flowView.get(flow.key);
      tokIn += view?.shownTok ?? 0;
      usdIn += view?.shownUsd ?? 0;
    }
    for (const flow of near.outgoing) {
      const view = flowView.get(flow.key);
      tokOut += view?.shownTok ?? 0;
      usdOut += view?.shownUsd ?? 0;
    }
    return { tok: Math.max(tokIn, tokOut), usd: Math.max(usdIn, usdOut) };
  };

  const linksTo = (card: Card): string => {
    const near = around(card.key);
    const list = (card.col === 2 ? near.incoming : near.outgoing).filter(
      (flow) => flow.tokens > 0 || flow.cost > 0,
    );
    if (list.length === 0) return "";
    const parts = list.map(
      (flow) => `${(card.col === 2 ? flow.a : flow.b).label} ${tokenText(flow.tokens)}`,
    );
    return ` – ${card.col === 2 ? "from" : "to"} ${parts.join(", ")}`;
  };

  const labelOf = (card: Card): string => {
    const target = cardTargets(card);
    const tokens = `${tokenText(target.tok)} ${Math.round(target.tok) === 1 ? "token" : "tokens"}`;
    const price = card.col === 1 && card.price ? `, ${unitPrice(card.price)} per 1K tokens` : "";
    return `${card.label}, ${tokens}, ${money(target.usd)}, ${shareText(clampShare(target.tok, targets.tok))} of all${price}${linksTo(card)}`;
  };

  const diff = (() => {
    if (!previous) return null;
    const before = countOf(current === "cost" ? previous.cost : previous.tokens);
    const now = current === "cost" ? shownUsdTotal : shownTokTotal;
    const change = !streaming && before > 0 ? (now - before) / before : null;
    return { before, change };
  })();

  const openCard = open ? byKey.get(open) : undefined;
  const tagCard = !open && litCard?.col === 1 ? litCard : undefined;
  const tagBox = tagCard ? layout.boxes.get(tagCard.key) : undefined;
  const tagRight = layout.xs[1] + layout.midW + 230 < layout.width;
  const tagTarget = tagCard ? cardTargets(tagCard) : undefined;

  const detailLists = (
    card: Card,
  ): Array<{
    title: string;
    rows: Array<{ key: string; card: Card; tokens: number; cost: number }>;
  }> => {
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
          tokens: flowView.get(flow.key)?.shownTok ?? 0,
          cost: flowView.get(flow.key)?.shownUsd ?? 0,
        })),
      });
    }
    if (card.col !== 2) {
      lists.push({
        title: "To",
        rows: near.outgoing.map((flow) => ({
          key: flow.key,
          card: flow.b,
          tokens: flowView.get(flow.key)?.shownTok ?? 0,
          cost: flowView.get(flow.key)?.shownUsd ?? 0,
        })),
      });
    }
    for (const list of lists) {
      list.rows.sort((left, right) =>
        current === "cost" ? right.cost - left.cost : right.tokens - left.tokens,
      );
    }
    return lists;
  };

  const openShown = openCard ? cardShown(openCard) : undefined;
  const detailWidth = Math.min(256, layout.width - 16);
  let detail = { x: 0, top: 0, min: 4 };
  if (openCard) {
    const box = layout.boxes.get(openCard.key);
    const center = box ? box.y + box.h / 2 : 0;
    const x = layout.compact
      ? Math.round((layout.width - detailWidth) / 2)
      : openCard.col === 0
        ? layout.sideW + 12
        : openCard.col === 2
          ? layout.width - layout.sideW - 12 - detailWidth
          : layout.xs[1] + layout.midW + 12 + detailWidth < layout.width
            ? layout.xs[1] + layout.midW + 12
            : layout.xs[1] - 12 - detailWidth;
    const lists = detailLists(openCard);
    const rows = lists.reduce(
      (sum, list) => sum + Math.min(3, list.rows.length) + (list.rows.length > 3 ? 1 : 0),
      0,
    );
    const needed = 104 + (openCard.col === 1 ? 44 : 0) + lists.length * 26 + rows * 26;
    const top = Math.max(
      4,
      Math.min(layout.height - Math.min(needed, layout.height - 8) - 4, center - 56),
    );
    detail = { x, top, min: 4 };
  }

  useLayoutEffect(() => {
    const element = detailRef.current;
    if (!element || !open) return;
    const heightOf = element.offsetHeight;
    element.style.top = `${Math.max(detail.min, Math.min(detail.top, layout.height - 4 - heightOf))}px`;
  });

  const empty = cards.length === 0;
  const unitText =
    current === "cost" ? "spent" : Math.round(shownTokTotal) === 1 ? "token" : "tokens";

  return (
    <section ref={rootRef} className={cn("ui-tflc", className)} aria-labelledby={`${uid}-t`}>
      <Popover
        open={open !== null}
        onOpenChange={(next) => {
          if (next) return;
          setOpen(null);
          setFocus(null);
          setHover(null);
        }}
      >
        <header className="ui-tflc__head">
          <div className="ui-tflc__head-row">
            <PixelMark busy={streaming && !still} />
            <span className="ui-tflc__title" id={`${uid}-t`} dir="auto">
              {title || "Token flow"}
            </span>
            <UIRadioGroup
              value={current}
              onValueChange={(next) => {
                if (next === "tokens" || next === "cost") move(next);
              }}
              render={<span className="ui-tflc__switch" aria-label="Show" />}
            >
              {(["tokens", "cost"] as const).map((option) => (
                <UIRadio
                  key={option}
                  value={option}
                  render={
                    <Button
                      unstyled
                      type="button"
                      className="ui-tflc__opt"
                      data-unit={option}
                      aria-label={option === "tokens" ? "Tokens" : "Cost in dollars"}
                    />
                  }
                >
                  {option === "tokens" ? "Tokens" : "$"}
                </UIRadio>
              ))}
            </UIRadioGroup>
          </div>
          <div className="ui-tflc__sum">
            <b className="ui-tflc__big">
              {current === "cost" ? money(shownUsdTotal) : tokenTotal(shownTokTotal)}
            </b>
            <span className="ui-tflc__unit">{unitText}</span>
            <span className="ui-tflc__other">
              {current === "cost" ? `${tokenTotal(shownTokTotal)} tokens` : money(shownUsdTotal)}
            </span>
            {streaming && diff && diff.before > 0 ? (
              <span className="ui-tflc__delta" data-flat="">
                Last run {current === "cost" ? money(diff.before) : tokenText(diff.before)}
              </span>
            ) : null}
            {diff && diff.change !== null && Number.isFinite(diff.change) ? (
              <span
                className="ui-tflc__delta"
                data-up={diff.change > 0.005 ? "" : undefined}
                data-flat={Math.abs(diff.change) <= 0.005 ? "" : undefined}
              >
                {Math.abs(diff.change) <= 0.005
                  ? "Same as last run"
                  : `${diff.change > 0 ? "+" : "−"}${Math.min(999, Math.round(Math.abs(diff.change) * 100))}% vs last run`}
              </span>
            ) : null}
          </div>
        </header>

        <div className="ui-tflc__scroll" ref={scrollRef}>
          {empty ? (
            <div
              className="ui-tflc__empty"
              style={{ height: `${Math.max(120, countOf(height) || 400)}px` }}
            >
              No tokens yet
            </div>
          ) : (
            <div
              className="ui-tflc__chart"
              role="group"
              aria-label={`${title || "Token flow"}: sources, models and outcomes`}
              style={{ width: `${layout.width}px`, height: `${layout.height}px` }}
              onPointerLeave={() => setHover(null)}
            >
              <svg
                className="ui-tflc__svg"
                width={layout.width}
                height={layout.height}
                viewBox={`0 0 ${layout.width} ${layout.height}`}
                aria-hidden="true"
                data-active={litCard ? "" : undefined}
              >
                <defs>
                  {flows.map((flow, flowIndex) => {
                    const gradient = `${uid}-g-${flowIndex}`;
                    const from = layout.boxes.get(flow.a.key);
                    const to = layout.boxes.get(flow.b.key);
                    const x1 = (from?.x ?? 0) + (from?.w ?? 0) - BAND_X;
                    const x2 = (to?.x ?? 0) + BAND_X;
                    const mutedStart = flow.a.col === 1 && !textOf(flow.a.model?.color);
                    const mutedEnd = flow.b.col === 1 && !textOf(flow.b.model?.color);
                    const start = mutedStart ? flow.b.color : flow.a.color;
                    const end = mutedEnd ? flow.a.color : flow.b.color;
                    return (
                      <linearGradient
                        key={gradient}
                        id={gradient}
                        gradientUnits="userSpaceOnUse"
                        x1={x1}
                        y1="0"
                        x2={x2}
                        y2="0"
                      >
                        <stop
                          offset="0"
                          style={{ stopColor: start, stopOpacity: mutedStart ? 0.6 : 1 }}
                        />
                        <stop
                          offset="1"
                          style={{ stopColor: end, stopOpacity: mutedEnd ? 0.6 : 1 }}
                        />
                      </linearGradient>
                    );
                  })}
                  {!still && flows.length > 0 ? (
                    <>
                      <linearGradient id={`${uid}-front`} x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0" stopColor="#fff" stopOpacity="0" />
                        <stop offset="0.55" stopColor="#fff" stopOpacity="1" />
                        <stop offset="1" stopColor="#fff" stopOpacity="0" />
                      </linearGradient>
                      <mask
                        key={streaming ? "live" : "idle"}
                        id={`${uid}-wave`}
                        maskUnits="userSpaceOnUse"
                        x="0"
                        y="0"
                        width={layout.width}
                        height={layout.height}
                      >
                        {[0, 0.5].map((offset) => (
                          <rect
                            key={String(offset)}
                            x={-Math.round(layout.width * 0.42)}
                            y="0"
                            width={Math.round(layout.width * 0.42)}
                            height={layout.height}
                            fill={`url(#${uid}-front)`}
                          >
                            <animate
                              attributeName="x"
                              from={String(-Math.round(layout.width * 0.42))}
                              to={String(layout.width)}
                              dur={`${streaming ? 3.8 : 7}s`}
                              begin={`${-(offset * (streaming ? 3.8 : 7))}s`}
                              repeatCount="indefinite"
                            />
                          </rect>
                        ))}
                      </mask>
                    </>
                  ) : null}
                </defs>
                <g className="ui-tflc__bands">
                  {flows.map((flow, flowIndex) => {
                    const from = layout.boxes.get(flow.a.key);
                    const to = layout.boxes.get(flow.b.key);
                    if (!from || !to) return null;
                    const bandWidth = (shares.get(flow.key) ?? 0) * layout.scale;
                    if (bandWidth < 0.05) return null;
                    const departure = around(flow.a.key).outgoing;
                    const arrival = around(flow.b.key).incoming;
                    const sortedOut = departure.toSorted(
                      (left, right) => centerOf(left.b) - centerOf(right.b),
                    );
                    const sortedIn = arrival.toSorted(
                      (left, right) => centerOf(left.a) - centerOf(right.a),
                    );
                    const outTotal = sortedOut.reduce(
                      (sum, entry) => sum + (shares.get(entry.key) ?? 0),
                      0,
                    );
                    const inTotal = sortedIn.reduce(
                      (sum, entry) => sum + (shares.get(entry.key) ?? 0),
                      0,
                    );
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
                    return (
                      <g className="ui-tflc__lane" key={flow.key}>
                        <path
                          className="ui-tflc__band"
                          d={d}
                          fill={`url(#${uid}-g-${flowIndex})`}
                          stroke={`url(#${uid}-g-${flowIndex})`}
                          data-dim={dim ? "" : undefined}
                        />
                        {litCard && strength > 0 && strength < 1 ? (
                          <path
                            className="ui-tflc__band-lit"
                            d={bandPath(x0, y0, x1, y1, bandWidth * strength)}
                            fill={`url(#${uid}-g-${flowIndex})`}
                            stroke={`url(#${uid}-g-${flowIndex})`}
                          />
                        ) : null}
                        {!still && flows.length > 0 ? (
                          <path
                            className="ui-tflc__wave"
                            d={d}
                            fill={`url(#${uid}-g-${flowIndex})`}
                            mask={`url(#${uid}-wave)`}
                            data-dim={litCard && strength === 0 ? "" : undefined}
                          />
                        ) : null}
                      </g>
                    );
                  })}
                </g>
              </svg>

              {cards.map((card) => {
                const box = layout.boxes.get(card.key);
                if (!box) return null;
                const splits =
                  card.col === 1
                    ? around(card.key).outgoing.filter((flow) => (shares.get(flow.key) ?? 0) > 0)
                    : [];
                const splitTotal = splits.reduce(
                  (sum, flow) => sum + (shares.get(flow.key) ?? 0),
                  0,
                );
                const dim = !related(card);
                const shown = cardShown(card);
                const primary = current === "cost" ? cardMoney(shown.usd) : tokenText(shown.tok);
                const secondary =
                  current === "cost" ? `${tokenText(shown.tok)} tokens` : cardMoney(shown.usd);
                const cardShare =
                  current === "cost"
                    ? clampShare(shown.usd, shownUsdTotal)
                    : clampShare(shown.tok, shownTokTotal);
                return (
                  <Button
                    unstyled
                    key={card.key}
                    type="button"
                    className="ui-tflc__card"
                    data-col={card.col}
                    data-slim={layout.slim[card.col] ? "" : undefined}
                    data-dim={dim ? "" : undefined}
                    data-on={hovered === card.key ? "" : undefined}
                    data-open={open === card.key ? "" : undefined}
                    data-compact={layout.compact ? "" : undefined}
                    style={vars({
                      left: `${box.x}px`,
                      top: `${box.y}px`,
                      width: `${box.w}px`,
                      height: `${box.h}px`,
                      "--ui-tflc-c": card.color,
                    })}
                    aria-label={labelOf(card)}
                    title={card.label}
                    aria-expanded={open === card.key}
                    ref={(element) => {
                      if (element) cardRefs.current.set(card.key, element);
                      else cardRefs.current.delete(card.key);
                    }}
                    onPointerEnter={() => setHover(card.key)}
                    onPointerLeave={() => setHover(null)}
                    onFocus={(event) => {
                      if (event.currentTarget.matches(":focus-visible")) setFocus(card.key);
                    }}
                    onBlur={() => setFocus(null)}
                    onClick={() =>
                      setOpen((previousOpen) => (previousOpen === card.key ? null : card.key))
                    }
                    onKeyDown={(event) => walk(event, card)}
                  >
                    <span className="ui-tflc__card-in">
                      <CardIcon
                        card={card}
                        busy={streaming && !still}
                        broken={broken}
                        onBroken={(avatar) => setBroken((known) => new Set(known).add(avatar))}
                      />
                      {layout.compact && card.col !== 1 ? (
                        <span className="ui-tflc__meta">{primary}</span>
                      ) : layout.compact ? (
                        <span className="ui-tflc__text">
                          <span className="ui-tflc__name" dir="auto">
                            {card.label}
                          </span>
                          <span className="ui-tflc__meta">
                            <span>{primary}</span>
                          </span>
                        </span>
                      ) : layout.slim[card.col] ? (
                        <>
                          <span className="ui-tflc__name" dir="auto">
                            {card.label}
                          </span>
                          <span className="ui-tflc__meta">{primary}</span>
                        </>
                      ) : (
                        <span className="ui-tflc__text">
                          <span className="ui-tflc__name" dir="auto">
                            {card.label}
                          </span>
                          <span className="ui-tflc__meta">
                            <span>
                              {primary}
                              {!(card.col === 0 && appsOf(card.source).length > 0) ? (
                                <>
                                  <i className="ui-tflc__sep" aria-hidden="true" />
                                  {secondary}
                                </>
                              ) : null}
                            </span>
                            {card.col === 0 && card.source ? <Apps source={card.source} /> : null}
                          </span>
                          {card.col !== 1 && !layout.slim[card.col] ? (
                            <span className="ui-tflc__extra">
                              <span className="ui-tflc__share" aria-hidden="true">
                                <i style={{ width: `${cardShare * 100}%` }} />
                              </span>
                              <span className="ui-tflc__per">{shareText(cardShare)} of all</span>
                            </span>
                          ) : null}
                          {card.col === 1 ? (
                            <span className="ui-tflc__extra">
                              <span className="ui-tflc__split" aria-hidden="true">
                                {splits.map((flow) => (
                                  <i
                                    key={flow.key}
                                    style={{
                                      flexGrow: (shares.get(flow.key) ?? 0) / (splitTotal || 1),
                                      background: flow.b.color,
                                    }}
                                  />
                                ))}
                              </span>
                              <span className="ui-tflc__per">
                                {unitPrice(
                                  card.price ||
                                    (shown.tok > 0 ? (shown.usd / shown.tok) * 1_000_000 : 0),
                                )}{" "}
                                / 1K
                              </span>
                            </span>
                          ) : null}
                        </span>
                      )}
                    </span>
                  </Button>
                );
              })}

              {tagCard && tagBox && tagTarget ? (
                <div
                  className="ui-tflc__tag"
                  data-side={tagRight ? "right" : "left"}
                  style={{
                    left: `${tagRight ? tagBox.x + tagBox.w + 10 : tagBox.x - 10}px`,
                    top: `${Math.max(30, Math.min(layout.height - 30, tagBox.y + tagBox.h / 2))}px`,
                  }}
                  aria-hidden="true"
                >
                  <span className="ui-tflc__tag-title" dir="auto">
                    {tagCard.label}
                  </span>
                  <span className="ui-tflc__tag-meta">
                    <b>{tokenText(tagTarget.tok)}</b> tokens · <b>{money(tagTarget.usd)}</b> ·{" "}
                    {shareText(clampShare(tagTarget.tok, targets.tok))}
                  </span>
                </div>
              ) : null}

              {openCard ? (
                <PopoverContent
                  unstyled
                  inline
                  initialFocus="none"
                  finalFocus="none"
                  ref={detailRef}
                  className="ui-tflc__detail"
                  render={<div />}
                  aria-label={`${openCard.label} details`}
                  style={{
                    left: `${detail.x}px`,
                    top: `${detail.top}px`,
                    width: `${detailWidth}px`,
                    maxHeight: `${layout.inner - 8}px`,
                  }}
                >
                  <div className="ui-tflc__detail-head">
                    <CardIcon
                      card={openCard}
                      busy={streaming && !still}
                      broken={broken}
                      onBroken={(avatar) => setBroken((known) => new Set(known).add(avatar))}
                    />
                    <span className="ui-tflc__detail-title" dir="auto">
                      {openCard.label}
                    </span>
                  </div>
                  <dl className="ui-tflc__stats">
                    <div>
                      <dt>Tokens</dt>
                      <dd>{tokenText(openShown?.tok ?? 0)}</dd>
                    </div>
                    <div>
                      <dt>Cost</dt>
                      <dd>{money(openShown?.usd ?? 0)}</dd>
                    </div>
                    <div>
                      <dt>Share</dt>
                      <dd>
                        {shareText(
                          current === "cost"
                            ? clampShare(openShown?.usd ?? 0, shownUsdTotal)
                            : clampShare(openShown?.tok ?? 0, shownTokTotal),
                        )}
                      </dd>
                    </div>
                    {openCard.col === 1 ? (
                      <div>
                        <dt>$ / 1K</dt>
                        <dd>
                          {unitPrice(
                            openCard.price ||
                              ((openShown?.tok ?? 0) > 0
                                ? ((openShown?.usd ?? 0) / (openShown?.tok ?? 1)) * 1_000_000
                                : 0),
                          )}
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                  {detailLists(openCard).map((list) => {
                    const listTotal = list.rows.reduce(
                      (sum, row) => sum + (current === "cost" ? row.cost : row.tokens),
                      0,
                    );
                    return (
                      <div className="ui-tflc__list" key={list.title}>
                        <span className="ui-tflc__list-title">{list.title}</span>
                        <ul>
                          {list.rows.slice(0, 3).map((row) => {
                            const amount = current === "cost" ? row.cost : row.tokens;
                            return (
                              <li key={row.key} style={vars({ "--ui-tflc-c": row.card.color })}>
                                <CardIcon
                                  card={row.card}
                                  busy={streaming && !still}
                                  broken={broken}
                                  onBroken={(avatar) =>
                                    setBroken((known) => new Set(known).add(avatar))
                                  }
                                />
                                <span className="ui-tflc__list-name" dir="auto">
                                  {row.card.label}
                                </span>
                                <span className="ui-tflc__bar" aria-hidden="true">
                                  <i
                                    style={{
                                      width: `${Math.max(2, clampShare(amount, listTotal) * 100)}%`,
                                    }}
                                  />
                                </span>
                                <span className="ui-tflc__list-num">
                                  {current === "cost" ? money(row.cost) : tokenText(row.tokens)}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                        {list.rows.length > 3 ? (
                          <span className="ui-tflc__list-more">
                            and {list.rows.length - 3} more
                          </span>
                        ) : null}
                      </div>
                    );
                  })}
                </PopoverContent>
              ) : null}
            </div>
          )}
        </div>
      </Popover>
    </section>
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
