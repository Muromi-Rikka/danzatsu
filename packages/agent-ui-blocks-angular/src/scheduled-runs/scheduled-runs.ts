import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  Directive,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  TemplateRef,
  untracked,
  viewChild,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/scheduled-runs/scheduled-runs.css";

export interface SessionSlot {
  day: number;
  session: number;
}

export type ScheduledGlyph = "file" | "check" | "link" | "pr" | "comment" | "issue";

export type ScheduledMarkName =
  | "claude"
  | "openai"
  | "gemini"
  | "github"
  | "notion"
  | "slack"
  | "linear"
  | "drive";

export interface ScheduledStat {
  label: string;
  value: string | number;
  glyph?: ScheduledGlyph;
}

export interface ScheduledTask {
  id: string;
  title: string;
  usage: number;
  agent?: string;
  detail?: string;
  logo?: string | TemplateRef<unknown>;
  at?: SessionSlot;
  stats?: readonly ScheduledStat[];
}

export interface ScheduledPart {
  task: ScheduledTask;
  day: number;
  session: number;
  usage: number;
  part: number;
  parts: number;
}

export interface ScheduledAgent {
  name: string;
  logo?: string | TemplateRef<unknown>;
}

export interface WeekPlan {
  parts: ScheduledPart[];
  stack: ScheduledTask[];
}

export interface ScheduledRunsProps {
  tasks: ScheduledTask[];
  days?: (string | { name: string; date?: string })[];
  sessions?: string[];
  now?: SessionSlot;
  limit?: number;
  minPiece?: number;
  agents?: ScheduledAgent[];
  defaultMode?: "auto" | "manual";
  autoRun?: boolean | number;
  loop?: boolean;
  title?: string;
  note?: string;
  onScheduled?: (parts: ScheduledPart[]) => void;
  onPlace?: (task: ScheduledTask, parts: ScheduledPart[]) => void;
  onMove?: (part: ScheduledPart, to: SessionSlot) => void;
  className?: string;
}

interface CellState {
  used: number[];
  count: number[];
}

interface Piece {
  cell: number;
  usage: number;
}

interface Part {
  key: string;
  task: ScheduledTask;
  cell: number;
  usage: number;
  part: number;
  parts: number;
  booked?: boolean;
  manual?: boolean;
}

type Target =
  | { kind: "task"; id: string }
  | { kind: "card"; key: string; from: number; usage: number };

interface Flight {
  id: string;
  key: string;
  rest: Part[];
}

interface DragState {
  of: Target;
}

interface OpenInfo {
  of: Target;
  left: number;
  top: number;
}

interface Picked {
  of: Target;
  at: number;
}

type Day = string | { name: string; date?: string };

const DEFAULT_DAYS: Day[] = ["Mon", "Tue", "Wed"];
const DEFAULT_SESSIONS = ["07:00", "12:00", "17:00"];
const START_SLOT: SessionSlot = { day: 0, session: 0 };
const COMPACT = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const MAX_CARDS = 2;
const FLIGHT_MS = 640;
const FLIGHT_FALLBACK_MS = 1040;
const FOLLOW_MS = 160;
const AUTO_MS = 800;
const RESET_MS = 3200;
const INFO_WIDTH = 264;
const HOLD_PX = 4;
const MODES = ["auto", "manual"] as const;
const HOST = ":where(:host) { display: contents; }";
const MARK_NAMES: Record<string, true> = {
  claude: true,
  openai: true,
  gemini: true,
  github: true,
  notion: true,
  slack: true,
  linear: true,
  drive: true,
};

let srnUid = 0;
let markUid = 0;

function dayName(day: Day | undefined): string {
  if (day === undefined) return "";
  return typeof day === "string" ? day : day.name;
}

function dayDate(day: Day | undefined): string | undefined {
  return typeof day === "object" ? day.date : undefined;
}

function dayLabel(days: readonly Day[], index: number): string {
  const day = days[index];
  if (day === undefined) return "";
  if (typeof day === "string") return day;
  return [day.name, day.date].filter((part) => part !== undefined).join(" ");
}

function usageOf(task: ScheduledTask): number {
  return Number.isFinite(task.usage) ? Math.max(1, task.usage) : 0;
}

function pct(value: number): string {
  return `${Math.round(value)}%`;
}

function shareText(task: ScheduledTask, limit: number): string {
  if (!Number.isFinite(task.usage)) return "–";
  return pct((Math.max(1, task.usage) / limit) * 100);
}

function formatValue(value: string | number): string {
  if (typeof value === "number" && value >= 10_000) {
    return COMPACT.format(value);
  }
  return String(value);
}

function cellIndex(slot: SessionSlot, sessionCount: number): number {
  return slot.day * sessionCount + slot.session;
}

function cellSlot(cell: number, sessionCount: number): SessionSlot {
  return {
    day: Math.floor(cell / sessionCount),
    session: cell % sessionCount,
  };
}

function piecesFor(
  task: ScheduledTask,
  target: number,
  state: CellState,
  limit: number,
  minPiece: number,
  mode?: "booked" | "drop",
  from = target,
): Piece[] | null {
  let need = usageOf(task);
  if (need <= 0) return null;
  const whole = need <= limit && mode !== "drop";
  const cells: number[] = [];
  for (let cell = target; cell < state.used.length; cell += 1) cells.push(cell);
  if (mode === "drop") {
    for (let cell = from; cell < target; cell += 1) cells.push(cell);
  }
  const pieces: Piece[] = [];
  for (const cell of cells) {
    if (need <= 0) break;
    const room = limit - (state.used[cell] ?? 0);
    let take = 0;
    if (mode === "booked" && cell === target) {
      take = whole ? need : Math.min(need, Math.max(room, minPiece));
    } else if ((state.count[cell] ?? 0) < MAX_CARDS && room > 0) {
      take = whole
        ? room >= need
          ? need
          : 0
        : room >= Math.min(minPiece, need)
          ? Math.min(room, need)
          : 0;
    }
    if (take === 0) {
      if (mode === "drop" && cell === target) return null;
      continue;
    }
    pieces.push({ cell, usage: take });
    need -= take;
  }
  if (need > 0 && mode !== "booked") return null;
  return pieces;
}

function addPieces(state: CellState, pieces: Piece[]): void {
  for (const piece of pieces) {
    state.used[piece.cell] = (state.used[piece.cell] ?? 0) + piece.usage;
    state.count[piece.cell] = (state.count[piece.cell] ?? 0) + 1;
  }
}

function makeParts(task: ScheduledTask, pieces: Piece[], prefix: string): Part[] {
  return pieces.map((piece, index) => ({
    key: `${prefix}${index + 1}`,
    task,
    cell: piece.cell,
    usage: piece.usage,
    part: index + 1,
    parts: pieces.length,
  }));
}

function publicPart(part: Part, sessionCount: number): ScheduledPart {
  const slot = cellSlot(part.cell, sessionCount);
  return {
    task: part.task,
    day: slot.day,
    session: slot.session,
    usage: part.usage,
    part: part.part,
    parts: part.parts,
  };
}

function usedState(parts: Part[], cells: number, excludeKey?: string): CellState {
  const state: CellState = {
    used: Array<number>(cells).fill(0),
    count: Array<number>(cells).fill(0),
  };
  for (const part of parts) {
    if (part.key === excludeKey) continue;
    state.used[part.cell] = (state.used[part.cell] ?? 0) + part.usage;
    state.count[part.cell] = (state.count[part.cell] ?? 0) + 1;
  }
  return state;
}

function mergeTaskParts(parts: Part[], task: ScheduledTask): { list: Part[]; made: Part[] } {
  const own = parts.filter((part) => part.task.id === task.id);
  const byCell = new Map<number, Part>();
  for (const part of own) {
    const existing = byCell.get(part.cell);
    if (existing) {
      existing.usage += part.usage;
      existing.booked = existing.booked || part.booked;
    } else {
      byCell.set(part.cell, Object.assign({}, part));
    }
  }
  const made = [...byCell.values()].toSorted((a, b) => a.cell - b.cell);
  made.forEach((part, index) => {
    part.key = `${task.id}@${part.cell}`;
    part.part = index + 1;
    part.parts = made.length;
    part.manual = true;
  });
  return {
    list: [...parts.filter((part) => part.task.id !== task.id), ...made],
    made,
  };
}

export function planWeek(
  tasks: ScheduledTask[],
  options: {
    days?: number;
    sessions?: number;
    now?: SessionSlot;
    limit?: number;
    minPiece?: number;
  } = {},
): WeekPlan {
  const dayCount = options.days ?? DEFAULT_DAYS.length;
  const sessionCount = options.sessions ?? DEFAULT_SESSIONS.length;
  const limit = options.limit ?? 100;
  const minPiece = options.minPiece ?? 15;
  const now = options.now ?? { day: 0, session: 0 };
  const cells = dayCount * sessionCount;
  const state: CellState = { used: Array(cells).fill(0), count: Array(cells).fill(0) };
  const parts: ScheduledPart[] = [];
  const stack: ScheduledTask[] = [];

  for (const task of tasks) {
    const at = task.at;
    if (!at) continue;
    const cell = cellIndex(at, sessionCount);
    if (cell < 0 || cell >= cells) continue;
    const pieces = piecesFor(task, cell, state, limit, minPiece, "booked");
    if (!pieces) continue;
    addPieces(state, pieces);
    parts.push(...makeParts(task, pieces, `booked-`).map((part) => publicPart(part, sessionCount)));
  }

  const start = Math.max(0, cellIndex(now, sessionCount));
  for (const task of tasks) {
    if (task.at) continue;
    const pieces = piecesFor(task, start, state, limit, minPiece, undefined, start);
    if (!pieces) {
      stack.push(task);
      continue;
    }
    addPieces(state, pieces);
    parts.push(
      ...makeParts(task, pieces, `${task.id}#`).map((part) => publicPart(part, sessionCount)),
    );
  }

  return {
    parts: parts.toSorted(
      (a, b) => cellIndex(a, sessionCount) - cellIndex(b, sessionCount) || a.part - b.part,
    ),
    stack,
  };
}

function fitsTarget(
  parts: Part[],
  cell: number,
  of: Target,
  cells: number,
  nowCell: number,
  limit: number,
  minPiece: number,
  stackTasks: ScheduledTask[],
): boolean {
  if (cell < nowCell || cell >= cells) return false;
  if (of.kind === "card") {
    const part = parts.find((item) => item.key === of.key);
    if (!part || cell === of.from) return false;
    return (
      piecesFor(
        Object.assign({}, part.task, { usage: part.usage }),
        cell,
        usedState(parts, cells, of.key),
        limit,
        minPiece,
        "drop",
        nowCell,
      ) !== null
    );
  }
  const task = stackTasks.find((item) => item.id === of.id);
  if (!task) return false;
  return piecesFor(task, cell, usedState(parts, cells), limit, minPiece, "drop", nowCell) !== null;
}

function isMarkName(value: string): value is ScheduledMarkName {
  return MARK_NAMES[value] === true;
}

function brandOf(logo: string | TemplateRef<unknown> | undefined): ScheduledMarkName | null {
  return typeof logo === "string" && isMarkName(logo) ? logo : null;
}

function tplOf(logo: string | TemplateRef<unknown> | undefined): TemplateRef<unknown> | null {
  return logo !== undefined && typeof logo !== "string" ? logo : null;
}

function logoText(logo: string | TemplateRef<unknown> | undefined, title: string): string {
  if (typeof logo === "string" && !isMarkName(logo)) return logo;
  return Array.from(title.trim())[0]?.toUpperCase() ?? "";
}

const BRAND_BOX: Record<ScheduledMarkName, string> = {
  claude: "0 0 1200 1200",
  openai: "0 0 24 24",
  gemini: "0 0 24 24",
  github: "0 0 24 24",
  notion: "0 0 24 24",
  slack: "0 0 49.883 49.877",
  linear: "0 0 24 24",
  drive: "0 0 24 24",
};

const BRAND_FILL: Record<ScheduledMarkName, string | null> = {
  claude: null,
  openai: "currentColor",
  gemini: null,
  github: "currentColor",
  notion: "currentColor",
  slack: "none",
  linear: "#5E6AD2",
  drive: "#1FA463",
};

const BRAND_COLOR: Record<ScheduledMarkName, string | null> = {
  claude: null,
  openai: "var(--ui-srn-strong, #000)",
  gemini: null,
  github: "var(--ui-srn-strong, #181717)",
  notion: "var(--ui-srn-strong, #000)",
  slack: null,
  linear: null,
  drive: null,
};

const BRAND_INNER: Record<ScheduledMarkName, (gradientId: string) => string> = {
  claude: () =>
    `<path fill="#D97757" d="M 233.959793 800.214905 L 468.644287 668.536987 L 472.590637 657.100647 L 468.644287 650.738403 L 457.208069 650.738403 L 417.986633 648.322144 L 283.892639 644.69812 L 167.597321 639.865845 L 54.926208 633.825623 L 26.577238 627.785339 L 3.3e-05 592.751709 L 2.73832 575.27533 L 26.577238 559.248352 L 60.724873 562.228149 L 136.187973 567.382629 L 249.422867 575.194763 L 331.570496 580.026978 L 453.261841 592.671082 L 472.590637 592.671082 L 475.328857 584.859009 L 468.724915 580.026978 L 463.570557 575.194763 L 346.389313 495.785217 L 219.543671 411.865906 L 153.100723 363.543762 L 117.181267 339.060425 L 99.060455 316.107361 L 91.248367 266.01355 L 123.865784 230.093994 L 167.677887 233.073853 L 178.872513 236.053772 L 223.248367 270.201477 L 318.040283 343.570496 L 441.825592 434.738342 L 459.946411 449.798706 L 467.194672 444.64447 L 468.080597 441.020203 L 459.946411 427.409485 L 392.617493 305.718323 L 320.778564 181.932983 L 288.80542 130.630859 L 280.348999 99.865845 C 277.369171 87.221436 275.194641 76.590698 275.194641 63.624268 L 312.322174 13.20813 L 332.8591 6.604126 L 382.389313 13.20813 L 403.248352 31.328979 L 434.013519 101.71814 L 483.865753 212.537048 L 561.181274 363.221497 L 583.812134 407.919434 L 595.892639 449.315491 L 600.40271 461.959839 L 608.214783 461.959839 L 608.214783 454.711609 L 614.577271 369.825623 L 626.335632 265.61084 L 637.771851 131.516846 L 641.718201 93.745117 L 660.402832 48.483276 L 697.530334 24.000122 L 726.52356 37.852417 L 750.362549 72 L 747.060486 94.067139 L 732.886047 186.201416 L 705.100708 330.52356 L 686.979919 427.167847 L 697.530334 427.167847 L 709.61084 415.087341 L 758.496704 350.174561 L 840.644348 247.490051 L 876.885925 206.738342 L 919.167847 161.71814 L 946.308838 140.29541 L 997.61084 140.29541 L 1035.38269 196.429626 L 1018.469849 254.416199 L 965.637634 321.422852 L 921.825562 378.201538 L 859.006714 462.765259 L 819.785278 530.41626 L 823.409424 535.812073 L 832.75177 534.92627 L 974.657776 504.724915 L 1051.328979 490.872559 L 1142.818848 475.167786 L 1184.214844 494.496582 L 1188.724854 514.147644 L 1172.456421 554.335693 L 1074.604126 578.496765 L 959.838989 601.449829 L 788.939636 641.879272 L 786.845764 643.409485 L 789.261841 646.389343 L 866.255127 653.637634 L 899.194702 655.409424 L 979.812134 655.409424 L 1129.932861 666.604187 L 1169.154419 692.537109 L 1192.671265 724.268677 L 1188.724854 748.429688 L 1128.322144 779.194641 L 1046.818848 759.865845 L 856.590759 714.604126 L 791.355774 698.335754 L 782.335693 698.335754 L 782.335693 703.731567 L 836.69812 756.885986 L 936.322205 846.845581 L 1061.073975 962.81897 L 1067.436279 991.490112 L 1051.409424 1014.120911 L 1034.496704 1011.704712 L 924.885986 929.234924 L 882.604126 892.107544 L 786.845764 811.48999 L 780.483276 811.48999 L 780.483276 819.946289 L 802.550415 852.241699 L 919.087341 1027.409424 L 925.127625 1081.127686 L 916.671204 1098.604126 L 886.469849 1109.154419 L 853.288696 1103.114136 L 785.073914 1007.355835 L 714.684631 899.516785 L 657.906067 802.872498 L 650.979858 806.81897 L 617.476624 1167.704834 L 601.771851 1186.147705 L 565.530212 1200 L 535.328857 1177.046997 L 519.302124 1139.919556 L 535.328857 1066.550537 L 554.657776 970.792053 L 570.362488 894.68457 L 584.536926 800.134277 L 592.993347 768.724976 L 592.429626 766.630859 L 585.503479 767.516968 L 514.22821 865.369263 L 405.825531 1011.865906 L 320.053711 1103.677979 L 299.516815 1111.812256 L 263.919525 1093.369263 L 267.221497 1060.429688 L 287.114136 1031.114136 L 405.825531 880.107361 L 477.422913 786.52356 L 523.651062 732.483276 L 523.328918 724.671265 L 520.590698 724.671265 L 205.288605 929.395935 L 149.154434 936.644409 L 124.993355 914.01355 L 127.973183 876.885986 L 139.409409 864.80542 L 234.201385 799.570435 L 233.879227 799.8927 Z"></path>`,
  openai: () =>
    `<path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z"></path>`,
  gemini: (gradientId) =>
    `<defs><linearGradient id="${gradientId}" x1="0" y1="24" x2="24" y2="0" gradientUnits="userSpaceOnUse"><stop stop-color="#1C7DFF"></stop><stop offset="0.52" stop-color="#1C69FF"></stop><stop offset="1" stop-color="#B04DFF"></stop></linearGradient></defs><path fill="url(#${gradientId})" d="M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81"></path>`,
  github: () =>
    `<path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"></path>`,
  notion: () =>
    `<path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z"></path>`,
  slack: () =>
    `<g transform="translate(0 0)"><path d="M18.3549 10.4784C15.4713 10.4784 13.1157 8.12279 13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V10.4784H18.3549Z" fill="#36C5F0"></path><path d="M18.3575 13.12C21.2411 13.12 23.5967 15.4756 23.5967 18.3592C23.5967 21.2428 21.2411 23.5984 18.3575 23.5984H5.2392C2.35561 23.5984 0 21.2428 0 18.3592C0 15.4756 2.35561 13.12 5.2392 13.12H18.3575Z" fill="#36C5F0"></path></g><g transform="translate(26.28 0)"><path d="M13.1244 18.3592C13.1244 15.4756 15.48 13.12 18.3636 13.12C21.2472 13.12 23.6028 15.4756 23.6028 18.3592C23.6028 21.2428 21.2472 23.5984 18.3636 23.5984H13.1244V18.3592Z" fill="#2EB67D"></path><path d="M10.4785 18.3575C10.4785 21.2411 8.12286 23.5967 5.23927 23.5967C2.35568 23.5967 7.4362e-05 21.2411 7.4362e-05 18.3575V5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0C8.12286 0 10.4785 2.35561 10.4785 5.2392V18.3575Z" fill="#2EB67D"></path></g><g transform="translate(0 26.28)"><path d="M10.4784 5.2392C10.4784 8.12279 8.12279 10.4784 5.2392 10.4784C2.35561 10.4784 0 8.12279 0 5.2392C0 2.35561 2.35561 0 5.2392 0H10.4784V5.2392Z" fill="#E01E5A"></path><path d="M13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V18.3575C23.5941 21.2411 21.2385 23.5967 18.3549 23.5967C15.4713 23.5967 13.1157 21.2411 13.1157 18.3575V5.2392Z" fill="#E01E5A"></path></g><g transform="translate(26.28 26.28)"><path d="M5.23927 13.1157C8.12286 13.1157 10.4785 15.4713 10.4785 18.3549C10.4785 21.2385 8.12286 23.5941 5.23927 23.5941C2.35568 23.5941 7.4362e-05 21.2385 7.4362e-05 18.3549V13.1157H5.23927Z" fill="#ECB22E"></path><path d="M5.23927 10.4784C2.35568 10.4784 7.4362e-05 8.12279 7.4362e-05 5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0H18.3576C21.2412 0 23.5968 2.35561 23.5968 5.2392C23.5968 8.12279 21.2412 10.4784 18.3576 10.4784H5.23927Z" fill="#ECB22E"></path></g>`,
  linear: () =>
    `<path d="M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z"></path>`,
  drive: () =>
    `<path d="M12.01 1.485c-2.082 0-3.754.02-3.743.047.01.02 1.708 3.001 3.774 6.62l3.76 6.574h3.76c2.081 0 3.753-.02 3.742-.047-.005-.02-1.708-3.001-3.775-6.62l-3.76-6.574zm-4.76 1.73a789.828 789.861 0 0 0-3.63 6.319L0 15.868l1.89 3.298 1.885 3.297 3.62-6.335 3.618-6.33-1.88-3.287C8.1 4.704 7.255 3.22 7.25 3.214zm2.259 12.653-.203.348c-.114.198-.96 1.672-1.88 3.287a423.93 423.948 0 0 1-1.698 2.97c-.01.026 3.24.042 7.222.042h7.244l1.796-3.157c.992-1.734 1.85-3.23 1.906-3.323l.104-.167h-7.249z"></path>`,
};

const GLYPH_INNER: Record<ScheduledGlyph, string> = {
  file: `<path d="M4 2.5h5l3 3v8H4z"></path><path d="M9 2.5v3h3"></path>`,
  check: `<circle cx="8" cy="8" r="5.5"></circle><path d="m5.75 8.25 1.5 1.5 3-3.25"></path>`,
  link: `<path d="m6.5 9.5 3-3M5.75 7.25l-1 1a2.12 2.12 0 0 0 3 3l1-1M10.25 8.75l1-1a2.12 2.12 0 0 0-3-3l-1 1"></path>`,
  pr: `<circle cx="4.5" cy="3.75" r="1.5"></circle><circle cx="4.5" cy="12.25" r="1.5"></circle><circle cx="11.5" cy="12.25" r="1.5"></circle><path d="M4.5 5.25v5.5M11.5 10.75V8a2 2 0 0 0-2-2H7.5"></path>`,
  comment: `<path d="M3 3.5h10v7.5H7.5L4.5 13.5V11H3z"></path>`,
  issue: `<circle cx="8" cy="8" r="5.5"></circle><circle cx="8" cy="8" r="1" fill="currentColor"></circle>`,
};

@Directive({
  selector: "svg[srz-brand]",
  host: {
    "[attr.viewBox]": "box()",
    "[attr.fill]": "fill()",
    "[style.color]": "color()",
  },
})
class SrzBrand {
  readonly srzBrand = input.required<ScheduledMarkName>();
  private readonly el = inject<ElementRef<SVGSVGElement>>(ElementRef);
  private readonly gradientId = `dz-srn-gemini-${(markUid += 1)}`;

  protected readonly box = computed(() => BRAND_BOX[this.srzBrand()]);
  protected readonly fill = computed(() => BRAND_FILL[this.srzBrand()]);
  protected readonly color = computed(() => BRAND_COLOR[this.srzBrand()]);

  constructor() {
    effect(() => {
      const name = this.srzBrand();
      this.el.nativeElement.innerHTML = BRAND_INNER[name](this.gradientId);
    });
  }
}

@Directive({ selector: "svg[srz-glyph]" })
class SrzGlyph {
  readonly glyph = input.required<ScheduledGlyph>();
  private readonly el = inject<ElementRef<SVGSVGElement>>(ElementRef);

  constructor() {
    effect(() => {
      this.el.nativeElement.innerHTML = GLYPH_INNER[this.glyph()];
    });
  }
}

@Component({
  selector: "srz-tile-stats",
  imports: [SrzGlyph],
  styles: [HOST],
  template: `
    <span class="ui-srn__tile-stats">
      @for (stat of stats(); track $index) {
        <span class="ui-srn__stat" [attr.aria-label]="statLabel(stat)">
          @if (stat.glyph) {
            <svg
              srz-glyph
              [glyph]="stat.glyph"
              viewBox="0 0 16 16"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              stroke-width="1.4"
              stroke-linecap="round"
              stroke-linejoin="round"
            ></svg>
          }
          {{ valueOf(stat) }}
        </span>
      }
      <span class="ui-srn__tag">{{ tag() }}</span>
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class SrzTileStats {
  readonly task = input.required<ScheduledTask>();
  readonly part = input<Part | null>(null);
  readonly limit = input(100);

  protected readonly stats = computed(() => (this.task().stats ?? []).slice(0, 2));
  protected readonly tag = computed(() => {
    const part = this.part();
    return part ? pct((part.usage / this.limit()) * 100) : shareText(this.task(), this.limit());
  });

  protected statLabel(stat: ScheduledStat): string {
    return `${stat.value} ${stat.label || stat.glyph || ""}`;
  }
  protected valueOf(stat: ScheduledStat): string {
    return formatValue(stat.value);
  }
}

@Component({
  selector: "srz-tile-body",
  imports: [NgTemplateOutlet, SrzBrand, SrzTileStats],
  styles: [HOST],
  template: `
    <span class="ui-srn__tile-top">
      <span class="ui-srn__mark" aria-hidden="true">
        @if (brandOf(task().logo); as name) {
          <svg srz-brand [srzBrand]="name" aria-hidden="true"></svg>
        } @else if (tplOf(task().logo); as ref) {
          <ng-container *ngTemplateOutlet="ref" />
        } @else {
          {{ logoText(task().logo, task().title) }}
        }
      </span>
      <span class="ui-srn__tile-title" [attr.title]="task().title">{{ task().title }}</span>
      @if (part(); as piece) {
        @if (piece.parts > 1) {
          <span class="ui-srn__tile-part">{{ piece.part }}/{{ piece.parts }}</span>
        }
      }
    </span>
    <span
      class="ui-srn__tile-meta"
      [attr.data-nope]="noRoom() ? 'true' : null"
      [attr.title]="metaTitle() ? task().detail : null"
    >
      {{ meta() }}
    </span>
    <srz-tile-stats [task]="task()" [part]="part()" [limit]="limit()" />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class SrzTileBody {
  readonly task = input.required<ScheduledTask>();
  readonly part = input<Part | null>(null);
  readonly limit = input(100);
  readonly noRoom = input(false);
  readonly metaTitle = input(false);

  protected readonly brandOf = brandOf;
  protected readonly tplOf = tplOf;
  protected readonly logoText = logoText;

  protected readonly meta = computed(() => {
    const task = this.task();
    const noRoom = this.noRoom();
    const noUsage = noRoom && !Number.isFinite(task.usage);
    if (noRoom) return noUsage ? "No usage set – can't schedule" : "No room this week";
    return [task.agent, task.detail].filter(Boolean).join(" · ");
  });
}

/* oxlint-disable jsx-a11y/no-noninteractive-element-to-interactive-role -- booked cards are list items with role="button" */
@Component({
  selector: "dz-scheduled-runs",
  imports: [SrzTileBody, SrzBrand, NgTemplateOutlet],
  styles: [HOST],
  template: `
    <div
      #root
      [attr.class]="rootClass()"
      [attr.style]="rootStyle()"
      [attr.data-dragging]="drag() ? 'true' : null"
      (pointerenter)="hover.set(true)"
      (pointerleave)="hover.set(false)"
    >
      <p class="ui-srn__sr" aria-live="polite">{{ live() }}</p>
      <p [attr.id]="helpId" hidden>Enter shows the details. Space picks it up to move it.</p>
      <p [attr.id]="helpPastId" hidden>
        Enter shows the details. This session is over, so it can't be moved.
      </p>

      <div class="ui-srn__bar">
        <div class="ui-srn__heading">
          <span class="ui-srn__title">{{ title() }}</span>
          @if (note()) {
            <span class="ui-srn__note">{{ note() }}</span>
          }
        </div>
        <div class="ui-srn__tools">
          @if (team().length > 0) {
            <div
              class="ui-srn__crew"
              [attr.data-open]="agent() !== null ? 'true' : null"
              role="group"
              aria-label="Show one agent's tasks"
            >
              @for (member of team(); track member.name; let index = $index) {
                <button
                  type="button"
                  class="ui-srn__agent"
                  [attr.data-on]="agent() === member.name ? 'true' : null"
                  [attr.aria-pressed]="agent() === member.name ? 'true' : 'false'"
                  [attr.aria-label]="member.name"
                  [attr.title]="agent() === member.name ? null : member.name"
                  [attr.style]="agentStyle(index)"
                  (click)="toggleAgent(member.name)"
                >
                  <span class="ui-srn__agent-logo" aria-hidden="true">
                    @if (brandOf(member.logo); as name) {
                      <svg srz-brand [srzBrand]="name" aria-hidden="true"></svg>
                    } @else if (tplOf(member.logo); as ref) {
                      <ng-container *ngTemplateOutlet="ref" />
                    } @else {
                      {{ logoText(member.logo, member.name) }}
                    }
                  </span>
                  <span class="ui-srn__agent-name" aria-hidden="true">{{ member.name }}</span>
                </button>
              }
            </div>
          }
          <span class="ui-srn__total">{{ totalText() }}</span>
          <div
            class="ui-srn__modes"
            role="radiogroup"
            aria-label="Scheduling"
            tabindex="-1"
            (keydown)="modeKeys($event)"
          >
            @for (option of modes; track option) {
              <button
                type="button"
                role="radio"
                [attr.data-mode]="option"
                [attr.aria-checked]="mode() === option ? 'true' : 'false'"
                [attr.tabindex]="mode() === option ? '0' : '-1'"
                (click)="switchMode(option)"
              >
                @if (option === "auto") {
                  <svg viewBox="0 0 16 16" aria-hidden="true">
                    <path
                      d="M8 1.75c.3 2.9 1.35 3.95 4.25 4.25C9.35 6.3 8.3 7.35 8 10.25 7.7 7.35 6.65 6.3 3.75 6 6.65 5.7 7.7 4.65 8 1.75Z"
                      fill="currentColor"
                    ></path>
                    <path
                      d="M12.25 9.5c.15 1.3.6 1.75 1.9 1.9-1.3.15-1.75.6-1.9 1.9-.15-1.3-.6-1.75-1.9-1.9 1.3-.15 1.75-.6 1.9-1.9Z"
                      fill="currentColor"
                    ></path>
                  </svg>
                }
                {{ option === "auto" ? "Auto" : "Manual" }}
              </button>
            }
          </div>
        </div>
      </div>

      <div class="ui-srn__body">
        <section class="ui-srn__stack" aria-label="To schedule">
          <header class="ui-srn__stack-head">
            <span>To schedule</span>
            <span class="ui-srn__count">{{ stackRemaining() }}</span>
          </header>
          <ul class="ui-srn__cards">
            @for (task of stackTasks(); track task.id) {
              @let gone = goneOf(task);
              @let opened = taskOpen(task);
              <li class="ui-srn__slot" [attr.data-gone]="gone ? 'true' : null">
                <div
                  class="ui-srn__tile ui-srn__card"
                  [attr.data-card]="task.id"
                  [attr.data-dim]="dimmed(task) ? 'true' : null"
                  [attr.data-flying]="flyingOf(task) ? 'true' : null"
                  [attr.data-held]="heldTaskId() === task.id ? 'true' : null"
                  [attr.data-movable]="gone ? null : 'true'"
                  [attr.data-open]="opened ? 'true' : null"
                  [attr.tabindex]="gone ? '-1' : '0'"
                  role="button"
                  [attr.aria-describedby]="helpId"
                  [attr.aria-expanded]="opened ? 'true' : 'false'"
                  (pointerdown)="beginTaskDrag($event, task)"
                  (keydown)="onTaskKey($event, task)"
                >
                  <srz-tile-body
                    [task]="task"
                    [part]="null"
                    [limit]="limit()"
                    [noRoom]="unplaced().includes(task.id)"
                  />
                </div>
              </li>
            }
          </ul>
          <p
            class="ui-srn__empty"
            [attr.data-show]="stackRemaining() === 0 ? 'true' : null"
            [attr.aria-hidden]="stackRemaining() > 0"
          >
            Everything's scheduled
          </p>
        </section>

        <div class="ui-srn__scroll">
          <div class="ui-srn__week" role="grid" [attr.aria-label]="title()">
            <div role="row" class="ui-srn__row ui-srn__row--head">
              <span aria-hidden="true"></span>
              @for (day of days(); track $index; let index = $index) {
                @let date = dayDate(day);
                <span
                  role="columnheader"
                  class="ui-srn__day"
                  [attr.data-today]="index === now().day ? 'true' : null"
                >
                  {{ dayName(day) }}{{ date === undefined ? "" : " " }}
                  @if (date !== undefined) {
                    <b>{{ date }}</b>
                  }
                </span>
              }
            </div>
            @for (session of sessions(); track $index; let sessionIndex = $index) {
              <div role="row" class="ui-srn__row">
                <span role="rowheader" class="ui-srn__time">{{ session }}</span>
                @for (day of days(); track $index; let dayIndex = $index) {
                  @let cell = dayIndex * sessionCount() + sessionIndex;
                  @let used = cellUsed(cell);
                  @let shown = shownOf(cell);
                  @let extra = extraOf(cell);
                  @let past = cell < nowCell();
                  @let blocked = cellBlocked(cell);
                  @let isOver = cellOver(cell);
                  @let why = cellWhy(cell, blocked, past);
                  <div
                    role="gridcell"
                    class="ui-srn__cell"
                    [attr.data-cell]="cell"
                    [attr.data-past]="past ? 'true' : null"
                    [attr.data-blocked]="blocked ? 'true' : null"
                    [attr.data-over]="isOver ? 'true' : null"
                    [attr.title]="cellTitle(cell)"
                  >
                    <ul class="ui-srn__chips">
                      @for (part of shown; track part.key) {
                        @let opened = partOpen(part);
                        @let movable = cell >= nowCell();
                        <li
                          class="ui-srn__tile ui-srn__chip"
                          [attr.data-chip]="part.key"
                          [attr.data-dim]="dimmed(part.task) ? 'true' : null"
                          [attr.data-landing]="part.key === flight()?.key ? 'true' : null"
                          [attr.data-fresh]="fresh().includes(part.key) ? 'true' : null"
                          [attr.data-held]="heldCardKey() === part.key ? 'true' : null"
                          [attr.data-movable]="movable ? 'true' : null"
                          [attr.data-open]="opened ? 'true' : null"
                          [attr.tabindex]="part.key === flight()?.key ? '-1' : '0'"
                          role="button"
                          [attr.aria-describedby]="movable ? helpId : helpPastId"
                          [attr.aria-expanded]="opened ? 'true' : 'false'"
                          (pointerdown)="beginCardDrag($event, part, cell)"
                          (keydown)="onCardKey($event, part, cell)"
                          [attr.title]="chipTitle(part)"
                        >
                          <srz-tile-body
                            [task]="part.task"
                            [part]="part"
                            [limit]="limit()"
                            [metaTitle]="true"
                          />
                        </li>
                      }
                      @if (extra > 0) {
                        <li class="ui-srn__more">+{{ extra }} more</li>
                      }
                    </ul>
                    @if (why) {
                      <span class="ui-srn__why" aria-hidden="true">{{ why }}</span>
                    }
                    @if (cell === nowCell()) {
                      <span class="ui-srn__now" aria-hidden="true"></span>
                    }
                    <span class="ui-srn__use" aria-hidden="true">
                      <i [attr.style]="useWidth(used)"></i>
                    </span>
                  </div>
                }
              </div>
            }
          </div>
        </div>
      </div>

      @if (openBox(); as box) {
        @if (openTask(); as task) {
          <div
            class="ui-srn__info"
            role="dialog"
            [attr.aria-label]="task.title"
            [attr.style]="infoStyle(box)"
          >
            <div class="ui-srn__info-head">
              <span class="ui-srn__mark" aria-hidden="true">
                @if (brandOf(task.logo); as name) {
                  <svg srz-brand [srzBrand]="name" aria-hidden="true"></svg>
                } @else if (tplOf(task.logo); as ref) {
                  <ng-container *ngTemplateOutlet="ref" />
                } @else {
                  {{ logoText(task.logo, task.title) }}
                }
              </span>
              <span class="ui-srn__info-title">{{ task.title }}</span>
            </div>
            @if (task.detail) {
              <p class="ui-srn__info-text">{{ task.detail }}</p>
            }
            <dl class="ui-srn__info-rows">
              @if (task.agent) {
                <dt>Agent</dt>
                <dd>{{ task.agent }}</dd>
              }
              <dt>Session</dt>
              <dd>{{ sessionText() }}</dd>
              @for (stat of infoStats(); track $index) {
                <dt>{{ statTitle(stat) }}</dt>
                <dd>{{ valueOf(stat) }}</dd>
              }
              <dt>Needs</dt>
              <dd>{{ needsText() }}</dd>
            </dl>
            <p class="ui-srn__info-hint">{{ hintText() }}</p>
          </div>
        }
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScheduledRuns {
  readonly tasks = input.required<ScheduledTask[]>();
  readonly days = input<readonly Day[]>([...DEFAULT_DAYS]);
  readonly sessions = input<readonly string[]>([...DEFAULT_SESSIONS]);
  readonly now = input<SessionSlot>(START_SLOT);
  readonly limit = input(100);
  readonly minPiece = input(15);
  readonly agents = input<readonly ScheduledAgent[]>();
  readonly defaultMode = input<"auto" | "manual">("auto");
  readonly autoRun = input<boolean | number>(false);
  readonly loop = input(false);
  readonly title = input("This week");
  readonly note = input<string>();
  readonly className = input("");
  readonly onScheduled = output<ScheduledPart[]>();
  readonly onPlace = output<{ task: ScheduledTask; parts: ScheduledPart[] }>();
  readonly onMove = output<{ part: ScheduledPart; to: SessionSlot }>();

  private readonly uid = `dz-srn-${(srnUid += 1)}`;
  protected readonly helpId = `${this.uid}-help`;
  protected readonly helpPastId = `${this.uid}-help-past`;
  protected readonly modes = MODES;
  protected readonly hover = signal(false);
  protected readonly brandOf = brandOf;
  protected readonly tplOf = tplOf;
  protected readonly logoText = logoText;

  private readonly root = viewChild.required<ElementRef<HTMLDivElement>>("root");

  private readonly partsState = signal<Part[] | null>(null);
  private readonly unplaced = signal<string[]>([]);
  private readonly flight = signal<Flight | null>(null);
  private readonly scheduling = signal(false);
  private readonly fresh = signal<string[]>([]);
  protected readonly drag = signal<DragState | null>(null);
  private readonly over = signal<number | null>(null);
  private readonly interacted = signal(false);
  protected readonly mode = signal<"auto" | "manual">(this.defaultMode());
  private readonly agent = signal<string | null>(null);
  private readonly open = signal<OpenInfo | null>(null);
  private readonly picked = signal<Picked | null>(null);
  protected readonly live = signal("");

  private paused = false;
  private pickedFrom: HTMLElement | null = null;
  private focusKey: string | null = null;
  private readonly focusTick = signal(0);
  private dragCleanup: (() => void) | null = null;
  private readonly timers = new Set<number>();

  protected readonly sessionCount = computed(() => this.sessions().length);
  protected readonly cells = computed(() => this.days().length * this.sessionCount());
  protected readonly nowCell = computed(() =>
    Math.max(0, cellIndex(this.now(), this.sessionCount())),
  );

  protected readonly bookedParts = computed<Part[]>(() => {
    const sessionCount = this.sessionCount();
    const cells = this.cells();
    const limit = this.limit();
    const minPiece = this.minPiece();
    const state: CellState = { used: Array(cells).fill(0), count: Array(cells).fill(0) };
    const list: Part[] = [];
    for (const task of this.tasks()) {
      const at = task.at;
      if (!at) continue;
      const cell = cellIndex(at, sessionCount);
      if (cell < 0 || cell >= cells) continue;
      const pieces = piecesFor(task, cell, state, limit, minPiece, "booked");
      if (!pieces) continue;
      addPieces(state, pieces);
      for (const part of makeParts(task, pieces, "")) {
        part.key = `booked-${list.length}`;
        part.booked = true;
        list.push(part);
      }
    }
    return list;
  });

  protected readonly stackTasks = computed(() => this.tasks().filter((task) => !task.at));

  protected readonly team = computed<ScheduledAgent[]>(() => {
    const agents = this.agents();
    if (agents) return [...agents];
    const names = [
      ...new Set(
        this.tasks()
          .map((task) => task.agent)
          .filter((name): name is string => Boolean(name)),
      ),
    ];
    return names.map((name) => ({ name }));
  });

  protected readonly parts = computed(() => this.partsState() ?? this.bookedParts());
  protected readonly bookedIds = computed(() => new Set(this.parts().map((part) => part.task.id)));
  protected readonly remaining = computed(
    () =>
      this.stackTasks().filter(
        (task) => !this.bookedIds().has(task.id) && !this.unplaced().includes(task.id),
      ).length,
  );
  protected readonly hasPlaced = computed(() =>
    this.stackTasks().some((task) => this.bookedIds().has(task.id)),
  );
  protected readonly byCell = computed(() => {
    const list = Array.from({ length: this.cells() }, () => [] as Part[]);
    for (const part of this.parts()) list[part.cell]?.push(part);
    return list;
  });
  protected readonly rootClass = computed(() => cn("ui-srn", this.className()));
  protected readonly rootStyle = computed(() => cssText({ "--ui-srn-days": this.days().length }));

  protected readonly stackRemaining = computed(
    () => this.stackTasks().filter((task) => !this.bookedIds().has(task.id)).length,
  );

  protected readonly openTarget = computed(() => this.open()?.of);
  protected readonly openTask = computed(() => {
    const target = this.openTarget();
    return target ? this.taskOf(target) : undefined;
  });
  protected readonly openPart = computed(() => {
    const target = this.openTarget();
    return target?.kind === "card"
      ? this.parts().find((part) => part.key === target.key)
      : undefined;
  });
  protected readonly openBox = computed(() => this.open());

  private readonly heldOf = computed(() => this.picked()?.of ?? this.drag()?.of ?? null);
  protected readonly heldTaskId = computed(() => {
    const held = this.heldOf();
    return held?.kind === "task" ? held.id : null;
  });
  protected readonly heldCardKey = computed(() => {
    const held = this.heldOf();
    return held?.kind === "card" ? held.key : null;
  });

  protected readonly total = computed(() => {
    const agent = this.agent();
    return agent ? this.tasks().filter((task) => task.agent === agent).length : this.tasks().length;
  });
  protected readonly totalText = computed(
    () => `${this.total()} ${this.total() === 1 ? "task" : "tasks"}`,
  );

  protected readonly sessionText = computed(() => {
    const part = this.openPart();
    if (part) {
      return `${dayLabel(this.days(), Math.floor(part.cell / this.sessionCount()))} · ${
        this.sessions()[part.cell % this.sessionCount()]
      }`;
    }
    return "Not scheduled yet";
  });

  protected readonly infoStats = computed(() => {
    const task = this.openTask();
    return task ? (task.stats ?? []).slice(0, 2) : [];
  });

  protected readonly needsText = computed(() => {
    const task = this.openTask();
    if (!task) return "";
    const part = this.openPart();
    const limit = this.limit();
    if (part) {
      return part.parts > 1
        ? `Part ${part.part} of ${part.parts} · ${pct((part.usage / limit) * 100)} of the session`
        : `${pct((part.usage / limit) * 100)} of the session`;
    }
    const need = usageOf(task) / limit;
    return need > 1
      ? `${pct(need * 100)} · split over ${Math.ceil(need)} sessions`
      : `${pct(need * 100)} of a session`;
  });

  protected readonly hintText = computed(() => {
    const task = this.openTask();
    if (!task) return "";
    const part = this.openPart();
    if (part) {
      return part.cell < this.nowCell()
        ? "This session is over"
        : "Drag it to another session to move it";
    }
    return this.unplaced().includes(task.id)
      ? "No session has room for it this week"
      : "Drag it into a session to book it";
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.clearTimers();
      this.dragCleanup?.();
    });

    effect(() => {
      this.bookedParts();
      untracked(() => this.reset());
    });

    effect((onCleanup) => {
      const mode = this.mode();
      const autoRun = this.autoRun();
      const scheduling = this.scheduling();
      const hasPlaced = this.hasPlaced();
      const interacted = this.interacted();
      if (mode !== "auto" || autoRun === false || scheduling || hasPlaced || interacted) return;
      const delay = autoRun === true ? AUTO_MS : Number(autoRun);
      const id = window.setTimeout(() => {
        if (this.paused) return;
        this.scheduling.set(true);
        this.scheduleOne();
      }, delay);
      onCleanup(() => window.clearTimeout(id));
    });

    effect((onCleanup) => {
      const loop = this.loop();
      const mode = this.mode();
      const scheduling = this.scheduling();
      const interacted = this.interacted();
      const hover = this.hover();
      const remaining = this.remaining();
      const hasPlaced = this.hasPlaced();
      if (!loop || mode !== "auto" || scheduling || interacted || hover) return;
      if (remaining > 0 || !hasPlaced) return;
      const id = window.setTimeout(() => this.reset(), RESET_MS);
      onCleanup(() => window.clearTimeout(id));
    });

    effect((onCleanup) => {
      const open = this.open();
      if (!open) return;
      const onDown = (event: PointerEvent) => {
        const target = event.target instanceof Element ? event.target : null;
        if (target?.closest(".ui-srn__tile")) return;
        this.open.set(null);
      };
      const onKey = (event: KeyboardEvent) => {
        if (event.key === "Escape") this.open.set(null);
      };
      document.addEventListener("pointerdown", onDown);
      document.addEventListener("keydown", onKey);
      onCleanup(() => {
        document.removeEventListener("pointerdown", onDown);
        document.removeEventListener("keydown", onKey);
      });
    });

    effect((onCleanup) => {
      const picked = this.picked();
      if (!picked) return;
      const onKey = (event: KeyboardEvent) => this.pickedKey(event);
      document.addEventListener("keydown", onKey, true);
      onCleanup(() => document.removeEventListener("keydown", onKey, true));
    });

    afterRenderEffect((onCleanup) => {
      const flight = this.flight();
      if (!flight) return;
      const root = this.root().nativeElement;
      const card = this.findData(root, "card", flight.id);
      const chip = this.findData(root, "chip", flight.key);
      let done = false;
      let cleanupAnimation = () => {};
      const finish = () => {
        if (done) return;
        done = true;
        this.partsState.set([...this.parts(), ...flight.rest]);
        this.fresh.set(flight.rest.map((part) => part.key));
        this.flight.set(null);
        this.later(() => this.scheduleOne(), FOLLOW_MS);
      };
      if (
        !root ||
        !card ||
        !chip ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        const id = this.later(finish, 120);
        onCleanup(() => this.cancelLater(id));
        return;
      }
      const rootRect = root.getBoundingClientRect();
      const cardRect = card.getBoundingClientRect();
      const chipRect = chip.getBoundingClientRect();
      const flier = document.createElement("div");
      flier.className = "ui-srn__tile ui-srn__flier";
      flier.innerHTML = card.innerHTML;
      root.append(flier);
      if (typeof flier.animate !== "function") {
        flier.remove();
        const id = this.later(finish, 0);
        onCleanup(() => this.cancelLater(id));
        return;
      }
      const box = (rect: DOMRect) => ({
        left: `${rect.left - rootRect.left}px`,
        top: `${rect.top - rootRect.top}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
      });
      const animation = flier.animate(
        [
          {
            ...box(cardRect),
            opacity: 1,
            borderRadius: "7px",
            boxShadow:
              "0 12px 28px -10px rgba(166, 81, 240, 0.28), 0 0 0 1px rgba(166, 81, 240, 0.06)",
          },
          { offset: 0.55, borderRadius: "7px", opacity: 1 },
          {
            ...box(chipRect),
            opacity: 1,
            borderRadius: "7px",
            boxShadow: "0 0 0 0.5px rgba(0,0,0,0.06), 0 1px 2px rgba(0,0,0,0.05)",
          },
        ],
        {
          duration: FLIGHT_MS,
          easing: "cubic-bezier(0.32, 0.72, 0.24, 1)",
          fill: "forwards",
        },
      );
      animation.onfinish = finish;
      const fallback = this.later(finish, FLIGHT_FALLBACK_MS);
      cleanupAnimation = () => {
        animation.cancel();
        flier.remove();
        this.cancelLater(fallback);
      };
      onCleanup(() => {
        done = true;
        cleanupAnimation();
      });
    });

    afterRenderEffect(() => {
      this.focusTick();
      const key = this.focusKey;
      if (!key) return;
      const node = this.findData(this.root().nativeElement, "chip", key);
      if (node) {
        this.focusKey = null;
        node.focus();
      }
    });
  }

  protected agentStyle(index: number): string {
    return cssText({ "z-index": this.team().length - index });
  }

  protected useWidth(used: number): string {
    return cssText({ width: `${used}%` });
  }

  protected infoStyle(box: OpenInfo): string {
    return cssText({
      left: `${box.left}px`,
      top: `${box.top}px`,
      width: `${INFO_WIDTH}px`,
    });
  }

  protected dayName(day: Day): string {
    return dayName(day);
  }
  protected dayDate(day: Day): string | undefined {
    return dayDate(day);
  }
  protected valueOf(stat: ScheduledStat): string {
    return formatValue(stat.value);
  }
  protected statTitle(stat: ScheduledStat): string {
    const label = stat.label || stat.glyph || "";
    return label.charAt(0).toUpperCase() + label.slice(1);
  }

  protected goneOf(task: ScheduledTask): boolean {
    return this.bookedIds().has(task.id) || this.flight()?.id === task.id;
  }
  protected flyingOf(task: ScheduledTask): boolean {
    return this.flight()?.id === task.id;
  }
  protected taskOpen(task: ScheduledTask): boolean {
    const open = this.open();
    return open?.of.kind === "task" && open.of.id === task.id;
  }
  protected partOpen(part: Part): boolean {
    const open = this.open();
    return open?.of.kind === "card" && open.of.key === part.key;
  }
  protected dimmed(task: ScheduledTask): boolean {
    const agent = this.agent();
    return Boolean(agent && task.agent !== agent);
  }
  protected chipTitle(part: Part): string {
    const title = part.task.title;
    const partText = part.parts > 1 ? ` – part ${part.part} of ${part.parts}` : "";
    return `${title}${partText} · ${pct((part.usage / this.limit()) * 100)}`;
  }

  protected partsOf(cell: number): Part[] {
    return this.byCell()[cell] ?? [];
  }
  protected shownOf(cell: number): Part[] {
    const list = this.partsOf(cell);
    return list.length > MAX_CARDS ? list.slice(0, 1) : list;
  }
  protected extraOf(cell: number): number {
    const list = this.partsOf(cell);
    return list.length > MAX_CARDS ? list.length - 1 : 0;
  }
  protected cellUsed(cell: number): number {
    const flight = this.flight();
    let sum = 0;
    for (const part of this.parts()) {
      if (part.cell === cell && part.key !== flight?.key) sum += part.usage;
    }
    return Math.min(100, (sum / this.limit()) * 100);
  }
  protected cellTitle(cell: number): string {
    return `${pct(this.cellUsed(cell))} of the session limit booked`;
  }
  protected cellSource(cell: number): boolean {
    const drag = this.drag();
    return drag !== null && drag.of.kind === "card" && drag.of.from === cell;
  }
  protected cellLive(cell: number): boolean {
    return this.drag() !== null && !this.cellSource(cell);
  }
  protected cellBlocked(cell: number): boolean {
    return this.cellLive(cell) && !this.fitsHere(cell);
  }
  protected cellOver(cell: number): boolean {
    return this.cellLive(cell) && this.over() === cell && this.fitsHere(cell);
  }
  protected cellWhy(cell: number, blocked: boolean, past: boolean): string | null {
    if (!blocked) return null;
    const list = this.partsOf(cell);
    const remainingPct = Math.max(0, 100 - this.cellUsed(cell));
    if (past) return "Over";
    return list.length >= MAX_CARDS || remainingPct < 1 ? "Full" : `Only ${pct(remainingPct)} left`;
  }

  protected toggleAgent(name: string): void {
    this.interacted.set(true);
    this.agent.update((current) => (current === name ? null : name));
  }

  protected modeKeys(event: KeyboardEvent): void {
    const key = event.key;
    if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "ArrowUp" && key !== "ArrowDown") {
      return;
    }
    event.preventDefault();
    const next = this.mode() === "auto" ? "manual" : "auto";
    this.switchMode(next);
    const current = event.currentTarget;
    if (current instanceof HTMLElement) {
      current.querySelector<HTMLButtonElement>(`[data-mode="${next}"]`)?.focus();
    }
  }

  protected beginTaskDrag(event: PointerEvent, task: ScheduledTask): void {
    const el = event.currentTarget;
    if (!(el instanceof HTMLElement)) return;
    this.beginDrag(event, { kind: "task", id: task.id }, true, el);
  }

  protected beginCardDrag(event: PointerEvent, part: Part, cell: number): void {
    const el = event.currentTarget;
    if (!(el instanceof HTMLElement)) return;
    const movable = cell >= this.nowCell();
    this.beginDrag(
      event,
      { kind: "card", key: part.key, from: cell, usage: part.usage },
      movable,
      el,
    );
  }

  protected onTaskKey(event: KeyboardEvent, task: ScheduledTask): void {
    this.onCardKeyInner(event, { kind: "task", id: task.id }, true);
  }

  protected onCardKey(event: KeyboardEvent, part: Part, cell: number): void {
    const movable = cell >= this.nowCell();
    this.onCardKeyInner(
      event,
      { kind: "card", key: part.key, from: cell, usage: part.usage },
      movable,
    );
  }

  private reset(): void {
    this.clearTimers();
    this.scheduling.set(false);
    this.paused = false;
    this.flight.set(null);
    this.partsState.set(null);
    this.unplaced.set([]);
    this.fresh.set([]);
    this.picked.set(null);
    this.over.set(null);
    this.drag.set(null);
    this.interacted.set(false);
  }

  private later(fn: () => void, ms: number): number {
    const id = window.setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, ms);
    this.timers.add(id);
    return id;
  }

  private cancelLater(id: number): void {
    window.clearTimeout(id);
    this.timers.delete(id);
  }

  private clearTimers(): void {
    for (const id of this.timers) window.clearTimeout(id);
    this.timers.clear();
  }

  private findData(root: HTMLElement, name: "card" | "chip", value: string): HTMLElement | null {
    for (const node of root.querySelectorAll<HTMLElement>(`[data-${name}]`)) {
      if (node.dataset[name] === value) return node;
    }
    return null;
  }

  private taskOf(of: Target): ScheduledTask | undefined {
    if (of.kind === "card") return this.parts().find((part) => part.key === of.key)?.task;
    return this.stackTasks().find((task) => task.id === of.id);
  }

  private requestFocus(key: string): void {
    this.focusKey = key;
    this.focusTick.update((value) => value + 1);
  }

  private fits(cell: number, of: Target | null): boolean {
    if (!of) return false;
    return fitsTarget(
      this.parts(),
      cell,
      of,
      this.cells(),
      this.nowCell(),
      this.limit(),
      this.minPiece(),
      this.stackTasks(),
    );
  }

  protected fitsHere(cell: number): boolean {
    const target = this.drag()?.of ?? null;
    return target !== null && this.fits(cell, target);
  }

  protected scheduleOne(): void {
    if (this.paused) {
      this.scheduling.set(false);
      return;
    }
    const currentParts = this.parts();
    const bookedIds = new Set(currentParts.map((part) => part.task.id));
    const skipped = new Set(this.unplaced());
    const skipNow: string[] = [];
    for (const task of this.stackTasks()) {
      if (bookedIds.has(task.id) || skipped.has(task.id)) continue;
      const state = usedState(currentParts, this.cells());
      const pieces = piecesFor(
        task,
        this.nowCell(),
        state,
        this.limit(),
        this.minPiece(),
        undefined,
        this.nowCell(),
      );
      if (!pieces) {
        skipNow.push(task.id);
        continue;
      }
      if (skipNow.length > 0) {
        this.unplaced.update((current) => [...current, ...skipNow]);
      }
      const made = makeParts(task, pieces, `${task.id}#`);
      const first = made[0];
      if (!first) return;
      const pending: Flight = { id: task.id, key: first.key, rest: made.slice(1) };
      this.partsState.set([...this.parts(), first]);
      this.flight.set(pending);
      return;
    }
    if (skipNow.length > 0) {
      this.unplaced.update((current) => [...current, ...skipNow]);
    }
    this.scheduling.set(false);
    this.onScheduled.emit(this.parts().map((part) => publicPart(part, this.sessionCount())));
    this.live.set("Auto-schedule is done");
  }

  private openDetails(el: HTMLElement, of: Target): void {
    const open = this.open();
    if (open && sameTarget(open.of, of)) {
      this.open.set(null);
      return;
    }
    const root = this.root().nativeElement;
    this.interacted.set(true);
    const rootRect = root.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    this.open.set({
      of,
      left: Math.max(0, Math.min(rect.left - rootRect.left, rootRect.width - INFO_WIDTH)),
      top: rect.bottom - rootRect.top + 6,
    });
  }

  private clearHold(): void {
    this.picked.set(null);
    this.pickedFrom = null;
  }

  private drop(cell: number, of: Target): void {
    const currentParts = this.parts();
    if (of.kind === "card") {
      const part = currentParts.find((item) => item.key === of.key);
      if (!part) return;
      const pieces = piecesFor(
        Object.assign({}, part.task, { usage: part.usage }),
        cell,
        usedState(currentParts, this.cells(), of.key),
        this.limit(),
        this.minPiece(),
        "drop",
        this.nowCell(),
      );
      if (!pieces) return;
      const moved = pieces.map((piece, index) =>
        Object.assign({}, part, {
          key: `${part.key}~${index}`,
          cell: piece.cell,
          usage: piece.usage,
        }),
      );
      const merged = mergeTaskParts(
        [...currentParts.filter((item) => item.key !== of.key), ...moved],
        part.task,
      );
      this.partsState.set(merged.list);
      this.fresh.set(
        merged.made
          .filter((item) => pieces.some((piece) => piece.cell === item.cell))
          .map((item) => item.key),
      );
      this.onMove.emit({
        part: publicPart(part, this.sessionCount()),
        to: cellSlot(cell, this.sessionCount()),
      });
      return;
    }
    const task = this.stackTasks().find((item) => item.id === of.id);
    if (!task || currentParts.some((part) => part.task.id === task.id)) return;
    const pieces = piecesFor(
      task,
      cell,
      usedState(currentParts, this.cells()),
      this.limit(),
      this.minPiece(),
      "drop",
      this.nowCell(),
    );
    if (!pieces) return;
    const made = makeParts(task, pieces, `${task.id}#`);
    const merged = mergeTaskParts([...currentParts, ...made], task);
    this.partsState.set(merged.list);
    this.fresh.set(merged.made.map((item) => item.key));
    this.onPlace.emit({
      task,
      parts: made.map((part) => publicPart(part, this.sessionCount())),
    });
  }

  private clearPick(): void {
    this.clearHold();
    this.over.set(null);
    this.drag.set(null);
  }

  private pick(of: Target, el: HTMLElement): void {
    if (this.scheduling()) {
      this.paused = true;
      this.mode.set("manual");
    }
    this.interacted.set(true);
    this.open.set(null);
    let aim = Math.max(0, this.nowCell());
    if (of.kind === "card") {
      aim = of.from;
    } else {
      for (let cell = this.nowCell(); cell < this.cells(); cell += 1) {
        if (this.fits(cell, of)) {
          aim = cell;
          break;
        }
      }
    }
    const next: Picked = { of, at: aim };
    this.picked.set(next);
    this.pickedFrom = el;
    this.over.set(null);
    this.drag.set(null);
    this.live.set(
      `Picked up ${this.taskOf(of)?.title ?? "the task"}. Arrow keys choose a session, Space drops it, Escape cancels. ${dayLabel(
        this.days(),
        Math.floor(aim / this.sessionCount()),
      )}, ${this.sessions()[aim % this.sessionCount()]}.`,
    );
  }

  private pickedKey(event: KeyboardEvent): void {
    const current = this.picked();
    if (!current) return;
    const sessionCount = this.sessionCount();
    const cells = this.cells();
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      const step = event.key === "ArrowRight" ? sessionCount : -sessionCount;
      const next = current.at + step;
      if (next >= 0 && next < cells) {
        const updated: Picked = { of: current.of, at: next };
        this.picked.set(updated);
        this.over.set(null);
        this.live.set(
          `${dayLabel(this.days(), Math.floor(next / sessionCount))}, ${
            this.sessions()[next % sessionCount]
          } – ${this.fits(next, current.of) ? "room to drop" : `can't drop, ${this.blockedReason(next, current.of)}`}`,
        );
      }
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next = current.at + step;
      if (next >= 0 && next < cells) {
        const updated: Picked = { of: current.of, at: next };
        this.picked.set(updated);
        this.over.set(null);
        this.live.set(
          `${dayLabel(this.days(), Math.floor(next / sessionCount))}, ${
            this.sessions()[next % sessionCount]
          } – ${this.fits(next, current.of) ? "room to drop" : `can't drop, ${this.blockedReason(next, current.of)}`}`,
        );
      }
    } else if (event.key === " " || event.key === "Enter") {
      if (this.fits(current.at, current.of)) {
        const label = `${dayLabel(this.days(), Math.floor(current.at / sessionCount))}, ${
          this.sessions()[current.at % sessionCount]
        }`;
        this.drop(current.at, current.of);
        if (current.of.kind === "card") {
          this.requestFocus(`${this.taskOf(current.of)?.id}@${current.at}`);
        } else {
          this.requestFocus(`${current.of.id}@${current.at}`);
        }
        this.live.set(`Moved to ${label}`);
        this.clearPick();
      } else {
        this.live.set(`Can't drop here – ${this.blockedReason(current.at, current.of)}`);
      }
    } else if (event.key === "Escape" || event.key === "Tab") {
      if (event.key === "Escape") {
        this.pickedFrom?.focus();
        this.live.set("Cancelled – it's back where it was");
      }
      this.clearPick();
      if (event.key === "Tab") return;
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  }

  private blockedReason(cell: number, of: Target): string {
    if (of.kind === "card" && cell === of.from) return "it's already here";
    if (cell < this.nowCell()) return "that session is over";
    const own = of.kind === "card" ? of.key : null;
    const count = this.partsOf(cell).filter((part) => part.key !== own).length;
    if (count >= MAX_CARDS) return "it's full";
    return "not enough of its limit left";
  }

  private onCardKeyInner(event: KeyboardEvent, of: Target, movable: boolean): void {
    if (event.target !== event.currentTarget || this.picked() !== null) return;
    const el = event.currentTarget;
    if (!(el instanceof HTMLElement)) return;
    if (event.key === "Enter") {
      event.preventDefault();
      this.openDetails(el, of);
      return;
    }
    if (event.key === " " && movable) {
      event.preventDefault();
      this.pick(of, el);
    }
  }

  private beginDrag(event: PointerEvent, of: Target, movable: boolean, el: HTMLElement): void {
    if (event.button !== 0) return;
    const root = this.root().nativeElement;
    this.dragCleanup?.();
    event.preventDefault();
    const rect = el.getBoundingClientRect();
    const autoHold = of.kind === "task" && this.scheduling() && !this.paused;
    if (autoHold) this.paused = true;
    const startX = event.clientX;
    const startY = event.clientY;
    const offsetX = event.clientX - rect.left;
    const offsetY = event.clientY - rect.top;
    let ghost: HTMLElement | null = null;
    let dragging = false;
    let lastOver: number | null = null;

    const onPointerMove = (moveEvent: PointerEvent) => {
      if (!dragging) {
        if (
          !movable ||
          Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) < HOLD_PX
        ) {
          return;
        }
        this.open.set(null);
        if (this.scheduling() || autoHold) {
          this.paused = true;
          this.mode.set("manual");
        }
        const clone = el.cloneNode(true);
        if (!(clone instanceof HTMLElement)) return;
        ghost = clone;
        ghost.removeAttribute("data-chip");
        ghost.removeAttribute("data-card");
        ghost.classList.add("ui-srn__ghost");
        ghost.style.width = `${rect.width}px`;
        root.append(ghost);
        this.interacted.set(true);
        this.drag.set({ of });
        dragging = true;
      }
      if (!ghost) return;
      moveEvent.preventDefault();
      const rootRect = root.getBoundingClientRect();
      ghost.style.transform = `translate(${moveEvent.clientX - rootRect.left - offsetX}px, ${
        moveEvent.clientY - rootRect.top - offsetY
      }px) rotate(-1.5deg)`;
      const hit =
        typeof document.elementFromPoint === "function"
          ? document.elementFromPoint(moveEvent.clientX, moveEvent.clientY)
          : null;
      const cell = hit instanceof Element ? hit.closest<HTMLElement>("[data-cell]") : null;
      const next =
        cell && root.contains(cell) && cell.dataset.cell !== undefined
          ? Number(cell.dataset.cell)
          : null;
      lastOver = next;
      this.over.set(next);
    };

    const finish = (upEvent: PointerEvent | null) => {
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onCancel);
      document.removeEventListener("keydown", onEscape);
      window.removeEventListener("blur", onCancel);
      this.dragCleanup = null;
      if (!dragging) {
        if (autoHold && this.mode() === "auto" && this.paused) {
          this.paused = false;
          if (!this.scheduling() && this.remaining() > 0) {
            this.scheduling.set(true);
            this.scheduleOne();
          }
        }
        if (upEvent) this.openDetails(el, of);
        return;
      }
      if (ghost) {
        if (upEvent && lastOver !== null && this.fits(lastOver, of)) {
          ghost.remove();
          this.drop(lastOver, of);
        } else {
          const rootRect = root.getBoundingClientRect();
          const back = el.getBoundingClientRect();
          const node = ghost;
          if (typeof node.animate === "function") {
            node
              .animate(
                [
                  { transform: node.style.transform },
                  {
                    transform: `translate(${back.left - rootRect.left}px, ${
                      back.top - rootRect.top
                    }px)`,
                  },
                ],
                {
                  duration: 260,
                  easing: "cubic-bezier(0.32, 0.72, 0.24, 1)",
                  fill: "forwards",
                },
              )
              .addEventListener("finish", () => node.remove());
          } else {
            node.remove();
          }
          this.later(() => node.remove(), 400);
        }
      }
      this.drag.set(null);
      this.over.set(null);
      this.clearPick();
    };

    const onUp = (upEvent: PointerEvent) => finish(upEvent);
    const onCancel = () => finish(null);
    const onEscape = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key === "Escape") finish(null);
    };

    document.addEventListener("pointermove", onPointerMove);
    document.addEventListener("pointerup", onUp);
    document.addEventListener("pointercancel", onCancel);
    document.addEventListener("keydown", onEscape);
    window.addEventListener("blur", onCancel);
    this.dragCleanup = () => {
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onCancel);
      document.removeEventListener("keydown", onEscape);
      window.removeEventListener("blur", onCancel);
      this.dragCleanup = null;
    };
  }

  protected switchMode(next: "auto" | "manual"): void {
    if (next === this.mode()) return;
    this.interacted.set(true);
    this.mode.set(next);
    if (next === "auto") {
      this.paused = false;
      if (!this.scheduling() && this.remaining() > 0) {
        this.scheduling.set(true);
        this.scheduleOne();
      }
      return;
    }
    this.paused = true;
    this.clearTimers();
    this.scheduling.set(false);
    this.flight.set(null);
    this.clearPick();
    this.unplaced.set([]);
    this.fresh.set([]);
    this.partsState.set(this.parts().filter((part) => part.booked || part.manual));
  }
}

function sameTarget(a: Target, b: Target): boolean {
  if (a.kind === "card" && b.kind === "card") return a.key === b.key;
  return a.kind === "task" && b.kind === "task" && a.id === b.id;
}
