import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/diff-timeline/diff-timeline.css";

export interface DiffLine {
  kind: "add" | "del" | "ctx";
  text: string;
}

export interface DiffEdit {
  at: number;
  file: string;
  added: number;
  removed: number;
  diff?: DiffLine[];
}

export interface DiffTimelineProps {
  agent: { id: string; name: string };
  context?: string;
  edits: DiffEdit[];
  elapsed?: number;
  live?: boolean;
  duration?: number;
  maxRows?: number;
  className?: string;
}

const TIP_WIDTH = 236;
/** The capture's column is 7ch wide in both variants; keep its budget so the card matches. */
const MIN_COUNT_CH = 7;
const MARK_DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];
const TICK_STEPS = [15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200];
const SHEETS: Record<string, true> = {
  csv: true,
  xls: true,
  xlsx: true,
  ods: true,
  tsv: true,
};
const IMAGES: Record<string, true> = {
  png: true,
  jpg: true,
  jpeg: true,
  gif: true,
  webp: true,
  svg: true,
  avif: true,
  ico: true,
};
const CODE: Record<string, true> = {
  json: true,
  yaml: true,
  yml: true,
  js: true,
  ts: true,
  tsx: true,
  jsx: true,
  mjs: true,
  py: true,
  sh: true,
  toml: true,
  sql: true,
  css: true,
  scss: true,
  html: true,
};

type FileType = "code" | "doc" | "image" | "sheet" | "folder";

interface Point {
  a: number;
  r: number;
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

function clock(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

function fullCount(value: number, prefix: string): string {
  return `${prefix}${value.toLocaleString("en-US")}`;
}

function briefCount(value: number, prefix: string): string {
  return value >= 1000
    ? `${prefix}${Number((value / 1000).toFixed(value >= 10_000 ? 0 : 1))}k`
    : `${prefix}${value}`;
}

function axisCount(value: number, compact: boolean): string {
  if (value >= 10_000 || (compact && value > 0)) {
    return `${Number((value / 1000).toFixed(value >= 100_000 ? 0 : 1))}k`;
  }
  return value.toLocaleString("en-US");
}

function splitPath(file: string): { dir: string; name: string } {
  const index = file.lastIndexOf("/");
  return index < 0
    ? { dir: "", name: file }
    : { dir: file.slice(0, index + 1), name: file.slice(index + 1) };
}

function typeOf(file: string): FileType {
  const name = file.slice(file.lastIndexOf("/") + 1);
  const extension = name.includes(".") ? name.slice(name.lastIndexOf(".") + 1).toLowerCase() : "";
  if (!extension) return "folder";
  if (SHEETS[extension]) return "sheet";
  if (IMAGES[extension]) return "image";
  if (CODE[extension]) return "code";
  return "doc";
}

function smoothstep(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value * value * (3 - 2 * value);
}

/** A round y-scale: the run never rescales while it plays. */
function scaleOf(peak: number): { step: number; rows: number } {
  const target = Math.max(30, peak) * 1.04;
  const power = Math.max(1, 10 ** Math.floor(Math.log10(target / 4)));
  for (const multiple of [1, 2, 2.5, 5, 10]) {
    const step = multiple * power;
    const rows = Math.ceil(target / step);
    if (rows <= 4) return { step, rows: Math.max(3, rows) };
  }
  return { step: 10 * power, rows: 4 };
}

function tickStep(span: number): number {
  return TICK_STEPS.find((step) => span / step <= 6) ?? 14_400;
}

/** The demo edit's own 3×3 pebble, mirrored around its centre column. */
function markBits(id: string): boolean[] {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) {
    hash = (hash * 31 + (id.codePointAt(index) ?? 0)) >>> 0;
  }
  for (let attempt = 0; attempt < 64; attempt += 1) {
    const source = (hash >> (attempt % 26)) & 63;
    const bits: boolean[] = [];
    for (let row = 0; row < 3; row += 1) {
      const a = (source >> (row * 2)) & 1;
      const b = (source >> (row * 2 + 1)) & 1;
      bits.push(Boolean(a), Boolean(b), Boolean(a));
    }
    if (bits.filter(Boolean).length >= 5) return bits;
    hash = (hash * 1103515245 + 12345) >>> 0;
  }
  return [true, false, true, false, true, false, true, false, true];
}

function pieceKind(edit: DiffEdit): "add" | "del" | "bin" {
  if (edit.added + edit.removed === 0) return "bin";
  return edit.added >= edit.removed ? "add" : "del";
}

/** The live curve: each edit eases in over 3% of the axis once it is reached. */
function accumulation(edits: DiffEdit[], time: number, ramp: number): Point {
  let a = 0;
  let r = 0;
  for (const edit of edits) {
    if (edit.at > time) break;
    const grow = smoothstep((time - edit.at) / ramp);
    a += edit.added * grow;
    r += edit.removed * grow;
  }
  return { a, r };
}

function valueY(value: number, height: number, top: number): number {
  return height * (1 - clamp(value, 0, top) / top);
}

interface ChartGeometry {
  edits: DiffEdit[];
  end: number;
  endX: number;
  ramp: number;
  height: number;
  top: number;
}

function chartPaths({ edits, end, endX, ramp, height, top }: ChartGeometry) {
  if (endX <= 0) return { add: "", del: "", net: "" };
  const samples: number[] = [];
  for (let x = 0; x < endX; x += 2) samples.push(x);
  samples.push(endX);
  const add: string[] = [];
  const del: string[] = [];
  const net: string[] = [];
  for (const [index, x] of samples.entries()) {
    const at = (x / endX) * end;
    const point = accumulation(edits, at, ramp);
    const command = index === 0 ? "M" : "L";
    add.push(`${command}${x.toFixed(1)} ${valueY(point.a, height, top).toFixed(1)}`);
    del.push(`${command}${x.toFixed(1)} ${valueY(point.r, height, top).toFixed(1)}`);
    net.push(`${command}${x.toFixed(1)} ${valueY(point.a - point.r, height, top).toFixed(1)}`);
  }
  return { add: add.join(""), del: del.join(""), net: net.join("") };
}

function areaPath(line: string, endX: number, height: number): string {
  return line ? `${line}L${endX.toFixed(1)} ${height}L0 ${height}Z` : "";
}

function Glyph(props: { file: string }): JSX.Element {
  const type = createMemo(() => typeOf(props.file));
  return (
    <svg
      class="ui-dtlc__glyph"
      data-type={type()}
      width="14"
      height="14"
      viewBox="0 0 12 12"
      fill="none"
      aria-hidden="true"
    >
      {type() === "folder" ? (
        <>
          <path
            d="M1.4 3.1c0-.72.58-1.3 1.3-1.3h1.72c.38 0 .73.19.94.5l.6.9h3.34c.72 0 1.3.58 1.3 1.3V6H1.4Z"
            fill="currentColor"
          />
          <path
            d="M1 6.95C.86 6.3 1.36 5.7 2.02 5.7h7.96c.66 0 1.16.6 1.02 1.25l-.5 2.4a1.3 1.3 0 0 1-1.27 1.05H2.77A1.3 1.3 0 0 1 1.5 9.35Z"
            fill="currentColor"
            opacity="0.45"
          />
        </>
      ) : (
        <>
          <path
            d="M3.3 1h3.9L10 3.8v6.4c0 .72-.58 1.3-1.3 1.3H3.3c-.72 0-1.3-.58-1.3-1.3V2.3C2 1.58 2.58 1 3.3 1Z"
            fill="currentColor"
            opacity="0.45"
          />
          <path d="M7.2 1v1.8c0 .55.45 1 1 1H10Z" fill="currentColor" />
          {type() === "sheet" ? (
            <>
              <rect x="3.4" y="5.6" width="2.3" height="1.6" rx="0.4" fill="currentColor" />
              <rect x="6.3" y="5.6" width="2.3" height="1.6" rx="0.4" fill="currentColor" />
              <rect x="3.4" y="7.8" width="2.3" height="1.6" rx="0.4" fill="currentColor" />
              <rect x="6.3" y="7.8" width="2.3" height="1.6" rx="0.4" fill="currentColor" />
            </>
          ) : (
            <path
              d="M4 6.6h4M4 8.6h2.6"
              stroke="currentColor"
              stroke-width="1.1"
              stroke-linecap="round"
            />
          )}
        </>
      )}
    </svg>
  );
}

export function DiffTimeline(props: DiffTimelineProps): JSX.Element {
  const uid = createUniqueId().replace(/[^a-zA-Z0-9_-]/g, "");
  let chartRef: HTMLDivElement | undefined;
  let scrollRef: HTMLDivElement | undefined;
  const [size, setSize] = createSignal({ w: 0, h: 0 });
  const [hoverIndex, setHoverIndex] = createSignal<number | null>(null);
  const [hoverFile, setHoverFile] = createSignal<string | null>(null);

  const live = (): boolean => (props.live === undefined ? false : props.live);
  const maxRows = (): number => (props.maxRows === undefined ? 7 : props.maxRows);

  const sorted = createMemo(() => props.edits.toSorted((left, right) => left.at - right.at));
  const lastAt = createMemo(() => (sorted().length > 0 ? sorted()[sorted().length - 1]!.at : 0));
  const cutoff = createMemo(() => props.elapsed ?? lastAt());
  const visible = createMemo(() => sorted().filter((edit) => edit.at <= cutoff()));
  const span = createMemo(
    () => props.duration ?? Math.max(60, Math.ceil((lastAt() * 1.04 + 1) / 60) * 60),
  );
  const ramp = createMemo(() => span() * 0.03);

  const scale = createMemo(() => {
    let added = 0;
    let removed = 0;
    for (const edit of sorted()) {
      added += edit.added;
      removed += edit.removed;
    }
    return scaleOf(Math.max(added, removed));
  });
  const top = (): number => scale().step * scale().rows;
  const scaleValues = createMemo(() =>
    Array.from({ length: scale().rows + 1 }, (_, index) => scale().rows - index),
  );

  const fileOrder = createMemo(() => [...new Set(sorted().map((edit) => edit.file))]);
  const filePeak = createMemo(() => {
    const totals = new Map<string, number>();
    for (const edit of sorted()) {
      totals.set(edit.file, (totals.get(edit.file) ?? 0) + edit.added + edit.removed);
    }
    return Math.max(1, ...totals.values());
  });

  const counts = createMemo(() => {
    const totals = new Map<string, [number, number]>();
    for (const edit of sorted()) {
      const current = totals.get(edit.file) ?? [0, 0];
      totals.set(edit.file, [current[0] + edit.added, current[1] + edit.removed]);
    }
    const widthOf = (format: (value: number, prefix: string) => string) =>
      Math.max(
        MIN_COUNT_CH,
        ...Array.from(totals.values(), ([added, removed]) =>
          added + removed === 0 ? 6 : format(added, "+").length + format(removed, "−").length + 1,
        ),
      );
    return { full: widthOf(fullCount), brief: widthOf(briefCount) };
  });

  const totals = createMemo(() => {
    let added = 0;
    let removed = 0;
    for (const edit of visible()) {
      added += edit.added;
      removed += edit.removed;
    }
    return { added, removed, files: new Set(visible().map((edit) => edit.file)).size };
  });

  const endTime = createMemo(() => clamp(cutoff(), 0, span()));
  const endX = createMemo(() => (size().w > 0 ? (endTime() / span()) * size().w : 0));
  const paths = createMemo(() =>
    chartPaths({
      edits: visible(),
      end: endTime(),
      endX: endX(),
      ramp: ramp(),
      height: size().h,
      top: top(),
    }),
  );
  const finalPoint = createMemo(() => accumulation(visible(), endTime(), ramp()));

  const active = (): number | null => {
    const index = hoverIndex();
    return index !== null && index < visible().length ? index : null;
  };
  const activeEdit = createMemo(() => {
    const at = active();
    return at === null ? undefined : visible()[at]!;
  });
  const activeAt = (): number => {
    const edit = activeEdit();
    return edit ? Math.min(edit.at + ramp(), endTime()) : 0;
  };
  const activePoint = createMemo(() =>
    activeEdit() ? accumulation(visible(), activeAt(), ramp()) : undefined,
  );
  const activeX = (): number => (activeEdit() ? (activeAt() / span()) * size().w : 0);
  const tipLeft = (): number => {
    if (!activeEdit()) return 0;
    return clamp(
      activeX() > size().w / 2 ? activeX() - 14 - TIP_WIDTH : activeX() + 14,
      -36,
      Math.max(-36, size().w - TIP_WIDTH),
    );
  };

  const liveEdit = createMemo(() => {
    const items = visible();
    return live() && items.length > 0 ? items[items.length - 1] : undefined;
  });
  const currentFile = (): number => {
    const edit = liveEdit();
    return edit ? fileOrder().indexOf(edit.file) : -1;
  };
  const currentPath = createMemo(() => {
    const edit = liveEdit();
    return edit ? splitPath(edit.file) : null;
  });

  const ticks = createMemo(() => {
    const step = tickStep(span());
    return Array.from({ length: Math.floor(span() / step) + 1 }, (_, index) => index * step);
  });

  const net = (): number => totals().added - totals().removed;
  const rows = (): number => Math.max(1, Math.min(fileOrder().length, maxRows()));
  const more = (): boolean => fileOrder().length > maxRows();

  const mark = createMemo(() => markBits(props.agent.id));

  const pins = createMemo(() => {
    const file = hoverFile();
    return file === null ? [] : visible().filter((edit) => edit.file === file);
  });

  const fileRows = createMemo(() =>
    fileOrder().map((file) => {
      const own = visible().filter((edit) => edit.file === file);
      let added = 0;
      let removed = 0;
      for (const edit of own) {
        added += edit.added;
        removed += edit.removed;
      }
      const { dir, name } = splitPath(file);
      const activeFile = activeEdit()?.file;
      return {
        file,
        own,
        added,
        removed,
        dir,
        name,
        empty: own.length === 0,
        on: activeFile === file || hoverFile() === file,
        now: liveEdit()?.file === file,
      };
    }),
  );

  onSettled(() => {
    const node = chartRef;
    if (!node) return undefined;
    const measure = () => setSize({ w: node.clientWidth, h: node.clientHeight });
    measure();
    if (typeof ResizeObserver !== "function") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  });

  createEffect(
    () => [currentFile()] as const,
    ([index]) => {
      const node = scrollRef;
      if (!node || index < 0 || node.scrollHeight <= node.clientHeight) return undefined;
      const rowHeight = node.querySelector("li")?.offsetHeight ?? 30;
      const rowTop = index * rowHeight;
      if (rowTop < node.scrollTop || rowTop + rowHeight > node.scrollTop + node.clientHeight) {
        const reduced = globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches;
        node.scrollTo({
          top: rowTop - node.clientHeight / 2 + rowHeight / 2,
          behavior: reduced ? "auto" : "smooth",
        });
      }
      return undefined;
    },
  );

  function nearest(clientX: number, rect: DOMRect): number | null {
    const items = visible();
    if (items.length === 0) return null;
    const time = ((clientX - rect.left) / rect.width) * span();
    let best = 0;
    let distance = Number.POSITIVE_INFINITY;
    items.forEach((edit, index) => {
      const gap = Math.abs(edit.at - time);
      if (gap < distance) {
        distance = gap;
        best = index;
      }
    });
    return best;
  }

  function point(event: PointerEvent & { currentTarget: HTMLDivElement }): void {
    const rect = chartRef?.getBoundingClientRect();
    if (rect) setHoverIndex(nearest(event.clientX, rect));
  }

  function key(event: KeyboardEvent & { currentTarget: HTMLDivElement }): void {
    const items = visible();
    if (items.length === 0 && event.key !== "Escape") return;
    const total = items.length;
    const from = active() ?? total;
    const next =
      event.key === "ArrowRight"
        ? Math.min(total - 1, active() === null ? total - 1 : from + 1)
        : event.key === "ArrowLeft"
          ? Math.max(0, from - 1)
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? total - 1
              : event.key === "Escape"
                ? null
                : undefined;
    if (next !== undefined) {
      event.preventDefault();
      setHoverIndex(next);
    }
  }

  function focus(event: FocusEvent & { currentTarget: HTMLDivElement }): void {
    if (event.currentTarget.matches(":focus-visible") && visible().length > 0) {
      setHoverIndex(visible().length - 1);
    }
  }

  return (
    <section class={cn("ui-dtlc", props.className)} data-live={live() ? "" : undefined}>
      <header class="ui-dtlc__head">
        <span class="ui-dtlc__tile">
          <span class="ui-dtlc__mark" data-busy={live() ? "" : undefined} aria-hidden="true">
            <For each={mark()}>
              {(on, cell) => (
                <i
                  data-on={on ? "" : undefined}
                  style={{ "animation-delay": `${MARK_DELAYS[cell()]}ms` }}
                />
              )}
            </For>
          </span>
        </span>
        <div class="ui-dtlc__heading">
          <h3
            class="ui-dtlc__title"
            title={props.context ? `${props.agent.name} · ${props.context}` : props.agent.name}
          >
            <span class="ui-dtlc__name">{props.agent.name}</span>
            {props.context ? <span class="ui-dtlc__context"> · {props.context}</span> : null}
          </h3>
          <p class="ui-dtlc__status" aria-live="polite">
            {currentPath() ? (
              <>
                <span class="ui-dtlc__editing">Editing</span>
                <span class="ui-dtlc__dir">{currentPath()!.dir}</span>
                <span class="ui-dtlc__file">{currentPath()!.name}</span>
              </>
            ) : visible().length > 0 ? (
              `Done · ${visible().length} ${visible().length === 1 ? "edit" : "edits"} in ${clock(cutoff())}`
            ) : live() ? (
              "Waiting for the first edit…"
            ) : (
              "No edits"
            )}
          </p>
        </div>
        <p class="ui-dtlc__totals">
          <span class="ui-dtlc__add">{fullCount(totals().added, "+")}</span>
          <span class="ui-dtlc__del">{fullCount(totals().removed, "−")}</span>
          <span class="ui-dtlc__across">
            across {totals().files} {totals().files === 1 ? "file" : "files"}
          </span>
        </p>
      </header>
      <div class="ui-dtlc__body">
        <div class="ui-dtlc__scale" aria-hidden="true">
          <For each={scaleValues()}>
            {(value) => (
              <span style={{ top: `${((scale().rows - value) / scale().rows) * 100}%` }}>
                {top() >= 10_000
                  ? axisCount(value * scale().step, true)
                  : axisCount(value * scale().step, false)}
              </span>
            )}
          </For>
        </div>
        <div
          class="ui-dtlc__main"
          tabindex={0}
          role="group"
          aria-label={`${props.agent.name} – lines added and removed over time; use the arrow keys to step through the edits`}
          aria-describedby={`${uid}-tip`}
          data-hover={activeEdit() ? "" : undefined}
          onPointerMove={point}
          onPointerDown={point}
          onPointerLeave={() => setHoverIndex(null)}
          onFocusIn={focus}
          onFocusOut={() => setHoverIndex(null)}
          onKeyDown={key}
        >
          <div
            class="ui-dtlc__chart"
            ref={(element) => {
              chartRef = element;
            }}
          >
            <svg class="ui-dtlc__svg" width={size().w} height={size().h} aria-hidden="true">
              <defs>
                <linearGradient id={`${uid}-add`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" class="ui-dtlc__stop-add" />
                  <stop offset="1" class="ui-dtlc__stop-add" stop-opacity="0" />
                </linearGradient>
                <linearGradient id={`${uid}-del`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" class="ui-dtlc__stop-del" />
                  <stop offset="1" class="ui-dtlc__stop-del" stop-opacity="0" />
                </linearGradient>
              </defs>
              <For each={scaleValues().filter((value) => value > 0)}>
                {(value) => {
                  const y = Math.round(valueY(value * scale().step, size().h, top())) + 0.5;
                  return <line class="ui-dtlc__grid" x1="0" x2={size().w} y1={y} y2={y} />;
                }}
              </For>
              <line
                class="ui-dtlc__base"
                x1="0"
                x2={size().w}
                y1={size().h - 0.5}
                y2={size().h - 0.5}
              />
              <path d={areaPath(paths().add, endX(), size().h)} fill={`url(#${uid}-add)`} />
              <path d={areaPath(paths().del, endX(), size().h)} fill={`url(#${uid}-del)`} />
              <path class="ui-dtlc__line" data-kind="net" d={paths().net} />
              <path class="ui-dtlc__line" data-kind="del" d={paths().del} />
              <path class="ui-dtlc__line" data-kind="add" d={paths().add} />
              <Show when={live() && visible().length > 0}>
                <line class="ui-dtlc__now" x1={endX()} x2={endX()} y1="0" y2={size().h} />
              </Show>
            </svg>
            <Show when={visible().length > 0 && size().w > 0 && !activeEdit()}>
              <span
                class="ui-dtlc__dot"
                data-kind="net"
                style={{
                  left: `${endX()}px`,
                  top: `${valueY(finalPoint().a - finalPoint().r, size().h, top())}px`,
                }}
                aria-hidden="true"
              />
              <span
                class="ui-dtlc__dot"
                data-kind="del"
                data-glow={live() ? "" : undefined}
                style={{ left: `${endX()}px`, top: `${valueY(finalPoint().r, size().h, top())}px` }}
                aria-hidden="true"
              />
              <span
                class="ui-dtlc__dot"
                data-kind="add"
                data-glow={live() ? "" : undefined}
                style={{ left: `${endX()}px`, top: `${valueY(finalPoint().a, size().h, top())}px` }}
                aria-hidden="true"
              />
            </Show>
            <Show when={visible().length === 0 && live()}>
              <span
                class="ui-dtlc__dot"
                data-kind="wait"
                data-glow=""
                style={{ left: "0px", top: `${size().h}px` }}
                aria-hidden="true"
              />
            </Show>
            <Show when={hoverFile() !== null}>
              <For each={pins()}>
                {(edit) => (
                  <span
                    class="ui-dtlc__pin"
                    data-kind={pieceKind(edit)}
                    style={{ left: `${(edit.at / span()) * size().w}px` }}
                    aria-hidden="true"
                  />
                )}
              </For>
            </Show>
            <Show when={activeEdit()}>
              {(_edit) => (
                <>
                  <span
                    class="ui-dtlc__dot"
                    data-kind="del"
                    style={{
                      left: `${activeX()}px`,
                      top: `${valueY(activePoint()!.r, size().h, top())}px`,
                    }}
                    aria-hidden="true"
                  />
                  <span
                    class="ui-dtlc__dot"
                    data-kind="add"
                    style={{
                      left: `${activeX()}px`,
                      top: `${valueY(activePoint()!.a, size().h, top())}px`,
                    }}
                    aria-hidden="true"
                  />
                </>
              )}
            </Show>
          </div>
          <div class="ui-dtlc__axis" aria-hidden="true">
            <For each={ticks()}>
              {(tick) => (
                <span
                  style={{ left: `${(clamp(tick, 0, span()) / span()) * 100}%` }}
                  data-edge={tick === 0 ? "start" : tick >= span() ? "end" : undefined}
                >
                  {clock(tick)}
                </span>
              )}
            </For>
          </div>
          <Show when={activeEdit()}>
            <span class="ui-dtlc__guide" style={{ left: `${activeX()}px` }} aria-hidden="true" />
          </Show>
          <div
            id={`${uid}-tip`}
            class="ui-dtlc__tip"
            data-open={activeEdit() ? "" : undefined}
            style={{ left: `${tipLeft()}px` }}
            role="status"
            aria-live="polite"
          >
            <Show when={activeEdit()}>
              {(edit) => (
                <>
                  <p class="ui-dtlc__tip-head">
                    <span class="ui-dtlc__tip-path">
                      <span class="ui-dtlc__dir">{splitPath(edit().file).dir}</span>
                      <span class="ui-dtlc__file">{splitPath(edit().file).name}</span>
                    </span>
                    <span class="ui-dtlc__tip-time">{clock(edit().at)}</span>
                  </p>
                  <dl class="ui-dtlc__tip-rows">
                    <div data-kind="add">
                      <dt>Added</dt>
                      <dd>
                        <b>{Math.round(activePoint()!.a).toLocaleString("en-US")}</b>
                        <span>{fullCount(edit().added, "+")}</span>
                      </dd>
                    </div>
                    <div data-kind="del">
                      <dt>Removed</dt>
                      <dd>
                        <b>{Math.round(activePoint()!.r).toLocaleString("en-US")}</b>
                        <span>{fullCount(edit().removed, "−")}</span>
                      </dd>
                    </div>
                  </dl>
                  {edit().added + edit().removed === 0 ? (
                    <p class="ui-dtlc__tip-note">Binary file changed</p>
                  ) : edit().diff && edit().diff!.length > 0 ? (
                    <pre class="ui-dtlc__diff" aria-label="Changed lines">
                      <For each={edit().diff!.slice(0, 4)}>
                        {(line) => (
                          <code data-kind={line.kind}>
                            <span aria-hidden="true">
                              {line.kind === "add" ? "+" : line.kind === "del" ? "−" : " "}
                            </span>
                            {line.text}
                          </code>
                        )}
                      </For>
                    </pre>
                  ) : null}
                </>
              )}
            </Show>
          </div>
        </div>
      </div>
      <div
        class="ui-dtlc__files"
        data-hover={activeEdit() || hoverFile() ? "" : undefined}
        style={withVars({
          "--ui-dtlc-rows": String(rows()),
          "--ui-dtlc-count": `${counts().full}ch`,
          "--ui-dtlc-count-brief": `${counts().brief}ch`,
        })}
      >
        <div
          class="ui-dtlc__scroll"
          ref={(element) => {
            scrollRef = element;
          }}
          data-more={more() ? "" : undefined}
          tabindex={more() ? 0 : undefined}
          role={more() ? "region" : undefined}
          aria-label={more() ? `Files, ${fileOrder().length}` : undefined}
        >
          <Show when={currentFile() >= 0}>
            <span
              class="ui-dtlc__current"
              style={{ transform: `translateY(${currentFile() * 100}%)` }}
              aria-hidden="true"
            />
          </Show>
          <Show when={fileOrder().length === 0}>
            <p class="ui-dtlc__none">
              {live() ? "Files show up here as the agent edits them" : "No files changed"}
            </p>
          </Show>
          <ul aria-label="Files">
            <For each={fileRows()} keyed={(row) => row.file}>
              {(row) => (
                <Show when={!row().empty} fallback={<li class="ui-dtlc__row" aria-hidden="true" />}>
                  <li
                    class="ui-dtlc__row"
                    data-in=""
                    data-on={row().on ? "" : undefined}
                    data-now={row().now ? "" : undefined}
                    onPointerEnter={() => setHoverFile(row().file)}
                    onPointerLeave={() => setHoverFile(null)}
                  >
                    <Glyph file={row().file} />
                    <span class="ui-dtlc__path" title={row().file}>
                      <span class="ui-dtlc__dir">{row().dir}</span>
                      <span class="ui-dtlc__file">{row().name}</span>
                    </span>
                    <span class="ui-dtlc__track" aria-hidden="true">
                      <span
                        class="ui-dtlc__bar"
                        style={{
                          width: `${(Math.max(row().added + row().removed, 1) / filePeak()) * 100}%`,
                        }}
                      >
                        <For each={row().own}>
                          {(edit) => (
                            <>
                              {edit.added + edit.removed === 0 ? (
                                <i
                                  class="ui-dtlc__piece"
                                  data-kind="bin"
                                  data-on={activeEdit() === edit ? "" : undefined}
                                  style={{ "flex-grow": 0 }}
                                />
                              ) : (
                                <span
                                  class="ui-dtlc__edit"
                                  data-on={activeEdit() === edit ? "" : undefined}
                                  style={{ "flex-grow": edit.added + edit.removed }}
                                >
                                  {edit.added > 0 ? (
                                    <i
                                      class="ui-dtlc__piece"
                                      data-kind="add"
                                      style={{ "flex-grow": edit.added }}
                                    />
                                  ) : null}
                                  {edit.removed > 0 ? (
                                    <i
                                      class="ui-dtlc__piece"
                                      data-kind="del"
                                      style={{ "flex-grow": edit.removed }}
                                    />
                                  ) : null}
                                </span>
                              )}
                            </>
                          )}
                        </For>
                      </span>
                    </span>
                    <span class="ui-dtlc__count">
                      {row().added + row().removed === 0 ? (
                        <span class="ui-dtlc__bin">binary</span>
                      ) : (
                        <>
                          <span data-kind="add" data-zero={row().added ? undefined : ""}>
                            <span class="ui-dtlc__full">{fullCount(row().added, "+")}</span>
                            <span class="ui-dtlc__brief">{briefCount(row().added, "+")}</span>
                          </span>
                          <span data-kind="del" data-zero={row().removed ? undefined : ""}>
                            <span class="ui-dtlc__full">{fullCount(row().removed, "−")}</span>
                            <span class="ui-dtlc__brief">{briefCount(row().removed, "−")}</span>
                          </span>
                        </>
                      )}
                    </span>
                  </li>
                </Show>
              )}
            </For>
          </ul>
        </div>
      </div>
      <footer class="ui-dtlc__foot">
        <span class="ui-dtlc__key" data-kind="add">
          Added
        </span>
        <span class="ui-dtlc__key" data-kind="del">
          Removed
        </span>
        <span class="ui-dtlc__key" data-kind="net">
          Net <b>{net() >= 0 ? fullCount(net(), "+") : fullCount(-net(), "−")}</b>
        </span>
      </footer>
    </section>
  );
}
