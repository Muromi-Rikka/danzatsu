import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  signal,
  viewChild,
} from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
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

interface ChartGeometry {
  edits: DiffEdit[];
  end: number;
  endX: number;
  ramp: number;
  height: number;
  top: number;
}

interface FileRow {
  file: string;
  dir: string;
  name: string;
  own: DiffEdit[];
  added: number;
  removed: number;
  width: number;
  on: boolean;
  now: boolean;
}

let nextId = 0;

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

@Component({
  selector: "dz-diff-timeline",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <section [attr.class]="rootClass()" [attr.data-live]="live() ? '' : null">
      <header class="ui-dtlc__head">
        <span class="ui-dtlc__tile">
          <span class="ui-dtlc__mark" [attr.data-busy]="live() ? '' : null" aria-hidden="true">
            @for (on of mark(); track $index) {
              <i [attr.data-on]="on ? '' : null" [attr.style]="cellStyle($index)"></i>
            }
          </span>
        </span>
        <div class="ui-dtlc__heading">
          <h3 class="ui-dtlc__title" [attr.title]="titleText()">
            <span class="ui-dtlc__name">{{ agent().name }}</span>
            @if (context()) {
              <span class="ui-dtlc__context"> · {{ context() }}</span>
            }
          </h3>
          <p class="ui-dtlc__status" aria-live="polite">
            @if (currentPath(); as path) {
              <span class="ui-dtlc__editing">Editing</span>
              <span class="ui-dtlc__dir">{{ path.dir }}</span>
              <span class="ui-dtlc__file">{{ path.name }}</span>
            } @else if (visible().length > 0) {
              {{ "Done · " + visible().length + " " + editWord() + " in " + clock(cutoff()) }}
            } @else if (live()) {
              Waiting for the first edit…
            } @else {
              No edits
            }
          </p>
        </div>
        <p class="ui-dtlc__totals">
          <span class="ui-dtlc__add">{{ fullCount(totals().added, "+") }}</span>
          <span class="ui-dtlc__del">{{ fullCount(totals().removed, "−") }}</span>
          <span class="ui-dtlc__across">
            across {{ totals().files }} {{ totals().files === 1 ? "file" : "files" }}
          </span>
        </p>
      </header>
      <div class="ui-dtlc__body">
        <div class="ui-dtlc__scale" aria-hidden="true">
          @for (value of scaleValues(); track value) {
            <span [attr.style]="scaleStyle(value)">
              {{
                top() >= 10_000
                  ? axisCount(value * scale().step, true)
                  : axisCount(value * scale().step, false)
              }}
            </span>
          }
        </div>
        <div
          class="ui-dtlc__main"
          tabindex="0"
          role="group"
          [attr.aria-label]="
            agent().name +
            ' – lines added and removed over time; use the arrow keys to step through the edits'
          "
          [attr.aria-describedby]="uid + '-tip'"
          [attr.data-hover]="activeEdit() ? '' : null"
          (pointermove)="onPoint($event)"
          (pointerdown)="onPoint($event)"
          (pointerleave)="hoverIndex.set(null)"
          (focus)="onFocus($event)"
          (blur)="hoverIndex.set(null)"
          (keydown)="onKeyDown($event)"
        >
          <div #chart class="ui-dtlc__chart">
            <svg
              class="ui-dtlc__svg"
              [attr.width]="size().w"
              [attr.height]="size().h"
              aria-hidden="true"
            >
              <defs>
                <linearGradient [attr.id]="uid + '-add'" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" class="ui-dtlc__stop-add"></stop>
                  <stop offset="1" class="ui-dtlc__stop-add" stop-opacity="0"></stop>
                </linearGradient>
                <linearGradient [attr.id]="uid + '-del'" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" class="ui-dtlc__stop-del"></stop>
                  <stop offset="1" class="ui-dtlc__stop-del" stop-opacity="0"></stop>
                </linearGradient>
              </defs>
              @for (line of gridLines(); track line.value) {
                <line
                  class="ui-dtlc__grid"
                  x1="0"
                  [attr.x2]="size().w"
                  [attr.y1]="line.y"
                  [attr.y2]="line.y"
                ></line>
              }
              <line
                class="ui-dtlc__base"
                x1="0"
                [attr.x2]="size().w"
                [attr.y1]="size().h - 0.5"
                [attr.y2]="size().h - 0.5"
              ></line>
              <path
                [attr.d]="areaPath(paths().add, endX(), size().h)"
                [attr.fill]="'url(#' + uid + '-add)'"
              ></path>
              <path
                [attr.d]="areaPath(paths().del, endX(), size().h)"
                [attr.fill]="'url(#' + uid + '-del)'"
              ></path>
              <path class="ui-dtlc__line" data-kind="net" [attr.d]="paths().net"></path>
              <path class="ui-dtlc__line" data-kind="del" [attr.d]="paths().del"></path>
              <path class="ui-dtlc__line" data-kind="add" [attr.d]="paths().add"></path>
              @if (live() && visible().length > 0) {
                <line
                  class="ui-dtlc__now"
                  [attr.x1]="endX()"
                  [attr.x2]="endX()"
                  y1="0"
                  [attr.y2]="size().h"
                ></line>
              }
            </svg>
            @if (visible().length > 0 && size().w > 0 && !activeEdit()) {
              <span
                class="ui-dtlc__dot"
                data-kind="net"
                [attr.style]="
                  dotStyle(endX(), valueY(finalPoint().a - finalPoint().r, size().h, top()))
                "
                aria-hidden="true"
              ></span>
              <span
                class="ui-dtlc__dot"
                data-kind="del"
                [attr.data-glow]="live() ? '' : null"
                [attr.style]="dotStyle(endX(), valueY(finalPoint().r, size().h, top()))"
                aria-hidden="true"
              ></span>
              <span
                class="ui-dtlc__dot"
                data-kind="add"
                [attr.data-glow]="live() ? '' : null"
                [attr.style]="dotStyle(endX(), valueY(finalPoint().a, size().h, top()))"
                aria-hidden="true"
              ></span>
            }
            @if (visible().length === 0 && live()) {
              <span
                class="ui-dtlc__dot"
                data-kind="wait"
                data-glow=""
                [attr.style]="dotStyle(0, size().h)"
                aria-hidden="true"
              ></span>
            }
            @if (hoverFile(); as file) {
              @for (edit of hoverPins(file); track edit.file + ":" + edit.at) {
                <span
                  class="ui-dtlc__pin"
                  [attr.data-kind]="pieceKind(edit)"
                  [attr.style]="dotStyle((edit.at / span()) * size().w, 0)"
                  aria-hidden="true"
                ></span>
              }
            }
            @if (activeEdit(); as edit) {
              @if (activePoint(); as point) {
                <span
                  class="ui-dtlc__dot"
                  data-kind="del"
                  [attr.style]="dotStyle(activeX(), valueY(point.r, size().h, top()))"
                  aria-hidden="true"
                ></span>
                <span
                  class="ui-dtlc__dot"
                  data-kind="add"
                  [attr.style]="dotStyle(activeX(), valueY(point.a, size().h, top()))"
                  aria-hidden="true"
                ></span>
              }
            }
          </div>
          <div class="ui-dtlc__axis" aria-hidden="true">
            @for (tick of ticks(); track tick) {
              <span
                [attr.style]="tickStyle(tick)"
                [attr.data-edge]="tick === 0 ? 'start' : tick >= span() ? 'end' : null"
              >
                {{ clock(tick) }}
              </span>
            }
          </div>
          @if (activeEdit()) {
            <span
              class="ui-dtlc__guide"
              [attr.style]="leftStyle(activeX())"
              aria-hidden="true"
            ></span>
          }
          <div
            [attr.id]="uid + '-tip'"
            class="ui-dtlc__tip"
            [attr.data-open]="activeEdit() ? '' : null"
            [attr.style]="leftStyle(tipLeft())"
            role="status"
            aria-live="polite"
          >
            @if (activeEdit(); as edit) {
              @if (activePoint(); as point) {
                <p class="ui-dtlc__tip-head">
                  <span class="ui-dtlc__tip-path">
                    <span class="ui-dtlc__dir">{{ splitPath(edit.file).dir }}</span>
                    <span class="ui-dtlc__file">{{ splitPath(edit.file).name }}</span>
                  </span>
                  <span class="ui-dtlc__tip-time">{{ clock(edit.at) }}</span>
                </p>
                <dl class="ui-dtlc__tip-rows">
                  <div data-kind="add">
                    <dt>Added</dt>
                    <dd>
                      <b>{{ Math.round(point.a).toLocaleString("en-US") }}</b>
                      <span>{{ fullCount(edit.added, "+") }}</span>
                    </dd>
                  </div>
                  <div data-kind="del">
                    <dt>Removed</dt>
                    <dd>
                      <b>{{ Math.round(point.r).toLocaleString("en-US") }}</b>
                      <span>{{ fullCount(edit.removed, "−") }}</span>
                    </dd>
                  </div>
                </dl>
                @if (edit.added + edit.removed === 0) {
                  <p class="ui-dtlc__tip-note">Binary file changed</p>
                } @else if (edit.diff && edit.diff.length > 0) {
                  <pre class="ui-dtlc__diff" aria-label="Changed lines">
                    @for (line of edit.diff.slice(0, 4); track $index) {
                      <code [attr.data-kind]="line.kind">
                        <span aria-hidden="true">
                          {{ line.kind === "add" ? "+" : line.kind === "del" ? "−" : " " }}
                        </span>
                        {{ line.text }}
                      </code>
                    }
                  </pre>
                }
              }
            }
          </div>
        </div>
      </div>
      <div
        class="ui-dtlc__files"
        [attr.data-hover]="activeEdit() || hoverFile() ? '' : null"
        [attr.style]="filesStyle()"
      >
        <div
          #scroll
          class="ui-dtlc__scroll"
          [attr.data-more]="more() ? '' : null"
          [attr.tabindex]="more() ? 0 : null"
          [attr.role]="more() ? 'region' : null"
          [attr.aria-label]="more() ? 'Files, ' + fileOrder().length : null"
        >
          @if (currentFile() >= 0) {
            <span class="ui-dtlc__current" [attr.style]="currentStyle()" aria-hidden="true"></span>
          }
          @if (fileOrder().length === 0) {
            <p class="ui-dtlc__none">
              {{ live() ? "Files show up here as the agent edits them" : "No files changed" }}
            </p>
          }
          <ul aria-label="Files">
            @for (row of fileRows(); track row.file) {
              @if (row.own.length === 0) {
                <li class="ui-dtlc__row" aria-hidden="true"></li>
              } @else {
                <li
                  class="ui-dtlc__row"
                  data-in=""
                  [attr.data-on]="row.on ? '' : null"
                  [attr.data-now]="row.now ? '' : null"
                  (pointerenter)="hoverFile.set(row.file)"
                  (pointerleave)="hoverFile.set(null)"
                >
                  @let type = glyphType(row.file);
                  <svg
                    class="ui-dtlc__glyph"
                    [attr.data-type]="type"
                    width="14"
                    height="14"
                    viewBox="0 0 12 12"
                    fill="none"
                    aria-hidden="true"
                  >
                    @if (type === "folder") {
                      <path
                        d="M1.4 3.1c0-.72.58-1.3 1.3-1.3h1.72c.38 0 .73.19.94.5l.6.9h3.34c.72 0 1.3.58 1.3 1.3V6H1.4Z"
                        fill="currentColor"
                      ></path>
                      <path
                        d="M1 6.95C.86 6.3 1.36 5.7 2.02 5.7h7.96c.66 0 1.16.6 1.02 1.25l-.5 2.4a1.3 1.3 0 0 1-1.27 1.05H2.77A1.3 1.3 0 0 1 1.5 9.35Z"
                        fill="currentColor"
                        opacity="0.45"
                      ></path>
                    } @else {
                      <path
                        d="M3.3 1h3.9L10 3.8v6.4c0 .72-.58 1.3-1.3 1.3H3.3c-.72 0-1.3-.58-1.3-1.3V2.3C2 1.58 2.58 1 3.3 1Z"
                        fill="currentColor"
                        opacity="0.45"
                      ></path>
                      <path d="M7.2 1v1.8c0 .55.45 1 1 1H10Z" fill="currentColor"></path>
                      @if (type === "sheet") {
                        <rect
                          x="3.4"
                          y="5.6"
                          width="2.3"
                          height="1.6"
                          rx="0.4"
                          fill="currentColor"
                        ></rect>
                        <rect
                          x="6.3"
                          y="5.6"
                          width="2.3"
                          height="1.6"
                          rx="0.4"
                          fill="currentColor"
                        ></rect>
                        <rect
                          x="3.4"
                          y="7.8"
                          width="2.3"
                          height="1.6"
                          rx="0.4"
                          fill="currentColor"
                        ></rect>
                        <rect
                          x="6.3"
                          y="7.8"
                          width="2.3"
                          height="1.6"
                          rx="0.4"
                          fill="currentColor"
                        ></rect>
                      } @else {
                        <path
                          d="M4 6.6h4M4 8.6h2.6"
                          stroke="currentColor"
                          stroke-width="1.1"
                          stroke-linecap="round"
                        ></path>
                      }
                    }
                  </svg>
                  <span class="ui-dtlc__path" [attr.title]="row.file">
                    <span class="ui-dtlc__dir">{{ row.dir }}</span>
                    <span class="ui-dtlc__file">{{ row.name }}</span>
                  </span>
                  <span class="ui-dtlc__track" aria-hidden="true">
                    <span class="ui-dtlc__bar" [attr.style]="barStyle(row)">
                      @for (edit of row.own; track edit.file + ":" + edit.at; let index = $index) {
                        @if (edit.added + edit.removed === 0) {
                          <i
                            class="ui-dtlc__piece"
                            data-kind="bin"
                            [attr.data-on]="isActive(edit) ? '' : null"
                            [attr.style]="growStyle(0)"
                          ></i>
                        } @else {
                          <span
                            class="ui-dtlc__edit"
                            [attr.data-on]="isActive(edit) ? '' : null"
                            [attr.style]="growStyle(edit.added + edit.removed)"
                          >
                            @if (edit.added > 0) {
                              <i
                                class="ui-dtlc__piece"
                                data-kind="add"
                                [attr.style]="growStyle(edit.added)"
                              ></i>
                            }
                            @if (edit.removed > 0) {
                              <i
                                class="ui-dtlc__piece"
                                data-kind="del"
                                [attr.style]="growStyle(edit.removed)"
                              ></i>
                            }
                          </span>
                        }
                      }
                    </span>
                  </span>
                  <span class="ui-dtlc__count">
                    @if (row.added + row.removed === 0) {
                      <span class="ui-dtlc__bin">binary</span>
                    } @else {
                      <span data-kind="add" [attr.data-zero]="row.added ? null : ''">
                        <span class="ui-dtlc__full">{{ fullCount(row.added, "+") }}</span>
                        <span class="ui-dtlc__brief">{{ briefCount(row.added, "+") }}</span>
                      </span>
                      <span data-kind="del" [attr.data-zero]="row.removed ? null : ''">
                        <span class="ui-dtlc__full">{{ fullCount(row.removed, "−") }}</span>
                        <span class="ui-dtlc__brief">{{ briefCount(row.removed, "−") }}</span>
                      </span>
                    }
                  </span>
                </li>
              }
            }
          </ul>
        </div>
      </div>
      <footer class="ui-dtlc__foot">
        <span class="ui-dtlc__key" data-kind="add">Added</span>
        <span class="ui-dtlc__key" data-kind="del">Removed</span>
        <span class="ui-dtlc__key" data-kind="net">
          Net <b>{{ net() >= 0 ? fullCount(net(), "+") : fullCount(-net(), "−") }}</b>
        </span>
      </footer>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DiffTimeline {
  readonly agent = input.required<{ id: string; name: string }>();
  readonly context = input<string>();
  readonly edits = input.required<DiffEdit[]>();
  readonly elapsed = input<number>();
  readonly live = input(false);
  readonly duration = input<number>();
  readonly maxRows = input(7);
  readonly className = input("");

  protected readonly uid = `dz-dtlc-${nextId++}`;
  protected readonly splitPath = splitPath;
  protected readonly areaPath = areaPath;
  protected readonly valueY = valueY;
  protected readonly pieceKind = pieceKind;
  protected readonly clamp = clamp;
  protected readonly fullCount = fullCount;
  protected readonly briefCount = briefCount;
  protected readonly axisCount = axisCount;
  protected readonly clock = clock;
  protected readonly Math = Math;

  private readonly chartRef = viewChild.required<ElementRef<HTMLDivElement>>("chart");
  private readonly scrollRef = viewChild.required<ElementRef<HTMLDivElement>>("scroll");

  protected readonly size = signal({ w: 0, h: 0 });
  protected readonly hoverIndex = signal<number | null>(null);
  protected readonly hoverFile = signal<string | null>(null);

  protected readonly rootClass = computed(() => cn("ui-dtlc", this.className()));

  protected readonly sorted = computed(() =>
    [...this.edits()].sort((left, right) => left.at - right.at),
  );

  private readonly lastAt = computed(() => this.sorted().at(-1)?.at ?? 0);

  protected readonly cutoff = computed(() => this.elapsed() ?? this.lastAt());

  protected readonly visible = computed(() =>
    this.sorted().filter((edit) => edit.at <= this.cutoff()),
  );

  protected readonly span = computed(() => {
    const lastAt = this.lastAt();
    return this.duration() ?? Math.max(60, Math.ceil((lastAt * 1.04 + 1) / 60) * 60);
  });

  protected readonly ramp = computed(() => this.span() * 0.03);

  protected readonly scale = computed(() => {
    let added = 0;
    let removed = 0;
    for (const edit of this.sorted()) {
      added += edit.added;
      removed += edit.removed;
    }
    return scaleOf(Math.max(added, removed));
  });

  protected readonly top = computed(() => this.scale().step * this.scale().rows);

  protected readonly scaleValues = computed(() =>
    Array.from({ length: this.scale().rows + 1 }, (_, index) => this.scale().rows - index),
  );

  protected readonly fileOrder = computed(() => [
    ...new Set(this.sorted().map((edit) => edit.file)),
  ]);

  private readonly filePeak = computed(() => {
    const totals = new Map<string, number>();
    for (const edit of this.sorted()) {
      totals.set(edit.file, (totals.get(edit.file) ?? 0) + edit.added + edit.removed);
    }
    return Math.max(1, ...totals.values());
  });

  private readonly counts = computed(() => {
    const totals = new Map<string, [number, number]>();
    for (const edit of this.sorted()) {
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

  protected readonly totals = computed(() => {
    let added = 0;
    let removed = 0;
    for (const edit of this.visible()) {
      added += edit.added;
      removed += edit.removed;
    }
    return { added, removed, files: new Set(this.visible().map((edit) => edit.file)).size };
  });

  protected readonly endTime = computed(() => clamp(this.cutoff(), 0, this.span()));

  protected readonly endX = computed(() =>
    this.size().w > 0 ? (this.endTime() / this.span()) * this.size().w : 0,
  );

  protected readonly paths = computed(() =>
    chartPaths({
      edits: this.visible(),
      end: this.endTime(),
      endX: this.endX(),
      ramp: this.ramp(),
      height: this.size().h,
      top: this.top(),
    }),
  );

  protected readonly finalPoint = computed(() =>
    accumulation(this.visible(), this.endTime(), this.ramp()),
  );

  private readonly active = computed(() => {
    const index = this.hoverIndex();
    return index !== null && index < this.visible().length ? index : null;
  });

  protected readonly activeEdit = computed(() => {
    const index = this.active();
    return index === null ? null : (this.visible()[index] ?? null);
  });

  private readonly activeAt = computed(() => {
    const edit = this.activeEdit();
    return edit ? Math.min(edit.at + this.ramp(), this.endTime()) : 0;
  });

  protected readonly activePoint = computed(() => {
    const edit = this.activeEdit();
    return edit ? accumulation(this.visible(), this.activeAt(), this.ramp()) : null;
  });

  protected readonly activeX = computed(() => {
    const edit = this.activeEdit();
    return edit ? (this.activeAt() / this.span()) * this.size().w : 0;
  });

  protected readonly tipLeft = computed(() => {
    const edit = this.activeEdit();
    if (!edit) return 0;
    const width = this.size().w;
    const x = this.activeX();
    return clamp(
      x > width / 2 ? x - 14 - TIP_WIDTH : x + 14,
      -36,
      Math.max(-36, width - TIP_WIDTH),
    );
  });

  protected readonly liveEdit = computed(() => (this.live() ? this.visible().at(-1) : undefined));

  protected readonly currentFile = computed(() => {
    const edit = this.liveEdit();
    return edit ? this.fileOrder().indexOf(edit.file) : -1;
  });

  protected readonly currentPath = computed(() => {
    const edit = this.liveEdit();
    return edit ? splitPath(edit.file) : null;
  });

  protected readonly ticks = computed(() => {
    const span = this.span();
    const step = tickStep(span);
    return Array.from({ length: Math.floor(span / step) + 1 }, (_, index) => index * step);
  });

  protected readonly net = computed(() => this.totals().added - this.totals().removed);

  private readonly rows = computed(() =>
    Math.max(1, Math.min(this.fileOrder().length, this.maxRows())),
  );

  protected readonly more = computed(() => this.fileOrder().length > this.maxRows());

  protected readonly mark = computed(() => markBits(this.agent().id));

  protected readonly titleText = computed(() => {
    const context = this.context();
    return context ? `${this.agent().name} · ${context}` : this.agent().name;
  });

  protected readonly editWord = computed(() => (this.visible().length === 1 ? "edit" : "edits"));

  protected readonly gridLines = computed(() =>
    this.scaleValues()
      .filter((value) => value > 0)
      .map((value) => ({
        value,
        y: Math.round(valueY(value * this.scale().step, this.size().h, this.top())) + 0.5,
      })),
  );

  protected readonly fileRows = computed<FileRow[]>(() => {
    const visible = this.visible();
    const active = this.activeEdit();
    const hovered = this.hoverFile();
    const liveFile = this.liveEdit()?.file;
    const peak = this.filePeak();
    return this.fileOrder().map((file) => {
      const own = visible.filter((edit) => edit.file === file);
      let added = 0;
      let removed = 0;
      for (const edit of own) {
        added += edit.added;
        removed += edit.removed;
      }
      const { dir, name } = splitPath(file);
      return {
        file,
        dir,
        name,
        own,
        added,
        removed,
        width: (Math.max(added + removed, 1) / peak) * 100,
        on: (active !== null && active.file === file) || hovered === file,
        now: liveFile === file,
      };
    });
  });

  protected readonly filesStyle = computed(() =>
    cssText({
      "--ui-dtlc-rows": String(this.rows()),
      "--ui-dtlc-count": `${this.counts().full}ch`,
      "--ui-dtlc-count-brief": `${this.counts().brief}ch`,
    }),
  );

  constructor() {
    effect((onCleanup) => {
      const node = this.chartRef().nativeElement;
      const measure = () => this.size.set({ w: node.clientWidth, h: node.clientHeight });
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(node);
      onCleanup(() => observer.disconnect());
    });

    effect(() => {
      const currentFile = this.currentFile();
      const node = this.scrollRef().nativeElement;
      if (currentFile < 0 || node.scrollHeight <= node.clientHeight) return;
      const rowHeight = node.querySelector("li")?.offsetHeight ?? 30;
      const rowTop = currentFile * rowHeight;
      if (rowTop < node.scrollTop || rowTop + rowHeight > node.scrollTop + node.clientHeight) {
        const reduced = globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches;
        node.scrollTo({
          top: rowTop - node.clientHeight / 2 + rowHeight / 2,
          behavior: reduced ? "auto" : "smooth",
        });
      }
    });
  }

  protected cellStyle(index: number): string {
    return cssText({ "animation-delay": `${MARK_DELAYS[index] ?? 0}ms` });
  }

  protected scaleStyle(value: number): string {
    const rows = this.scale().rows;
    return cssText({ top: `${((rows - value) / rows) * 100}%` });
  }

  protected tickStyle(tick: number): string {
    return cssText({ left: `${(clamp(tick, 0, this.span()) / this.span()) * 100}%` });
  }

  protected leftStyle(left: number): string {
    return cssText({ left });
  }

  protected currentStyle(): string {
    return cssText({ transform: `translateY(${this.currentFile() * 100}%)` });
  }

  protected barStyle(row: FileRow): string {
    return cssText({ width: `${row.width}%` });
  }

  protected growStyle(value: number): string {
    return cssText({ "flex-grow": value });
  }

  protected glyphType(file: string): FileType {
    return typeOf(file);
  }

  protected dotStyle(left: number, top: number): string {
    return cssText({ left, top });
  }

  protected isActive(edit: DiffEdit): boolean {
    return this.activeEdit() === edit;
  }

  protected hoverPins(file: string): DiffEdit[] {
    return this.visible().filter((edit) => edit.file === file);
  }

  protected onPoint(event: PointerEvent): void {
    const rect = this.chartRef().nativeElement.getBoundingClientRect();
    this.hoverIndex.set(this.nearest(event.clientX, rect));
  }

  private nearest(clientX: number, rect: DOMRect): number | null {
    const visible = this.visible();
    if (visible.length === 0) return null;
    const time = ((clientX - rect.left) / rect.width) * this.span();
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

  protected onFocus(event: FocusEvent): void {
    if (
      (event.currentTarget as HTMLElement).matches(":focus-visible") &&
      this.visible().length > 0
    ) {
      this.hoverIndex.set(this.visible().length - 1);
    }
  }

  protected onKeyDown(event: KeyboardEvent): void {
    const visible = this.visible();
    if (visible.length === 0 && event.key !== "Escape") return;
    const total = visible.length;
    const from = this.active() ?? total;
    const next =
      event.key === "ArrowRight"
        ? Math.min(total - 1, this.active() === null ? total - 1 : from + 1)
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
      this.hoverIndex.set(next);
    }
  }
}
