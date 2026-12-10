"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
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

function Glyph({ file }: { file: string }) {
  const type = typeOf(file);
  return (
    <svg
      className="ui-dtlc__glyph"
      data-type={type}
      width="14"
      height="14"
      viewBox="0 0 12 12"
      fill="none"
      aria-hidden="true"
    >
      {type === "folder" ? (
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
          {type === "sheet" ? (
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
              strokeWidth="1.1"
              strokeLinecap="round"
            />
          )}
        </>
      )}
    </svg>
  );
}

export function DiffTimeline({
  agent,
  context,
  edits,
  elapsed,
  live = false,
  duration,
  maxRows = 7,
  className,
}: DiffTimelineProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const chartRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [hoverFile, setHoverFile] = useState<string | null>(null);

  const sorted = useMemo(() => edits.toSorted((left, right) => left.at - right.at), [edits]);
  const lastAt = sorted.length > 0 ? sorted[sorted.length - 1]!.at : 0;
  const cutoff = elapsed ?? lastAt;
  const visible = useMemo(() => sorted.filter((edit) => edit.at <= cutoff), [sorted, cutoff]);
  const span = duration ?? Math.max(60, Math.ceil((lastAt * 1.04 + 1) / 60) * 60);
  const ramp = span * 0.03;

  const scale = useMemo(() => {
    let added = 0;
    let removed = 0;
    for (const edit of sorted) {
      added += edit.added;
      removed += edit.removed;
    }
    return scaleOf(Math.max(added, removed));
  }, [sorted]);
  const top = scale.step * scale.rows;
  const scaleValues = Array.from({ length: scale.rows + 1 }, (_, index) => scale.rows - index);

  const fileOrder = useMemo(() => [...new Set(sorted.map((edit) => edit.file))], [sorted]);
  const filePeak = useMemo(() => {
    const totals = new Map<string, number>();
    for (const edit of sorted) {
      totals.set(edit.file, (totals.get(edit.file) ?? 0) + edit.added + edit.removed);
    }
    return Math.max(1, ...totals.values());
  }, [sorted]);

  const counts = useMemo(() => {
    const totals = new Map<string, [number, number]>();
    for (const edit of sorted) {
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
  }, [sorted]);

  const totals = useMemo(() => {
    let added = 0;
    let removed = 0;
    for (const edit of visible) {
      added += edit.added;
      removed += edit.removed;
    }
    return { added, removed, files: new Set(visible.map((edit) => edit.file)).size };
  }, [visible]);

  const endTime = clamp(cutoff, 0, span);
  const endX = size.w > 0 ? (endTime / span) * size.w : 0;
  const paths = useMemo(
    () =>
      chartPaths({
        edits: visible,
        end: endTime,
        endX,
        ramp,
        height: size.h,
        top,
      }),
    [visible, endTime, endX, ramp, size.h, top],
  );
  const finalPoint = accumulation(visible, endTime, ramp);

  const active = hoverIndex !== null && hoverIndex < visible.length ? hoverIndex : null;
  const activeEdit = active === null ? null : visible[active]!;
  const activeAt = activeEdit ? Math.min(activeEdit.at + ramp, endTime) : 0;
  const activePoint = activeEdit ? accumulation(visible, activeAt, ramp) : null;
  const activeX = activeEdit ? (activeAt / span) * size.w : 0;
  const tipLeft = activeEdit
    ? clamp(
        activeX > size.w / 2 ? activeX - 14 - TIP_WIDTH : activeX + 14,
        -36,
        Math.max(-36, size.w - TIP_WIDTH),
      )
    : 0;

  const liveEdit = live ? visible[visible.length - 1] : undefined;
  const currentFile = liveEdit ? fileOrder.indexOf(liveEdit.file) : -1;
  const currentPath = liveEdit ? splitPath(liveEdit.file) : null;

  const ticks = useMemo(() => {
    const step = tickStep(span);
    return Array.from({ length: Math.floor(span / step) + 1 }, (_, index) => index * step);
  }, [span]);

  const net = totals.added - totals.removed;
  const rows = Math.max(1, Math.min(fileOrder.length, maxRows));
  const more = fileOrder.length > maxRows;

  useLayoutEffect(() => {
    const node = chartRef.current;
    if (!node) return undefined;
    const measure = () => setSize({ w: node.clientWidth, h: node.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node || currentFile < 0 || node.scrollHeight <= node.clientHeight) return;
    const rowHeight = node.querySelector("li")?.offsetHeight ?? 30;
    const rowTop = currentFile * rowHeight;
    if (rowTop < node.scrollTop || rowTop + rowHeight > node.scrollTop + node.clientHeight) {
      const reduced = globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches;
      node.scrollTo({
        top: rowTop - node.clientHeight / 2 + rowHeight / 2,
        behavior: reduced ? "auto" : "smooth",
      });
    }
  }, [currentFile]);

  function nearest(clientX: number, rect: DOMRect): number | null {
    if (visible.length === 0) return null;
    const time = ((clientX - rect.left) / rect.width) * span;
    let best = 0;
    let distance = Number.POSITIVE_INFINITY;
    visible.forEach((edit, index) => {
      const gap = Math.abs(edit.at - time);
      if (gap < distance) {
        distance = gap;
        best = index;
      }
    });
    return best;
  }

  function point(event: PointerEvent<HTMLDivElement>) {
    const rect = chartRef.current?.getBoundingClientRect();
    if (rect) setHoverIndex(nearest(event.clientX, rect));
  }

  function key(event: KeyboardEvent<HTMLDivElement>) {
    if (visible.length === 0 && event.key !== "Escape") return;
    const total = visible.length;
    const from = active ?? total;
    const next =
      event.key === "ArrowRight"
        ? Math.min(total - 1, active === null ? total - 1 : from + 1)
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

  function focus(event: FocusEvent<HTMLDivElement>) {
    if (event.currentTarget.matches(":focus-visible") && visible.length > 0) {
      setHoverIndex(visible.length - 1);
    }
  }

  const mark = markBits(agent.id);

  return (
    <section className={cn("ui-dtlc", className)} data-live={live ? "" : undefined}>
      <header className="ui-dtlc__head">
        <span className="ui-dtlc__tile">
          <span className="ui-dtlc__mark" data-busy={live ? "" : undefined} aria-hidden="true">
            {mark.map((on, cell) => (
              <i
                key={`${cell % 3}-${Math.floor(cell / 3)}`}
                data-on={on ? "" : undefined}
                style={{ animationDelay: `${MARK_DELAYS[cell]}ms` }}
              />
            ))}
          </span>
        </span>
        <div className="ui-dtlc__heading">
          <h3
            className="ui-dtlc__title"
            title={context ? `${agent.name} · ${context}` : agent.name}
          >
            <span className="ui-dtlc__name">{agent.name}</span>
            {context ? <span className="ui-dtlc__context"> · {context}</span> : null}
          </h3>
          <p className="ui-dtlc__status" aria-live="polite">
            {currentPath ? (
              <>
                <span className="ui-dtlc__editing">Editing</span>
                <span className="ui-dtlc__dir">{currentPath.dir}</span>
                <span className="ui-dtlc__file">{currentPath.name}</span>
              </>
            ) : visible.length > 0 ? (
              `Done · ${visible.length} ${visible.length === 1 ? "edit" : "edits"} in ${clock(cutoff)}`
            ) : live ? (
              "Waiting for the first edit…"
            ) : (
              "No edits"
            )}
          </p>
        </div>
        <p className="ui-dtlc__totals">
          <span className="ui-dtlc__add">{fullCount(totals.added, "+")}</span>
          <span className="ui-dtlc__del">{fullCount(totals.removed, "−")}</span>
          <span className="ui-dtlc__across">
            across {totals.files} {totals.files === 1 ? "file" : "files"}
          </span>
        </p>
      </header>
      <div className="ui-dtlc__body">
        <div className="ui-dtlc__scale" aria-hidden="true">
          {scaleValues.map((value) => (
            <span key={value} style={{ top: `${((scale.rows - value) / scale.rows) * 100}%` }}>
              {top >= 10_000
                ? axisCount(value * scale.step, true)
                : axisCount(value * scale.step, false)}
            </span>
          ))}
        </div>
        <div
          className="ui-dtlc__main"
          tabIndex={0}
          role="group"
          aria-label={`${agent.name} – lines added and removed over time; use the arrow keys to step through the edits`}
          aria-describedby={`${uid}-tip`}
          data-hover={activeEdit ? "" : undefined}
          onPointerMove={point}
          onPointerDown={point}
          onPointerLeave={() => setHoverIndex(null)}
          onFocus={focus}
          onBlur={() => setHoverIndex(null)}
          onKeyDown={key}
        >
          <div className="ui-dtlc__chart" ref={chartRef}>
            <svg className="ui-dtlc__svg" width={size.w} height={size.h} aria-hidden="true">
              <defs>
                <linearGradient id={`${uid}-add`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" className="ui-dtlc__stop-add" />
                  <stop offset="1" className="ui-dtlc__stop-add" stopOpacity="0" />
                </linearGradient>
                <linearGradient id={`${uid}-del`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" className="ui-dtlc__stop-del" />
                  <stop offset="1" className="ui-dtlc__stop-del" stopOpacity="0" />
                </linearGradient>
              </defs>
              {scaleValues
                .filter((value) => value > 0)
                .map((value) => {
                  const y = Math.round(valueY(value * scale.step, size.h, top)) + 0.5;
                  return (
                    <line key={value} className="ui-dtlc__grid" x1="0" x2={size.w} y1={y} y2={y} />
                  );
                })}
              <line
                className="ui-dtlc__base"
                x1="0"
                x2={size.w}
                y1={size.h - 0.5}
                y2={size.h - 0.5}
              />
              <path d={areaPath(paths.add, endX, size.h)} fill={`url(#${uid}-add)`} />
              <path d={areaPath(paths.del, endX, size.h)} fill={`url(#${uid}-del)`} />
              <path className="ui-dtlc__line" data-kind="net" d={paths.net} />
              <path className="ui-dtlc__line" data-kind="del" d={paths.del} />
              <path className="ui-dtlc__line" data-kind="add" d={paths.add} />
              {live && visible.length > 0 ? (
                <line className="ui-dtlc__now" x1={endX} x2={endX} y1="0" y2={size.h} />
              ) : null}
            </svg>
            {visible.length > 0 && size.w > 0 && !activeEdit ? (
              <>
                <span
                  className="ui-dtlc__dot"
                  data-kind="net"
                  style={{
                    left: endX,
                    top: valueY(finalPoint.a - finalPoint.r, size.h, top),
                  }}
                  aria-hidden="true"
                />
                <span
                  className="ui-dtlc__dot"
                  data-kind="del"
                  data-glow={live ? "" : undefined}
                  style={{ left: endX, top: valueY(finalPoint.r, size.h, top) }}
                  aria-hidden="true"
                />
                <span
                  className="ui-dtlc__dot"
                  data-kind="add"
                  data-glow={live ? "" : undefined}
                  style={{ left: endX, top: valueY(finalPoint.a, size.h, top) }}
                  aria-hidden="true"
                />
              </>
            ) : null}
            {visible.length === 0 && live ? (
              <span
                className="ui-dtlc__dot"
                data-kind="wait"
                data-glow=""
                style={{ left: 0, top: size.h }}
                aria-hidden="true"
              />
            ) : null}
            {hoverFile
              ? visible
                  .filter((edit) => edit.file === hoverFile)
                  .map((edit) => (
                    <span
                      key={`${edit.file}-${edit.at}`}
                      className="ui-dtlc__pin"
                      data-kind={pieceKind(edit)}
                      style={{ left: (edit.at / span) * size.w }}
                      aria-hidden="true"
                    />
                  ))
              : null}
            {activeEdit && activePoint ? (
              <>
                <span
                  className="ui-dtlc__dot"
                  data-kind="del"
                  style={{ left: activeX, top: valueY(activePoint.r, size.h, top) }}
                  aria-hidden="true"
                />
                <span
                  className="ui-dtlc__dot"
                  data-kind="add"
                  style={{ left: activeX, top: valueY(activePoint.a, size.h, top) }}
                  aria-hidden="true"
                />
              </>
            ) : null}
          </div>
          <div className="ui-dtlc__axis" aria-hidden="true">
            {ticks.map((tick) => (
              <span
                key={tick}
                style={{ left: `${(clamp(tick, 0, span) / span) * 100}%` }}
                data-edge={tick === 0 ? "start" : tick >= span ? "end" : undefined}
              >
                {clock(tick)}
              </span>
            ))}
          </div>
          {activeEdit ? (
            <span className="ui-dtlc__guide" style={{ left: activeX }} aria-hidden="true" />
          ) : null}
          <div
            id={`${uid}-tip`}
            className="ui-dtlc__tip"
            data-open={activeEdit ? "" : undefined}
            style={{ left: tipLeft }}
            role="status"
            aria-live="polite"
          >
            {activeEdit && activePoint ? (
              <>
                <p className="ui-dtlc__tip-head">
                  <span className="ui-dtlc__tip-path">
                    <span className="ui-dtlc__dir">{splitPath(activeEdit.file).dir}</span>
                    <span className="ui-dtlc__file">{splitPath(activeEdit.file).name}</span>
                  </span>
                  <span className="ui-dtlc__tip-time">{clock(activeEdit.at)}</span>
                </p>
                <dl className="ui-dtlc__tip-rows">
                  <div data-kind="add">
                    <dt>Added</dt>
                    <dd>
                      <b>{Math.round(activePoint.a).toLocaleString("en-US")}</b>
                      <span>{fullCount(activeEdit.added, "+")}</span>
                    </dd>
                  </div>
                  <div data-kind="del">
                    <dt>Removed</dt>
                    <dd>
                      <b>{Math.round(activePoint.r).toLocaleString("en-US")}</b>
                      <span>{fullCount(activeEdit.removed, "−")}</span>
                    </dd>
                  </div>
                </dl>
                {activeEdit.added + activeEdit.removed === 0 ? (
                  <p className="ui-dtlc__tip-note">Binary file changed</p>
                ) : activeEdit.diff && activeEdit.diff.length > 0 ? (
                  <pre className="ui-dtlc__diff" aria-label="Changed lines">
                    {activeEdit.diff.slice(0, 4).map((line, index) => (
                      <code
                        // A fixed four-line excerpt whose rows never reorder.
                        // eslint-disable-next-line react/no-array-index-key
                        key={index}
                        data-kind={line.kind}
                      >
                        <span aria-hidden="true">
                          {line.kind === "add" ? "+" : line.kind === "del" ? "−" : " "}
                        </span>
                        {line.text}
                      </code>
                    ))}
                  </pre>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      </div>
      <div
        className="ui-dtlc__files"
        data-hover={activeEdit || hoverFile ? "" : undefined}
        style={withVars({
          "--ui-dtlc-rows": String(rows),
          "--ui-dtlc-count": `${counts.full}ch`,
          "--ui-dtlc-count-brief": `${counts.brief}ch`,
        })}
      >
        <div
          className="ui-dtlc__scroll"
          ref={scrollRef}
          data-more={more ? "" : undefined}
          tabIndex={more ? 0 : undefined}
          role={more ? "region" : undefined}
          aria-label={more ? `Files, ${fileOrder.length}` : undefined}
        >
          {currentFile >= 0 ? (
            <span
              className="ui-dtlc__current"
              style={{ transform: `translateY(${currentFile * 100}%)` }}
              aria-hidden="true"
            />
          ) : null}
          {fileOrder.length === 0 ? (
            <p className="ui-dtlc__none">
              {live ? "Files show up here as the agent edits them" : "No files changed"}
            </p>
          ) : null}
          <ul aria-label="Files">
            {fileOrder.map((file) => {
              const own = visible.filter((edit) => edit.file === file);
              if (own.length === 0) {
                return <li key={file} className="ui-dtlc__row" aria-hidden="true" />;
              }
              let added = 0;
              let removed = 0;
              for (const edit of own) {
                added += edit.added;
                removed += edit.removed;
              }
              const { dir, name } = splitPath(file);
              const on = (activeEdit && activeEdit.file === file) || hoverFile === file;
              return (
                <li
                  key={file}
                  className="ui-dtlc__row"
                  data-in=""
                  data-on={on ? "" : undefined}
                  data-now={liveEdit?.file === file ? "" : undefined}
                  onPointerEnter={() => setHoverFile(file)}
                  onPointerLeave={() => setHoverFile(null)}
                >
                  <Glyph file={file} />
                  <span className="ui-dtlc__path" title={file}>
                    <span className="ui-dtlc__dir">{dir}</span>
                    <span className="ui-dtlc__file">{name}</span>
                  </span>
                  <span className="ui-dtlc__track" aria-hidden="true">
                    <span
                      className="ui-dtlc__bar"
                      style={{ width: `${(Math.max(added + removed, 1) / filePeak) * 100}%` }}
                    >
                      {own.map((edit) => {
                        const hit = activeEdit === edit ? "" : undefined;
                        if (edit.added + edit.removed === 0) {
                          return (
                            <i
                              key={`${edit.file}-${edit.at}`}
                              className="ui-dtlc__piece"
                              data-kind="bin"
                              data-on={hit}
                              style={{ flexGrow: 0 }}
                            />
                          );
                        }
                        return (
                          <span
                            key={`${edit.file}-${edit.at}`}
                            className="ui-dtlc__edit"
                            data-on={hit}
                            style={{ flexGrow: edit.added + edit.removed }}
                          >
                            {edit.added > 0 ? (
                              <i
                                className="ui-dtlc__piece"
                                data-kind="add"
                                style={{ flexGrow: edit.added }}
                              />
                            ) : null}
                            {edit.removed > 0 ? (
                              <i
                                className="ui-dtlc__piece"
                                data-kind="del"
                                style={{ flexGrow: edit.removed }}
                              />
                            ) : null}
                          </span>
                        );
                      })}
                    </span>
                  </span>
                  <span className="ui-dtlc__count">
                    {added + removed === 0 ? (
                      <span className="ui-dtlc__bin">binary</span>
                    ) : (
                      <>
                        <span data-kind="add" data-zero={added ? undefined : ""}>
                          <span className="ui-dtlc__full">{fullCount(added, "+")}</span>
                          <span className="ui-dtlc__brief">{briefCount(added, "+")}</span>
                        </span>
                        <span data-kind="del" data-zero={removed ? undefined : ""}>
                          <span className="ui-dtlc__full">{fullCount(removed, "−")}</span>
                          <span className="ui-dtlc__brief">{briefCount(removed, "−")}</span>
                        </span>
                      </>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <footer className="ui-dtlc__foot">
        <span className="ui-dtlc__key" data-kind="add">
          Added
        </span>
        <span className="ui-dtlc__key" data-kind="del">
          Removed
        </span>
        <span className="ui-dtlc__key" data-kind="net">
          Net <b>{net >= 0 ? fullCount(net, "+") : fullCount(-net, "−")}</b>
        </span>
      </footer>
    </section>
  );
}
