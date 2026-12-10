import { NgTemplateOutlet } from "@angular/common";
import {
  afterNextRender,
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  TemplateRef,
  viewChild,
} from "@angular/core";
import { Switch as UiSwitch } from "@ui-sdk/angular/switch";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/memory-graph/memory-graph.css";

export type MemoryArtifactKind =
  | "file"
  | "folder"
  | "code"
  | "md"
  | "doc"
  | "sheet"
  | "csv"
  | "pdf"
  | "image"
  | "design"
  | "calendar"
  | "mail"
  | "chat"
  | "link";

export interface MemoryArtifact {
  name: string;
  kind?: MemoryArtifactKind;
  logo?: TemplateRef<unknown>;
  href?: string;
}

export interface Memory {
  id: string;
  text: string;
  source?: string;
  tag?: string;
  artifact?: MemoryArtifact;
  via?: string;
  replaces?: string;
  outdated?: boolean;
  related?: string[];
  learned?: number;
  uses?: number;
  disabled?: boolean;
}

export interface MemoryTool {
  id: string;
  name: string;
  logo?: TemplateRef<unknown>;
  access: string;
  scope?: string;
  note?: string;
  used?: number;
  calls?: number;
  disabled?: boolean;
}

export interface MemoryGraphAgent {
  id: string;
  name: string;
  subtitle?: string;
  logo?: TemplateRef<unknown>;
}

export interface MemoryGraphProps {
  agent: MemoryGraphAgent;
  memories: Memory[];
  tools: MemoryTool[];
  using?: string[];
  recalling?: string[];
  onToggle?: (kind: "memory" | "tool", id: string, enabled: boolean) => void;
  onForget?: (memory: Memory) => void;
  catalog?: MemoryTool[];
  onAddTool?: (tool: MemoryTool) => void;
  onAddFiles?: (files: File[]) => void;
  onSelect?: (memory: Memory | null) => void;
  title?: string;
  now?: number;
  renderDate?: (ms: number) => string;
  className?: string;
}

type Side = "memory" | "tool";

type CardState =
  | { kind: "memory"; id: string }
  | { kind: "tool"; id: string }
  | { kind: "more"; side: Side }
  | { kind: "add" };

interface Flight {
  key: string;
  d: string;
  to: string;
  id: string;
  learning: boolean;
}

interface Entry {
  key: string;
  side: Side;
  node: "memory" | "tool" | "more";
  slot: number;
  memory?: Memory;
  tool?: MemoryTool;
  more?: number;
  left: number;
  top: number;
  width: number;
  edge: "left" | "right" | "top" | "bottom";
  from: [number, number];
  d: string;
}

interface Point {
  to: [number, number];
  control?: [number, number];
}

const SPOTS = 6;
const VISIBLE_WITH_MORE = 5;
const NODE_H = 74;
const NODE_W_MAX = 208;
const NODE_W_MIN = 172;
const AGENT_W = 224;
const AGENT_H = 100;
const AGENT_H_NO_TOOLS = 66;
const WIDE_AT = 640;
const RING_ANGLES = [
  (30 * Math.PI) / 180,
  (60 * Math.PI) / 180,
  (80 * Math.PI) / 180,
  (100 * Math.PI) / 180,
  (120 * Math.PI) / 180,
  (150 * Math.PI) / 180,
] as const;
const RING_RADIUS = Math.max(
  236,
  96 /
    Math.min(
      Math.cos(RING_ANGLES[0]) - Math.cos(RING_ANGLES[1]),
      Math.cos(RING_ANGLES[1]) - Math.cos(RING_ANGLES[2]),
      Math.cos(RING_ANGLES[2]) - Math.cos(RING_ANGLES[3]),
      Math.cos(RING_ANGLES[3]) - Math.cos(RING_ANGLES[4]),
      Math.cos(RING_ANGLES[4]) - Math.cos(RING_ANGLES[5]),
    ),
);
const STAGE_H = Math.round(2 * RING_RADIUS * Math.cos(RING_ANGLES[0]) + NODE_H + 8);
const NARROW_AGENT_W = 264;
const NARROW_NODE_X = 28;
const NARROW_ROW_H = NODE_H + 8;
const CORNER = 8;

const NO_IDS: string[] = [];
const NO_TOOLS: MemoryTool[] = [];

function isMemory(item: Memory | MemoryTool): item is Memory {
  return "text" in item;
}

const KIND_LABEL: Record<MemoryArtifactKind, string> = {
  file: "File",
  folder: "Folder",
  code: "Code",
  md: "Markdown",
  doc: "Word",
  sheet: "Excel",
  csv: "Google Sheets",
  pdf: "PDF",
  image: "Image",
  design: "Figma",
  calendar: "Google Calendar",
  mail: "Gmail",
  chat: "Chat",
  link: "Link",
};

const EXT_KIND: Record<string, MemoryArtifactKind> = {
  xls: "sheet",
  xlsx: "sheet",
  numbers: "sheet",
  csv: "csv",
  doc: "doc",
  docx: "doc",
  pages: "doc",
  txt: "doc",
  md: "md",
  mdx: "md",
  pdf: "pdf",
  png: "image",
  jpg: "image",
  jpeg: "image",
  gif: "image",
  webp: "image",
  svg: "image",
  fig: "design",
  ics: "calendar",
  eml: "mail",
  js: "code",
  ts: "code",
  tsx: "code",
  py: "code",
  json: "code",
};

function artifactKind(artifact: MemoryArtifact): MemoryArtifactKind {
  if (artifact.kind) return artifact.kind;
  if (/^https?:|\.(com|app|io|dev|org)(\/|$)/i.test(artifact.name)) return "link";
  return EXT_KIND[artifact.name.split(".").pop()?.toLowerCase() ?? ""] ?? "file";
}

const DEFAULT_FORMAT_DATE = (ms: number): string =>
  new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** The agent avatar: nine cells seeded from its id, at least five lit. */
function pixelCells(id: string): number[] {
  let seed = 0;
  for (const character of id) seed = (seed * 31 + character.charCodeAt(0)) >>> 0;
  for (let round = 0; round < 64; round += 1) {
    const bits = (seed >> (round % 26)) & 63;
    const cells = [0, 1, 2].flatMap((column) => {
      const left = (bits >> (column * 2)) & 1;
      const right = (bits >> (column * 2 + 1)) & 1;
      return [left, right, left];
    });
    if (cells.filter(Boolean).length >= 5) return cells;
    seed = (seed * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function timeAgo(ms: number): string | null {
  if (!Number.isFinite(ms)) return null;
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours}h ago` : `${Math.round(hours / 24)}d ago`;
}

function isOutdated(memory: Memory, replaced: Set<string>): boolean {
  return memory.outdated === true || (memory.outdated !== false && replaced.has(memory.id));
}

function letter(name: string): string {
  return name.trim().slice(0, 1).toUpperCase();
}

const PIXEL_CELL_KEYS = ["a", "b", "c", "d", "e", "f", "g", "h", "i"] as const;

const FLIGHT_PATH_INDEXES = [0, 1, 2, 3, 4, 5, 6, 7] as const;

/** Horizontal elbow: from the agent edge to the node's edge, turning at `midX`. */
function horizontalPath(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  midX: number,
): string {
  const dy = endY - startY;
  if (Math.abs(dy) < 2) return `M${startX} ${startY}H${endX}`;
  const out = Math.sign(midX - startX) || 1;
  const back = Math.sign(endX - midX) || 1;
  const turn = Math.sign(dy);
  const corner = Math.max(
    0,
    Math.min(CORNER, Math.abs(dy) / 2, Math.abs(midX - startX), Math.abs(endX - midX)),
  );
  return `M${startX} ${startY}H${midX - out * corner}Q${midX} ${startY} ${midX} ${startY + turn * corner}V${endY - turn * corner}Q${midX} ${endY} ${midX + back * corner} ${endY}H${endX}`;
}

/** Vertical elbow from an agent-side anchor to the node's horizontal centre. */
function verticalPath(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  laneY: number,
): string {
  const dx = endX - startX;
  if (Math.abs(dx) < 2) return `M${startX} ${startY}V${endY}`;
  const out = Math.sign(laneY - startY) || 1;
  const back = Math.sign(endY - laneY) || 1;
  const across = Math.sign(dx);
  const corner = Math.max(
    0,
    Math.min(CORNER, Math.abs(dx) / 2, Math.abs(laneY - startY), Math.abs(endY - laneY)),
  );
  return `M${startX} ${startY}V${laneY - out * corner}Q${startX} ${laneY} ${startX + across * corner} ${laneY}H${endX - across * corner}Q${endX} ${laneY} ${endX} ${laneY + back * corner}V${endY}`;
}

/** Narrow stack: down from the agent corner, then straight into the row. */
function elbowPath(startX: number, startY: number, endX: number, endY: number): string {
  const radius = Math.max(0, Math.min(CORNER, (endX - startX) / 2, (endY - startY) / 2));
  if (endX - startX < 2) return `M${startX} ${startY}V${endY}`;
  return `M${startX} ${startY}V${endY - radius}Q${startX} ${endY} ${startX + radius} ${endY}H${endX}`;
}

/** Spot order, filled from the middle out: 2, 3, 1, 4, 0, 5. */
function middleOut(count: number): number[] {
  const centre = (count - 1) / 2;
  return Array.from({ length: count }, (_, index) => index).toSorted(
    (a, b) => Math.abs(a - centre) - Math.abs(b - centre) || a - b,
  );
}

function nodeWidth(width: number): number {
  return Math.round(Math.min(NODE_W_MAX, Math.max(NODE_W_MIN, (width - AGENT_W) / 2.5)));
}

function ringBox(width: number, slot: number, outward: -1 | 1, height: number) {
  const angle = RING_ANGLES[slot] ?? RING_ANGLES[0];
  const size = nodeWidth(width);
  return {
    width: size,
    left: Math.round(width / 2 + outward * (width / 2 - size / 2 - 2) * Math.sin(angle) - size / 2),
    top: Math.round(height / 2 - RING_RADIUS * Math.cos(angle) - NODE_H / 2),
  };
}

function anchorMap(
  agent: { left: number; top: number; width: number; height: number },
  nodes: Entry[],
): Map<string, number> {
  const anchors = new Map<string, number>();
  const side = (left: boolean) =>
    nodes
      .filter((node) =>
        left
          ? node.left + node.width <= agent.left - 16
          : node.left >= agent.left + agent.width + 16,
      )
      .toSorted((a, b) => a.top - b.top);
  for (const group of [side(true), side(false)]) {
    group.forEach((node, index) => {
      anchors.set(
        node.key,
        Math.round(
          group.length === 1
            ? agent.top + agent.height / 2
            : agent.top + 18 + (index * (agent.height - 36)) / (group.length - 1),
        ),
      );
    });
  }
  for (const node of nodes) {
    if (!anchors.has(node.key)) {
      anchors.set(
        node.key,
        Math.round(
          Math.min(
            agent.left + agent.width - 20,
            Math.max(agent.left + 20, node.left + node.width / 2),
          ),
        ),
      );
    }
  }
  return anchors;
}

function connector(
  agent: { left: number; top: number; width: number; height: number },
  node: { left: number; top: number; width: number },
  anchor: number,
): { d: string; from: [number, number]; edge: Entry["edge"] } {
  const centreY = node.top + NODE_H / 2;
  const centreX = node.left + node.width / 2;
  if (node.left + node.width <= agent.left - 16) {
    const midX = Math.round(node.left + node.width + (agent.left - node.left - node.width) / 2);
    return {
      d: horizontalPath(agent.left, anchor, node.left + node.width, centreY, midX),
      from: [agent.left, anchor],
      edge: "right",
    };
  }
  if (node.left >= agent.left + agent.width + 16) {
    const midX = Math.round(agent.left + agent.width + (node.left - agent.left - agent.width) / 2);
    return {
      d: horizontalPath(agent.left + agent.width, anchor, node.left, centreY, midX),
      from: [agent.left + agent.width, anchor],
      edge: "left",
    };
  }
  if (node.top + NODE_H <= agent.top) {
    const laneY = Math.round(Math.min(node.top + NODE_H + 14, (node.top + NODE_H + agent.top) / 2));
    return {
      d: verticalPath(anchor, agent.top, centreX, node.top + NODE_H, laneY),
      from: [anchor, agent.top],
      edge: "bottom",
    };
  }
  const laneY = Math.round(Math.max(node.top - 14, (agent.top + agent.height + node.top) / 2));
  return {
    d: verticalPath(anchor, agent.top + agent.height, centreX, node.top, laneY),
    from: [anchor, agent.top + agent.height],
    edge: "top",
  };
}

/** Link between two memories: skips out to the left of the leftmost card. */
function linkPath(a: Entry, b: Entry, index: number): string {
  const startX = a.left;
  const endX = b.left;
  const midX = Math.min(startX, endX) - 14 - index * 7;
  return horizontalPath(startX, a.top + NODE_H / 2, endX, b.top + NODE_H / 2, midX);
}

/** Walk a path backwards – a memory learned through a tool lights from the tool, not the agent. */
function reversePath(d: string): string {
  const commands = d.match(/[MHVQL][^MHVQL]*/g) ?? [];
  const points: Point[] = [];
  let x = 0;
  let y = 0;
  for (const command of commands) {
    const [a = 0, b = 0, endX = 0, endY = 0] = command
      .slice(1)
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    const kind = command[0];
    if (kind === "Q") {
      points.push({ control: [a, b], to: [endX, endY] });
      x = endX;
      y = endY;
      continue;
    }
    if (kind === "M" || kind === "L") {
      x = a;
      y = b;
    } else if (kind === "H") {
      x = a;
    } else if (kind === "V") {
      y = a;
    }
    points.push({ to: [x, y] });
  }
  if (points.length === 0) return d;
  const last = points[points.length - 1];
  let result = `M${last?.to[0]} ${last?.to[1]}`;
  for (let index = points.length - 1; index > 0; index -= 1) {
    const to = points[index - 1]?.to;
    const control = points[index]?.control;
    result += control
      ? `Q${control[0]} ${control[1]} ${to?.[0]} ${to?.[1]}`
      : `L${to?.[0]} ${to?.[1]}`;
  }
  return result;
}

const px = (value: number) => `${value}px`;

function hasOutput(output: object): boolean {
  const listeners = (output as unknown as { listeners?: unknown[] | null }).listeners;
  return Array.isArray(listeners) && listeners.length > 0;
}

@Component({
  selector: "dz-mgc-file",
  styles: [":where(:host) { display: contents; }"],
  imports: [NgTemplateOutlet],
  template: `
    @if (artifact().logo; as logo) {
      <ng-container *ngTemplateOutlet="logo" />
    } @else {
      @switch (kind()) {
        @case ("chat") {
          <svg viewBox="0 0 24 24">
            <path
              d="M9 3.5h9A3 3 0 0 1 21 6.5v6a3 3 0 0 1-3 3h-.5V18l-3-2.5H9a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3Z"
              fill="#00A1FF"
            />
            <path
              d="M3 9.5a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v5.5a3 3 0 0 1-3 3H9.2L5.5 21v-3H6a3 3 0 0 1-3-3z"
              fill="#3CC7FF"
            />
          </svg>
        }
        @case ("mail") {
          <svg viewBox="0 0 24 24">
            <rect x="2" y="4" width="20" height="16" rx="3" fill="#5B8DEF" />
            <path
              d="m4 7 8 6 8-6"
              fill="none"
              stroke="#fff"
              stroke-width="1.6"
              stroke-linecap="round"
            />
          </svg>
        }
        @case ("link") {
          <svg viewBox="0 0 24 24">
            <path
              d="M10 14a4 4 0 0 0 5.7 0l2.6-2.6a4 4 0 0 0-5.7-5.7L11.4 7"
              fill="none"
              stroke="#8A8F98"
              stroke-width="1.8"
              stroke-linecap="round"
            />
            <path
              d="M14 10a4 4 0 0 0-5.7 0l-2.6 2.6a4 4 0 0 0 5.7 5.7l1.2-1.2"
              fill="none"
              stroke="#8A8F98"
              stroke-width="1.8"
              stroke-linecap="round"
            />
          </svg>
        }
        @case ("doc") {
          <svg viewBox="0 0 32 32">
            <path
              d="M28.806 3H9.705A1.192 1.192 0 0 0 8.512 4.191V9.5L19.581 12.75 30 9.5V4.191A1.192 1.192 0 0 0 28.806 3Z"
              fill="#41A5EE"
            />
            <path d="M30 9.5H8.512V16l11.069 1.95L30 16Z" fill="#2B7CD3" />
            <path d="M8.512 16v6.5l10.418 1.3L30 22.5V16Z" fill="#185ABD" />
            <path
              d="M9.705 29h19.1A1.192 1.192 0 0 0 30 27.809V22.5H8.512v5.309A1.192 1.192 0 0 0 9.705 29Z"
              fill="#103F91"
            />
            <rect x="2" y="8" width="16" height="16" rx="1.19" fill="#185ABD" />
            <path
              d="M7.05 19.1c.04.27.06.5.07.7h.03c.02-.19.05-.42.1-.69l.11-.6 1.24-5.33h1.6l1.29 5.25c.07.31.13.62.16.94h.03c.03-.31.07-.61.12-.91l1.03-5.28h1.46l-1.8 7.64h-1.71l-1.23-5.07a7.6 7.6 0 0 1-.12-.62 5.6 5.6 0 0 1-.06-.4h-.02l-.08.44c-.03.17-.07.36-.11.56l-1.15 5.09H6.39l-1.84-7.64h1.5l1.13 5.35c.03.11.05.25.07.42Z"
              fill="#fff"
            />
          </svg>
        }
        @case ("md") {
          <svg viewBox="0 0 32 32">
            <path
              d="M28.806 3H9.705A1.192 1.192 0 0 0 8.512 4.191V9.5L19.581 12.75 30 9.5V4.191A1.192 1.192 0 0 0 28.806 3Z"
              fill="#41A5EE"
            />
            <path d="M30 9.5H8.512V16l11.069 1.95L30 16Z" fill="#2B7CD3" />
            <path d="M8.512 16v6.5l10.418 1.3L30 22.5V16Z" fill="#185ABD" />
            <path
              d="M9.705 29h19.1A1.192 1.192 0 0 0 30 27.809V22.5H8.512v5.309A1.192 1.192 0 0 0 9.705 29Z"
              fill="#103F91"
            />
            <rect x="2" y="8" width="16" height="16" rx="1.19" fill="#185ABD" />
            <path
              d="M7.05 19.1c.04.27.06.5.07.7h.03c.02-.19.05-.42.1-.69l.11-.6 1.24-5.33h1.6l1.29 5.25c.07.31.13.62.16.94h.03c.03-.31.07-.61.12-.91l1.03-5.28h1.46l-1.8 7.64h-1.71l-1.23-5.07a7.6 7.6 0 0 1-.12-.62 5.6 5.6 0 0 1-.06-.4h-.02l-.08.44c-.03.17-.07.36-.11.56l-1.15 5.09H6.39l-1.84-7.64h1.5l1.13 5.35c.03.11.05.25.07.42Z"
              fill="#fff"
            />
          </svg>
        }
        @case ("sheet") {
          <svg viewBox="0 0 32 32">
            <path
              d="M19.581 15.35 8.512 13.4v14.409A1.192 1.192 0 0 0 9.705 29h19.1A1.192 1.192 0 0 0 30 27.809V22.5Z"
              fill="#185C37"
            />
            <path
              d="M19.581 3H9.705A1.192 1.192 0 0 0 8.512 4.191V9.5L19.581 16l5.861 1.95L30 16V9.5Z"
              fill="#21A366"
            />
            <path d="M8.512 9.5h11.069V16H8.512Z" fill="#107C41" />
            <path d="M28.806 3h-9.225v6.5H30V4.191A1.192 1.192 0 0 0 28.806 3Z" fill="#33C481" />
            <path d="M19.581 16H30v6.5H19.581Z" fill="#107C41" />
            <rect x="2" y="8" width="16" height="16" rx="1.19" fill="#107C41" />
            <path
              d="m5.9 20.4 3.27-5.07-3-5.04h2.4l1.64 3.2c.15.3.25.53.3.68h.02c.1-.24.22-.46.34-.7l1.75-3.18h2.21l-3.07 5.01 3.15 5.1h-2.36l-1.89-3.54a2.86 2.86 0 0 1-.22-.47h-.03a2.2 2.2 0 0 1-.22.46l-1.95 3.55Z"
              fill="#fff"
            />
          </svg>
        }
        @case ("csv") {
          <svg viewBox="0 0 32 32">
            <path
              d="M19.581 15.35 8.512 13.4v14.409A1.192 1.192 0 0 0 9.705 29h19.1A1.192 1.192 0 0 0 30 27.809V22.5Z"
              fill="#185C37"
            />
            <path
              d="M19.581 3H9.705A1.192 1.192 0 0 0 8.512 4.191V9.5L19.581 16l5.861 1.95L30 16V9.5Z"
              fill="#21A366"
            />
            <path d="M8.512 9.5h11.069V16H8.512Z" fill="#107C41" />
            <path d="M28.806 3h-9.225v6.5H30V4.191A1.192 1.192 0 0 0 28.806 3Z" fill="#33C481" />
            <path d="M19.581 16H30v6.5H19.581Z" fill="#107C41" />
            <rect x="2" y="8" width="16" height="16" rx="1.19" fill="#107C41" />
            <path
              d="m5.9 20.4 3.27-5.07-3-5.04h2.4l1.64 3.2c.15.3.25.53.3.68h.02c.1-.24.22-.46.34-.7l1.75-3.18h2.21l-3.07 5.01 3.15 5.1h-2.36l-1.89-3.54a2.86 2.86 0 0 1-.22-.47h-.03a2.2 2.2 0 0 1-.22.46l-1.95 3.55Z"
              fill="#fff"
            />
          </svg>
        }
        @case ("pdf") {
          <svg viewBox="0 0 24 24">
            <rect x="2" y="2" width="20" height="20" rx="5" fill="#B30B00" />
            <path
              d="M17.6 14.05c-.62-.63-2.3-.37-2.7-.32-.6-.57-1-1.27-1.15-1.52.21-.62.36-1.24.37-1.9 0-.57-.23-1.19-.87-1.19-.23 0-.45.14-.57.33-.28.48-.17 1.45.27 2.45a15.7 15.7 0 0 1-1.03 2.58c-.95.37-2.95 1.29-3.14 2.3-.06.3.04.6.27.79.23.18.5.25.78.25 1.13 0 2.26-1.55 3.03-2.89.65-.21 1.67-.52 2.69-.7 1.2 1.06 2.25 1.23 2.79 1.23.73 0 1-.32 1.08-.53.15-.37.03-.78-.1-.88Zm-.75.52c-.04.22-.26.37-.6.37-.08 0-.17-.01-.26-.04-.61-.15-1.18-.45-1.67-.85.41-.06 1.34-.15 2.01 0 .26.07.53.23.52.52Zm-4.22-5.13c.04-.07.12-.11.2-.11.21 0 .25.25.25.46-.02.48-.11.95-.27 1.41-.35-.92-.28-1.56-.18-1.76Zm-.04 4.39c.25-.48.6-1.37.73-1.74.28.47.75 1.02 1 1.27 0 .02-.98.21-1.73.47Zm-1.84 1.24c-.72 1.18-1.46 1.93-1.86 1.93a.38.38 0 0 1-.21-.06.32.32 0 0 1-.12-.28c.05-.43.88-1.05 2.19-1.59Z"
              fill="#fff"
            />
          </svg>
        }
        @default {
          <svg viewBox="0 0 24 24">
            <path d="M6 2h8l4 4v16H6z" fill="#E8EAED" />
            <path d="M14 2v4h4" fill="#C7CBD1" />
            <path
              d="M8.5 12h7M8.5 16h7"
              stroke="#B4B8BF"
              stroke-width="1.4"
              stroke-linecap="round"
            />
          </svg>
        }
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class FileGlyph {
  readonly artifact = input.required<MemoryArtifact>();
  protected readonly kind = computed(() => artifactKind(this.artifact()));
}

@Component({
  selector: "dz-memory-graph",
  imports: [FileGlyph, NgTemplateOutlet, UiSwitch],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <section #root [attr.class]="rootClass()" [attr.aria-label]="rootLabel()">
      @if (title()) {
        <div class="ui-mgc__bar">
          <p class="ui-mgc__title" dir="auto" [attr.title]="title()">{{ title() }}</p>
          <p class="ui-mgc__sum">
            <span>{{ countLabel() }}</span>
            @if (tools().length > 0) {
              <span>{{ tools().length === 1 ? "1 tool" : tools().length + " tools" }}</span>
            }
          </p>
        </div>
      }
      <div
        class="ui-mgc__stage"
        [attr.data-wide]="view().wide ? '' : null"
        [attr.style]="stageStyle()"
      >
        <svg
          class="ui-mgc__lines"
          [attr.width]="view().stageWidth"
          [attr.height]="view().stageHeight"
          aria-hidden="true"
        >
          @for (entry of view().entries; track entry.key) {
            <path
              class="ui-mgc__line"
              [attr.data-hot]="hotKeys().has(entry.key) ? '' : null"
              [attr.data-lit]="
                entry.node === 'tool' && entry.tool?.id === linkedToolId() ? '' : null
              "
              [attr.data-old]="entryOld(entry)"
              [attr.data-wait]="waitingKeys().has(entry.key) ? '' : null"
              [attr.data-off]="lineOff(entry)"
              [attr.d]="entry.d"
            />
          }
          @for (link of links(); track link.key) {
            <path
              class="ui-mgc__link"
              [attr.data-replace]="link.replace ? '' : null"
              [attr.d]="link.d"
            />
          }
        </svg>
        <svg
          class="ui-mgc__lines ui-mgc__dots"
          [attr.width]="view().stageWidth"
          [attr.height]="view().stageHeight"
          aria-hidden="true"
        >
          @for (point of dots(); track point.key) {
            <circle class="ui-mgc__ring" [attr.cx]="point.x" [attr.cy]="point.y" r="3" />
          }
        </svg>
        <svg
          #light
          class="ui-mgc__lines ui-mgc__light"
          [attr.width]="view().stageWidth"
          [attr.height]="view().stageHeight"
          aria-hidden="true"
        >
          @for (flight of flights(); track flight.key) {
            @for (index of flightPathIndexes; track index) {
              <path [attr.d]="flight.d" [attr.data-flight]="flight.key" />
            }
          }
        </svg>

        <button
          #agentNode
          type="button"
          class="ui-mgc__node ui-mgc__agent"
          [attr.aria-haspopup]="interactive() ? 'dialog' : null"
          [attr.aria-expanded]="interactive() ? (card()?.kind === 'add' ? 'true' : 'false') : null"
          [attr.aria-label]="agentLabel()"
          [attr.data-static]="interactive() ? null : ''"
          [attr.data-open]="card()?.kind === 'add' ? '' : null"
          [attr.style]="agentStyle()"
          (click)="onAgentClick($event)"
          (keydown)="onAgentKeyDown($event)"
        >
          <span class="ui-mgc__agent-top">
            <span class="ui-mgc__avatar">
              @if (agent().logo; as logo) {
                <ng-container *ngTemplateOutlet="logo" />
              } @else {
                <span class="ui-mgc__mark" [attr.data-busy]="busy() ? '' : null" aria-hidden="true">
                  @for (on of agentCells(); track $index; let cell = $index) {
                    <i [attr.data-on]="on ? '' : null" [attr.style]="cellStyle(cell)"></i>
                  }
                </span>
              }
            </span>
            <span class="ui-mgc__who">
              <span class="ui-mgc__name" dir="auto" [attr.title]="agent().name">{{
                agent().name
              }}</span>
              @if (busy()) {
                <span class="ui-mgc__status" data-live="" [attr.title]="status()">{{
                  status()
                }}</span>
              } @else {
                <span class="ui-mgc__status" dir="auto" [attr.title]="agent().subtitle ?? status()">
                  {{ agent().subtitle ?? status() }}
                </span>
              }
            </span>
          </span>
          @if (tools().length > 0) {
            <span class="ui-mgc__agent-tools" [attr.aria-label]="agentToolsLabel()">
              @for (tool of agentToolList(); track tool.id) {
                <span
                  class="ui-mgc__agent-tool"
                  [attr.title]="tool.name"
                  [attr.data-on]="activeTools().some((item) => item.id === tool.id) ? '' : null"
                  [attr.data-off]="!enabled('tool', tool.id, tool.disabled) ? '' : null"
                >
                  @if (tool.logo; as logo) {
                    <ng-container *ngTemplateOutlet="logo" />
                  } @else {
                    <span class="ui-mgc__letter">{{ letter(tool.name) }}</span>
                  }
                </span>
              }
              @if (tools().length > 6) {
                <span class="ui-mgc__agent-tool ui-mgc__agent-more">+{{ tools().length - 5 }}</span>
              }
            </span>
          }
        </button>

        @for (head of view().heads; track head.side) {
          <p class="ui-mgc__head" [attr.style]="headStyle(head.top)">
            {{ head.side === "memory" ? "Memory" : "Tools" }} <span>{{ head.count }}</span>
          </p>
        }

        @if (liveMemories().length > 0) {
          <ul class="ui-mgc__list" aria-label="Memory">
            @for (entry of memEntries(); track entry.key) {
              @if (entry.node !== "more" && entry.memory; as memory) {
                @let visual = memIndex().get(entry.key) ?? 0;
                @let on = enabled("memory", memory.id, memory.disabled);
                @let outdated = isOutdated(memory, replaced());
                @let open = memoryCardOpen(memory.id);
                @let recalled = activeMemories().some((item) => item.id === memory.id);
                <li [attr.style]="entryStyle(entry)">
                  <button
                    type="button"
                    class="ui-mgc__node ui-mgc__mem"
                    [attr.data-key]="entry.key"
                    [attr.tabindex]="visual === memFocusIndex() ? 0 : -1"
                    aria-haspopup="dialog"
                    [attr.aria-expanded]="open ? 'true' : 'false'"
                    [attr.aria-label]="memoryLabel(memory, on, recalled)"
                    [attr.data-old]="outdated ? '' : null"
                    [attr.data-off]="!on ? '' : null"
                    [attr.data-hot]="hotKeys().has(entry.key) ? '' : null"
                    [attr.data-open]="open ? '' : null"
                    [attr.data-linked]="linkedIds().has(memory.id) ? '' : null"
                    [attr.data-rising]="waitingKeys().has(entry.key) ? '' : null"
                    (focus)="memFocus.set(visual)"
                    (click)="openMemory(memory, $any($event.currentTarget))"
                    (keydown)="onEntryKeyDown($event, 'memory', visual)"
                    (pointerenter)="hovered.set(entry.key)"
                    (pointerleave)="hovered.set(null)"
                  >
                    <span class="ui-mgc__text" dir="auto" [attr.title]="memory.text">{{
                      memory.text
                    }}</span>
                    <span class="ui-mgc__sub" dir="auto" [attr.title]="memory.source">
                      {{ memory.source ?? memory.tag ?? "Remembered" }}
                    </span>
                    @if (memory.artifact; as artifact) {
                      <span class="ui-mgc__from">
                        <span class="ui-mgc__file" aria-hidden="true">
                          <dz-mgc-file [artifact]="artifact" />
                        </span>
                        <span class="ui-mgc__fname" dir="auto" [attr.title]="artifact.name">{{
                          artifact.name
                        }}</span>
                      </span>
                    }
                    @if (revealed()[entry.key]) {
                      <span class="ui-mgc__got" [attr.data-side]="entry.edge">
                        <span class="ui-mgc__floor">
                          <span class="ui-mgc__floor-turn">
                            <span class="ui-mgc__floor-rise">
                              <span class="ui-mgc__gf ui-mgc__gf--color">
                                <span class="ui-mgc__gf-bleed">
                                  <svg viewBox="0 0 2200 931" aria-hidden="true">
                                    <path
                                      d="M0 931V212Q420 44 900 170t1300 60v701Z"
                                      fill="#0190fe"
                                      opacity="0.5"
                                    />
                                  </svg>
                                </span>
                              </span>
                              <span class="ui-mgc__gf ui-mgc__gf--light">
                                <span class="ui-mgc__gf-bleed">
                                  <svg viewBox="0 0 2200 785" aria-hidden="true">
                                    <path
                                      d="M0 785V196Q520 20 1080 150t1120 70v565Z"
                                      fill="#ffffff"
                                      opacity="0.6"
                                    />
                                  </svg>
                                </span>
                              </span>
                            </span>
                          </span>
                        </span>
                      </span>
                    }
                  </button>
                </li>
              }
            }
          </ul>
        }

        @if (tools().length > 0) {
          <ul class="ui-mgc__list" aria-label="Tools">
            @for (entry of toolEntries(); track entry.key) {
              @if (entry.node !== "more" && entry.tool; as tool) {
                @let visual = toolIndex().get(entry.key) ?? 0;
                @let on = enabled("tool", tool.id, tool.disabled);
                @let open = toolCardOpen(tool.id);
                @let inUse = activeTools().some((item) => item.id === tool.id);
                <li [attr.style]="entryStyle(entry)">
                  <button
                    type="button"
                    class="ui-mgc__node ui-mgc__tool"
                    [attr.data-key]="entry.key"
                    [attr.tabindex]="visual === toolFocusIndex() ? 0 : -1"
                    aria-haspopup="dialog"
                    [attr.aria-expanded]="open ? 'true' : 'false'"
                    [attr.aria-label]="toolLabel(tool, on, inUse)"
                    [attr.data-off]="!on ? '' : null"
                    [attr.data-hot]="hotKeys().has(entry.key) ? '' : null"
                    [attr.data-linked]="linkedToolId() === tool.id ? '' : null"
                    [attr.data-open]="open ? '' : null"
                    [attr.data-rising]="waitingKeys().has(entry.key) ? '' : null"
                    (focus)="toolFocus.set(visual)"
                    (click)="openTool(tool, $any($event.currentTarget))"
                    (keydown)="onEntryKeyDown($event, 'tool', visual)"
                  >
                    <span class="ui-mgc__tool-head">
                      <span class="ui-mgc__tool-logo" aria-hidden="true">
                        @if (tool.logo; as logo) {
                          <ng-container *ngTemplateOutlet="logo" />
                        } @else {
                          <span class="ui-mgc__letter">{{ letter(tool.name) }}</span>
                        }
                      </span>
                      <span class="ui-mgc__tool-name" dir="auto" [attr.title]="tool.name">{{
                        tool.name
                      }}</span>
                      <span class="ui-mgc__tool-when" [attr.data-live]="inUse ? '' : null">
                        {{ !enabled ? "Off" : inUse ? "In use" : toolWhen(tool) }}
                      </span>
                    </span>
                    <span class="ui-mgc__tool-what" dir="auto" [attr.title]="toolWhat(tool)">{{
                      toolWhat(tool) || "Connected"
                    }}</span>
                    <span class="ui-mgc__sub" dir="auto" [attr.title]="tool.note">
                      {{ toolNote(tool) }}
                    </span>
                    @if (revealed()[entry.key]) {
                      <span class="ui-mgc__got" [attr.data-side]="entry.edge">
                        <span class="ui-mgc__floor">
                          <span class="ui-mgc__floor-turn">
                            <span class="ui-mgc__floor-rise">
                              <span class="ui-mgc__gf ui-mgc__gf--color">
                                <span class="ui-mgc__gf-bleed">
                                  <svg viewBox="0 0 2200 931" aria-hidden="true">
                                    <path
                                      d="M0 931V212Q420 44 900 170t1300 60v701Z"
                                      fill="#0190fe"
                                      opacity="0.5"
                                    />
                                  </svg>
                                </span>
                              </span>
                              <span class="ui-mgc__gf ui-mgc__gf--light">
                                <span class="ui-mgc__gf-bleed">
                                  <svg viewBox="0 0 2200 785" aria-hidden="true">
                                    <path
                                      d="M0 785V196Q520 20 1080 150t1120 70v565Z"
                                      fill="#ffffff"
                                      opacity="0.6"
                                    />
                                  </svg>
                                </span>
                              </span>
                            </span>
                          </span>
                        </span>
                      </span>
                    }
                  </button>
                </li>
              }
            }
          </ul>
        }

        @if (moreEntries().length > 0) {
          <ul class="ui-mgc__list" aria-label="More">
            @for (entry of moreEntries(); track entry.key) {
              @let side = entry.side;
              @let visual = (side === "memory" ? memIndex() : toolIndex()).get(entry.key) ?? 0;
              @let focusIndex = side === "memory" ? memFocusIndex() : toolFocusIndex();
              @let open = moreCardOpen(side);
              <li [attr.style]="entryStyle(entry)">
                <button
                  type="button"
                  class="ui-mgc__node ui-mgc__more"
                  [attr.data-key]="entry.key"
                  [attr.tabindex]="visual === focusIndex ? 0 : -1"
                  aria-haspopup="dialog"
                  [attr.aria-expanded]="open ? 'true' : 'false'"
                  [attr.aria-label]="moreLabel(entry)"
                  [attr.data-open]="open ? '' : null"
                  (focus)="side === 'memory' ? memFocus.set(visual) : toolFocus.set(visual)"
                  (click)="toggleMore(entry)"
                  (keydown)="onEntryKeyDown($event, side, visual)"
                >
                  <span class="ui-mgc__more-logos" aria-hidden="true">
                    @for (item of hiddenGlyphs(entry); track item.id) {
                      <span class="ui-mgc__more-logo">
                        @if (item.tool; as tool) {
                          @if (tool.logo; as logo) {
                            <ng-container *ngTemplateOutlet="logo" />
                          } @else {
                            <span class="ui-mgc__letter">{{ letter(tool.name) }}</span>
                          }
                        } @else {
                          <span class="ui-mgc__file" aria-hidden="true">
                            @if (item.artifact; as artifact) {
                              <dz-mgc-file [artifact]="artifact" />
                            } @else {
                              <ng-container *ngTemplateOutlet="pageGlyph" />
                            }
                          </span>
                        }
                      </span>
                    }
                  </span>
                  <span class="ui-mgc__more-who">
                    <span class="ui-mgc__text">+{{ entry.more }} more</span>
                    <span class="ui-mgc__sub">
                      {{
                        side === "memory"
                          ? entry.more === 1
                            ? "memory"
                            : "memories"
                          : entry.more === 1
                            ? "tool"
                            : "tools"
                      }}
                    </span>
                  </span>
                </button>
              </li>
            }
          </ul>
        }

        @if (emptyMessage()) {
          <p class="ui-mgc__empty">{{ emptyMessage() }}</p>
        }
      </div>
      <span class="ui-mgc__sr" aria-live="polite">{{ announcement() }}</span>

      @if (card(); as card) {
        <div
          #cardRef
          class="ui-mgc__card"
          [attr.data-kind]="card.kind === 'add' ? 'add' : null"
          [attr.data-wide]="card.kind === 'add' && addWide() ? '' : null"
          [attr.data-up]="placement()?.up ? '' : null"
          popover="manual"
          role="dialog"
          [attr.aria-label]="cardLabel()"
          tabindex="-1"
          [attr.style]="cardStyle()"
        >
          @switch (card.kind) {
            @case ("add") {
              <div class="ui-mgc__add" [attr.data-wide]="addWide() ? '' : null">
                @if (addWide()) {
                  <div class="ui-mgc__card-top">
                    <p class="ui-mgc__card-text ui-mgc__card-name">Add to {{ agent().name }}</p>
                    <button
                      type="button"
                      class="ui-mgc__card-close"
                      aria-label="Close"
                      (click)="dismiss()"
                    >
                      <ng-container *ngTemplateOutlet="closeGlyph" />
                    </button>
                  </div>
                  @if (hasOutput(onAddFiles)) {
                    <div
                      class="ui-mgc__drop"
                      [attr.data-over]="over() ? '' : null"
                      (dragover)="onDragOver($event)"
                      (dragleave)="over.set(false)"
                      (drop)="onDrop($event)"
                    >
                      <span class="ui-mgc__drop-icon" aria-hidden="true">
                        <ng-container *ngTemplateOutlet="folderGlyph" />
                      </span>
                      <span class="ui-mgc__drop-text">
                        <span class="ui-mgc__drop-title">Drop a file</span>
                        <span class="ui-mgc__drop-hint">
                          or
                          <button type="button" class="ui-mgc__drop-browse" (click)="browseFile()">
                            browse
                          </button>
                        </span>
                      </span>
                      <input #fileRef type="file" multiple hidden (change)="onFileChange($event)" />
                    </div>
                  }
                  @if (hasOutput(onAddTool) && addOptions().length > 0) {
                    <div class="ui-mgc__add-tools">
                      <p class="ui-mgc__add-head">Connect a tool</p>
                      <ul class="ui-mgc__add-list">
                        @for (tool of addOptions(); track tool.id) {
                          <li>
                            <button type="button" class="ui-mgc__add-tool" (click)="addTool(tool)">
                              <span class="ui-mgc__logo">
                                @if (tool.logo; as logo) {
                                  <ng-container *ngTemplateOutlet="logo" />
                                } @else {
                                  <span class="ui-mgc__letter">{{ letter(tool.name) }}</span>
                                }
                              </span>
                              <span class="ui-mgc__tool-who">
                                <span class="ui-mgc__tool-name" dir="auto">{{ tool.name }}</span>
                                <span class="ui-mgc__tool-what" dir="auto">
                                  {{ toolWhat(tool) || "Connect" }}
                                </span>
                              </span>
                              <span class="ui-mgc__add-plus" aria-hidden="true">
                                <ng-container *ngTemplateOutlet="plusGlyph" />
                              </span>
                            </button>
                          </li>
                        }
                      </ul>
                    </div>
                  }
                } @else {
                  <button type="button" class="ui-mgc__add-btn" (click)="addWide.set(true)">
                    <ng-container *ngTemplateOutlet="plusGlyph" />
                    Add
                  </button>
                }
              </div>
            }
            @case ("more") {
              @let side = moreCardSide();
              <div class="ui-mgc__card-in">
                <div class="ui-mgc__card-top">
                  <p class="ui-mgc__card-text ui-mgc__card-name">
                    {{ side === "tool" ? "More tools" : "More memories" }}
                  </p>
                  <button
                    type="button"
                    class="ui-mgc__card-close"
                    aria-label="Close"
                    (click)="dismiss()"
                  >
                    <ng-container *ngTemplateOutlet="closeGlyph" />
                  </button>
                </div>
                @if (side === "tool") {
                  <ul class="ui-mgc__add-list">
                    @for (tool of tools().slice(VISIBLE_WITH_MORE); track tool.id) {
                      <li>
                        <button
                          type="button"
                          class="ui-mgc__add-tool"
                          [attr.data-off]="!enabled('tool', tool.id, tool.disabled) ? '' : null"
                          (click)="openTool(tool, openerRef)"
                        >
                          <span class="ui-mgc__logo">
                            @if (tool.logo; as logo) {
                              <ng-container *ngTemplateOutlet="logo" />
                            } @else {
                              <span class="ui-mgc__letter">{{ letter(tool.name) }}</span>
                            }
                          </span>
                          <span class="ui-mgc__tool-who">
                            <span class="ui-mgc__tool-name" dir="auto">{{ tool.name }}</span>
                            <span class="ui-mgc__tool-what" dir="auto">{{ toolWhat(tool) }}</span>
                          </span>
                        </button>
                      </li>
                    }
                  </ul>
                } @else {
                  <ul class="ui-mgc__add-list">
                    @for (memory of liveMemories().slice(VISIBLE_WITH_MORE); track memory.id) {
                      <li>
                        <button
                          type="button"
                          class="ui-mgc__add-tool"
                          [attr.aria-label]="moreMemoryLabel(memory)"
                          [attr.data-off]="
                            !enabled('memory', memory.id, memory.disabled) ? '' : null
                          "
                          (click)="openMemory(memory, openerRef)"
                        >
                          <span class="ui-mgc__logo">
                            <span class="ui-mgc__file" aria-hidden="true">
                              @if (memory.artifact; as artifact) {
                                <dz-mgc-file [artifact]="artifact" />
                              } @else {
                                <ng-container *ngTemplateOutlet="pageGlyph" />
                              }
                            </span>
                          </span>
                          <span class="ui-mgc__tool-who">
                            <span
                              class="ui-mgc__tool-name"
                              dir="auto"
                              [attr.data-old]="isOutdated(memory, replaced()) ? '' : null"
                              >{{ memory.text }}</span
                            >
                            <span class="ui-mgc__tool-what" dir="auto">{{
                              memory.artifact?.name ?? memory.source ?? ""
                            }}</span>
                          </span>
                        </button>
                      </li>
                    }
                  </ul>
                }
              </div>
            }
            @default {
              @if (cardMemory(); as memory) {
                <div class="ui-mgc__card-in">
                  <div class="ui-mgc__card-top">
                    @if (memory.tag) {
                      <span class="ui-mgc__chip">{{ memory.tag }}</span>
                    }
                    @if (isOutdated(memory, replaced())) {
                      <span class="ui-mgc__chip">Outdated</span>
                    }
                    @if (!enabled("memory", memory.id, memory.disabled)) {
                      <span class="ui-mgc__chip">Off</span>
                    }
                    @if (activeMemories().some((item) => item.id === memory.id)) {
                      <span class="ui-mgc__chip" data-tone="run">Recalled now</span>
                    }
                    <button
                      type="button"
                      class="ui-mgc__card-close"
                      aria-label="Close"
                      (click)="dismiss()"
                    >
                      <ng-container *ngTemplateOutlet="closeGlyph" />
                    </button>
                  </div>
                  <p
                    class="ui-mgc__card-text"
                    dir="auto"
                    [attr.data-old]="isOutdated(memory, replaced()) ? '' : null"
                  >
                    {{ memory.text }}
                  </p>
                  @if (memory.artifact; as artifact) {
                    <div class="ui-mgc__card-file">
                      <span class="ui-mgc__file" aria-hidden="true">
                        <dz-mgc-file [artifact]="artifact" />
                      </span>
                      <span class="ui-mgc__card-fname">
                        <b dir="auto" [attr.title]="artifact.name">{{ artifact.name }}</b>
                        <span>{{ artifactLine(artifact) }}</span>
                      </span>
                      @if (artifact.href) {
                        <a
                          class="ui-mgc__card-open"
                          [attr.href]="artifact.href"
                          target="_blank"
                          rel="noreferrer"
                          [attr.aria-label]="'Open ' + artifact.name"
                        >
                          <ng-container *ngTemplateOutlet="openGlyph" />
                        </a>
                      }
                    </div>
                  }
                  @if (memory.source) {
                    <p class="ui-mgc__card-src" dir="auto">{{ memory.source }}</p>
                  }
                  @if (replacedByMemory(); as replacedBy) {
                    <p class="ui-mgc__card-note">
                      Replaced by
                      <button
                        type="button"
                        class="ui-mgc__card-link"
                        (click)="openMemory(replacedBy, openerRef)"
                      >
                        {{ replacedBy.text }}
                      </button>
                    </p>
                  } @else if (replacedMemory(); as replacedBy) {
                    <p class="ui-mgc__card-note">
                      Replaces
                      <button
                        type="button"
                        class="ui-mgc__card-link"
                        data-old=""
                        (click)="openMemory(replacedBy, openerRef)"
                      >
                        {{ replacedBy.text }}
                      </button>
                    </p>
                  }
                  @if (relatedOfCard().length > 0) {
                    <div class="ui-mgc__card-rel">
                      <span>Linked to</span>
                      @for (other of relatedOfCard(); track other.id) {
                        <button
                          type="button"
                          class="ui-mgc__card-link"
                          [attr.title]="other.text"
                          (click)="openMemory(other, openerRef)"
                        >
                          {{ other.text }}
                        </button>
                      }
                    </div>
                  }
                  <button
                    uiSwitch
                    type="button"
                    class="ui-mgc__switch-row"
                    [checked]="enabled('memory', memory.id, memory.disabled)"
                    (checkedChange)="toggle('memory', memory.id, memory.disabled)"
                  >
                    <span>Use this memory</span>
                    <span
                      class="ui-mgc__switch"
                      [attr.data-on]="enabled('memory', memory.id, memory.disabled) ? '' : null"
                      aria-hidden="true"
                    >
                      <i></i>
                    </span>
                  </button>
                  <div class="ui-mgc__card-foot">
                    <span class="ui-mgc__card-meta">
                      @if (learnedAt(memory); as learned) {
                        <span>Learned {{ learned }}</span>
                      }
                      @if (usesOf(memory) !== null) {
                        <span>Used {{ usesOf(memory) }}×</span>
                      }
                    </span>
                    @if (hasOutput(onForget)) {
                      <button type="button" class="ui-mgc__btn" (click)="forget(memory)">
                        <ng-container *ngTemplateOutlet="forgetGlyph" />
                        Forget
                      </button>
                    }
                  </div>
                </div>
              } @else if (cardTool(); as tool) {
                <div class="ui-mgc__card-in">
                  <div class="ui-mgc__card-top">
                    <span class="ui-mgc__logo">
                      @if (tool.logo; as logo) {
                        <ng-container *ngTemplateOutlet="logo" />
                      } @else {
                        <span class="ui-mgc__letter">{{ letter(tool.name) }}</span>
                      }
                    </span>
                    <p
                      class="ui-mgc__card-text ui-mgc__card-name"
                      dir="auto"
                      [attr.title]="tool.name"
                    >
                      {{ tool.name }}
                    </p>
                    @if (activeTools().some((item) => item.id === tool.id)) {
                      <span class="ui-mgc__chip" data-tone="run">In use</span>
                    }
                    <button
                      type="button"
                      class="ui-mgc__card-close"
                      aria-label="Close"
                      (click)="dismiss()"
                    >
                      <ng-container *ngTemplateOutlet="closeGlyph" />
                    </button>
                  </div>
                  @if (tool.access || tool.scope) {
                    <p class="ui-mgc__card-tags">
                      @if (tool.access) {
                        <span class="ui-mgc__chip">{{ tool.access }}</span>
                      }
                      @if (tool.scope) {
                        <span class="ui-mgc__chip" [attr.title]="tool.scope">{{ tool.scope }}</span>
                      }
                    </p>
                  }
                  <button
                    uiSwitch
                    type="button"
                    class="ui-mgc__switch-row"
                    [checked]="enabled('tool', tool.id, tool.disabled)"
                    (checkedChange)="toggle('tool', tool.id, tool.disabled)"
                  >
                    <span>Allow access</span>
                    <span
                      class="ui-mgc__switch"
                      [attr.data-on]="enabled('tool', tool.id, tool.disabled) ? '' : null"
                      aria-hidden="true"
                    >
                      <i></i>
                    </span>
                  </button>
                  @if (taughtBy(tool).length > 0) {
                    <div class="ui-mgc__card-rel">
                      <span>Taught</span>
                      @for (memory of taughtBy(tool); track memory.id) {
                        <button
                          type="button"
                          class="ui-mgc__card-link"
                          [attr.data-old]="isOutdated(memory, replaced()) ? '' : null"
                          [attr.title]="memory.text"
                          (click)="openMemory(memory, openerRef)"
                        >
                          {{ memory.text }}
                        </button>
                      }
                    </div>
                  }
                  @if (toolUsed(tool) || toolCalls(tool) !== null) {
                    <div class="ui-mgc__card-foot">
                      <span class="ui-mgc__card-meta">
                        @if (toolUsed(tool)) {
                          <span>Used {{ toolUsed(tool) }}</span>
                        }
                        @if (toolCalls(tool) !== null) {
                          <span>{{ toolCalls(tool) }} calls</span>
                        }
                      </span>
                    </div>
                  }
                </div>
              }
            }
          }
        </div>
      }
    </section>

    <ng-template #closeGlyph>
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <path
          d="M4 4l8 8M12 4l-8 8"
          stroke="currentColor"
          stroke-width="1.6"
          stroke-linecap="round"
        />
      </svg>
    </ng-template>
    <ng-template #plusGlyph>
      <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
        <path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
      </svg>
    </ng-template>
    <ng-template #openGlyph>
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <path
          d="M6 10l4-4M7 4h5v5"
          fill="none"
          stroke="currentColor"
          stroke-width="1.6"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </ng-template>
    <ng-template #forgetGlyph>
      <svg
        viewBox="0 0 24 24"
        width="14"
        height="14"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path
          d="M4 7h16M9 7V5h6v2M6.5 7l.8 12a2 2 0 0 0 2 1.9h5.4a2 2 0 0 0 2-1.9l.8-12M10 11v6M14 11v6"
        />
      </svg>
    </ng-template>
    <ng-template #folderGlyph>
      <svg viewBox="0 0 67 67" fill="none" aria-hidden="true">
        <path
          d="M11.17 15.35v15.36h44.67v-6.98c0-3.86-3.13-6.98-6.98-6.98H33.5l-3.93-5.89a5.58 5.58 0 0 0-4.64-2.49h-6.78c-3.86 0-6.98 3.13-6.98 6.98Z"
          fill="#00A1FF"
        />
        <path
          d="M33.5 16.75l-3.93-5.89a5.58 5.58 0 0 0-4.64-2.49h-6.78c-3.86 0-6.98 3.13-6.98 6.98v15.36h44.67v-6.98c0-3.86-3.13-6.98-6.98-6.98H33.5Zm0 0h-9.77"
          stroke="#00A1FF"
          stroke-width="4.19"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <path
          d="M6.59 42.38c-1.05-5.26-1.57-7.89-.08-9.67l.31-.34c1.66-1.66 4.59-1.66 10.45-1.66h32.46c5.86 0 8.79 0 10.45 1.66l.31.34c1.49 1.78.97 4.41-.08 9.67-1.51 7.56-2.26 11.34-5.1 13.66l-.6.46c-3.01 2.13-7.23 2.13-15.66 2.13h-11.1c-8.43 0-12.64 0-15.66-2.13l-.6-.46c-2.84-2.32-3.6-6.1-5.1-13.66Z"
          fill="#3CC7FF"
          stroke="#3CC7FF"
          stroke-width="4.19"
        />
      </svg>
    </ng-template>
    <ng-template #pageGlyph>
      <svg viewBox="0 0 24 24">
        <path d="M6 2h8l4 4v16H6z" fill="#E8EAED" />
        <path d="M14 2v4h4" fill="#C7CBD1" />
        <path d="M8.5 12h7M8.5 16h7" stroke="#B4B8BF" stroke-width="1.4" stroke-linecap="round" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MemoryGraph {
  readonly agent = input.required<MemoryGraphAgent>();
  readonly memories = input.required<Memory[]>();
  readonly tools = input.required<MemoryTool[]>();
  readonly using = input<string[]>(NO_IDS);
  readonly recalling = input<string[]>(NO_IDS);
  readonly onToggle = output<{ kind: "memory" | "tool"; id: string; enabled: boolean }>();
  readonly onForget = output<Memory>();
  readonly catalog = input<MemoryTool[]>(NO_TOOLS);
  readonly onAddTool = output<MemoryTool>();
  readonly onAddFiles = output<File[]>();
  readonly onSelect = output<Memory | null>();
  readonly title = input<string>();
  readonly now = input<number>();
  readonly renderDate = input<(ms: number) => string>(DEFAULT_FORMAT_DATE);
  readonly className = input("");

  protected readonly VISIBLE_WITH_MORE = VISIBLE_WITH_MORE;
  protected readonly flightPathIndexes = FLIGHT_PATH_INDEXES;

  private readonly root = viewChild<ElementRef<HTMLElement>>("root");
  private readonly cardRef = viewChild<ElementRef<HTMLDivElement>>("cardRef");
  private readonly agentRef = viewChild<ElementRef<HTMLButtonElement>>("agentNode");
  private readonly light = viewChild<ElementRef<SVGSVGElement>>("light");
  private readonly fileRef = viewChild<ElementRef<HTMLInputElement>>("fileRef");
  private readonly destroyRef = inject(DestroyRef);

  private readonly width = signal(760);
  protected readonly card = signal<CardState | null>(null);
  protected readonly addWide = signal(false);
  protected readonly placement = signal<{ left: number; top: number; up: boolean } | null>(null);
  private readonly overrides = signal<Record<string, boolean>>({});
  protected readonly memFocus = signal(0);
  protected readonly toolFocus = signal(0);
  protected readonly hovered = signal<string | null>(null);
  private readonly waiting = signal<string[]>([]);
  private readonly revealed = signal<Record<string, number>>({});
  protected readonly flights = signal<Flight[]>([]);
  protected readonly announcement = signal("");
  protected readonly over = signal(false);
  protected openerRef: HTMLElement | null = null;

  private known: Set<string> | null = null;
  private knownUsing: Set<string> | null = null;
  private flightSeq = 0;
  private readonly timers = new Set<number>();
  private readonly handledFlights = new Set<string>();

  private readonly liveMemories = computed(() => this.memories());
  protected readonly replaced = computed(
    () =>
      new Set(
        this.memories()
          .map((memory) => memory.replaces)
          .filter((id): id is string => Boolean(id)),
      ),
  );
  protected interactive(): boolean {
    return (
      hasOutput(this.onAddFiles) ||
      (hasOutput(this.onAddTool) &&
        this.catalog().some((tool) => !this.tools().some((current) => current.id === tool.id)))
    );
  }
  private readonly toolMap = computed(() => new Map(this.tools().map((tool) => [tool.id, tool])));
  private readonly clock = useNow(
    () => this.tools().some((tool) => tool.used !== undefined),
    () => this.now(),
  );
  protected readonly activeTools = computed(() =>
    this.tools().filter(
      (tool) => this.using().includes(tool.id) && this.enabled("tool", tool.id, tool.disabled),
    ),
  );
  protected readonly activeMemories = computed(() =>
    this.liveMemories().filter(
      (memory) =>
        this.recalling().includes(memory.id) && this.enabled("memory", memory.id, memory.disabled),
    ),
  );
  private readonly learning = computed(
    () =>
      this.waiting().some((key) => key.startsWith("mem:")) ||
      this.flights().some((item) => item.learning),
  );
  private readonly remembered = computed(
    () => this.liveMemories().filter((memory) => !isOutdated(memory, this.replaced())).length,
  );
  protected readonly countLabel = computed(() => {
    const remembered = this.remembered();
    return remembered === 0
      ? "Nothing remembered yet"
      : remembered === 1
        ? "1 memory"
        : `${remembered} memories`;
  });
  protected readonly status = computed(() => {
    const tools = this.activeTools();
    if (tools.length) return `Using ${tools.map((tool) => tool.name).join(", ")}`;
    const memories = this.activeMemories();
    if (memories.length) {
      return `Recalling ${memories.length} ${memories.length === 1 ? "memory" : "memories"}`;
    }
    if (this.learning()) return "Learning…";
    return this.countLabel();
  });
  protected readonly busy = computed(
    () => this.activeTools().length > 0 || this.activeMemories().length > 0 || this.learning(),
  );
  protected readonly agentCells = computed(() => pixelCells(this.agent().id));

  protected readonly view = computed(() => {
    const stageWidth = this.width();
    const wide = stageWidth >= WIDE_AT;
    const tools = this.tools();
    const liveMemories = this.liveMemories();
    const replaced = this.replaced();
    const agentHeight = tools.length > 0 ? AGENT_H : AGENT_H_NO_TOOLS;
    const agentWidth = wide ? AGENT_W : Math.min(stageWidth, NARROW_AGENT_W);
    const agentLeft = wide ? Math.round(stageWidth / 2 - AGENT_W / 2) : 0;
    const agentTop = wide ? Math.round(STAGE_H / 2 - agentHeight / 2) : 0;

    const memoryMore = liveMemories.length > SPOTS ? liveMemories.length - VISIBLE_WITH_MORE : 0;
    const visibleMemories =
      memoryMore > 0 ? liveMemories.slice(0, VISIBLE_WITH_MORE) : liveMemories;
    const toolMore = tools.length > SPOTS ? tools.length - VISIBLE_WITH_MORE : 0;
    const visibleTools = toolMore > 0 ? tools.slice(0, VISIBLE_WITH_MORE) : tools;

    const entries: Entry[] = [];
    const heads: Array<{ side: Side; top: number; count: number }> = [];
    let narrowCursor = agentHeight + 12;

    if (wide) {
      const slots = middleOut(SPOTS);
      const place = (side: Side, item: Memory | MemoryTool, index: number) => {
        const slot = slots[index] ?? slots[slots.length - 1] ?? 0;
        const box = ringBox(stageWidth, slot, side === "memory" ? -1 : 1, STAGE_H);
        const memory = isMemory(item) ? item : undefined;
        entries.push({
          key: `${side === "memory" ? "mem" : "tool"}:${item.id}`,
          side,
          node: side,
          slot,
          memory,
          tool: isMemory(item) ? undefined : item,
          left: box.left,
          top: box.top,
          width: box.width,
          edge: "right",
          from: [0, 0],
          d: "",
        });
      };
      visibleMemories.forEach((memory, index) => place("memory", memory, index));
      if (memoryMore > 0) {
        const box = ringBox(stageWidth, slots[VISIBLE_WITH_MORE] ?? 5, -1, STAGE_H);
        entries.push({
          key: "more:memory",
          side: "memory",
          node: "more",
          slot: slots[VISIBLE_WITH_MORE] ?? 5,
          more: memoryMore,
          left: box.left,
          top: box.top,
          width: box.width,
          edge: "right",
          from: [0, 0],
          d: "",
        });
      }
      visibleTools.forEach((tool, index) => place("tool", tool, index));
      if (toolMore > 0) {
        const box = ringBox(stageWidth, slots[VISIBLE_WITH_MORE] ?? 5, 1, STAGE_H);
        entries.push({
          key: "more:tool",
          side: "tool",
          node: "more",
          slot: slots[VISIBLE_WITH_MORE] ?? 5,
          more: toolMore,
          left: box.left,
          top: box.top,
          width: box.width,
          edge: "left",
          from: [0, 0],
          d: "",
        });
      }
      const agentBox = { left: agentLeft, top: agentTop, width: AGENT_W, height: agentHeight };
      const anchors = anchorMap(agentBox, entries);
      for (const entry of entries) {
        const geometry = connector(agentBox, entry, anchors.get(entry.key) ?? agentTop);
        entry.d = geometry.d;
        entry.from = geometry.from;
        entry.edge = geometry.edge;
      }
    } else {
      const stack = (side: Side, all: Array<Memory | MemoryTool>, count: number) => {
        if (all.length === 0) return;
        heads.push({ side, top: narrowCursor, count });
        narrowCursor += 24;
        const rowWidth = stageWidth - NARROW_NODE_X;
        for (const item of all) {
          const memory = isMemory(item) ? item : undefined;
          entries.push({
            key: `${side === "memory" ? "mem" : "tool"}:${item.id}`,
            side,
            node: side,
            slot: 0,
            memory,
            tool: isMemory(item) ? undefined : item,
            left: NARROW_NODE_X,
            top: narrowCursor,
            width: rowWidth,
            edge: "left",
            from: [18, agentHeight],
            d: "",
          });
          narrowCursor += NARROW_ROW_H;
        }
        if (side === "memory") narrowCursor += 8;
      };
      stack(
        "memory",
        liveMemories,
        liveMemories.filter((memory) => !isOutdated(memory, replaced)).length,
      );
      stack("tool", tools, tools.length);
      for (const entry of entries) {
        entry.d = elbowPath(18, agentHeight, NARROW_NODE_X, entry.top + NODE_H / 2);
      }
    }
    const stageHeight = wide ? STAGE_H : narrowCursor;
    return {
      entries,
      heads,
      stageHeight,
      stageWidth,
      wide,
      agentHeight,
      agentWidth,
      agentLeft,
      agentTop,
    };
  });

  protected readonly memEntries = computed(() =>
    this.view().entries.filter((entry) => entry.side === "memory"),
  );
  protected readonly toolEntries = computed(() =>
    this.view().entries.filter((entry) => entry.side === "tool"),
  );
  protected readonly moreEntries = computed(() =>
    this.view().entries.filter((entry) => entry.node === "more"),
  );
  private readonly memVisual = computed(() =>
    [...this.memEntries()].toSorted((a, b) => a.top - b.top || a.left - b.left),
  );
  private readonly toolVisual = computed(() =>
    [...this.toolEntries()].toSorted((a, b) => a.top - b.top || a.left - b.left),
  );
  protected readonly memIndex = computed(
    () => new Map(this.memVisual().map((entry, index) => [entry.key, index])),
  );
  protected readonly toolIndex = computed(
    () => new Map(this.toolVisual().map((entry, index) => [entry.key, index])),
  );
  protected readonly memFocusIndex = computed(() =>
    Math.min(this.memFocus(), Math.max(0, this.memVisual().length - 1)),
  );
  protected readonly toolFocusIndex = computed(() =>
    Math.min(this.toolFocus(), Math.max(0, this.toolVisual().length - 1)),
  );
  protected readonly hotKeys = computed(
    () =>
      new Set<string>([
        ...this.activeTools().map((tool) => `tool:${tool.id}`),
        ...this.activeMemories().map((memory) => `mem:${memory.id}`),
      ]),
  );
  protected readonly waitingKeys = computed(() => new Set(this.waiting()));
  protected readonly dots = computed(() => {
    const seen = new Map<string, [number, number]>();
    for (const entry of this.view().entries) {
      seen.set(entry.from.join("-"), entry.from);
    }
    return [...seen.entries()].map(([key, point]) => ({ key, x: point[0], y: point[1] }));
  });

  protected readonly hoveredMemoryId = computed(() => {
    const hovered = this.hovered();
    return hovered?.startsWith("mem:") ? hovered.slice(4) : null;
  });
  private readonly pointedId = computed(() => {
    const card = this.card();
    return (card?.kind === "memory" ? card.id : null) ?? this.hoveredMemoryId();
  });
  protected readonly linkedToolId = computed(() => {
    const id = this.pointedId();
    return id ? this.liveMemories().find((entry) => entry.id === id)?.via : undefined;
  });
  protected readonly links = computed(() => {
    const links: Array<{ key: string; d: string; replace: boolean }> = [];
    const pointedId = this.pointedId();
    if (!pointedId || !this.view().wide) return links;
    const seen = new Set<string>();
    const memory = this.liveMemories().find((entry) => entry.id === pointedId);
    const entryMap = new Map(this.view().entries.map((entry) => [entry.key, entry]));
    const pair = (aId: string, bId: string, replace: boolean) => {
      if (aId === bId) return;
      const key = `${[aId, bId].toSorted().join("|")}${replace ? "|replace" : ""}`;
      if (seen.has(key)) return;
      const a = entryMap.get(`mem:${aId}`);
      const b = entryMap.get(`mem:${bId}`);
      if (!a || !b) return;
      seen.add(key);
      links.push({ key, d: linkPath(a, b, links.length), replace });
    };
    if (memory) {
      for (const id of memory.related ?? []) pair(memory.id, id, false);
      for (const other of this.liveMemories()) {
        if (other.related?.includes(memory.id)) pair(other.id, memory.id, false);
      }
      if (memory.replaces) pair(memory.id, memory.replaces, true);
      for (const other of this.liveMemories()) {
        if (other.replaces === memory.id) pair(other.id, memory.id, true);
      }
    }
    return links;
  });
  protected readonly linkedIds = computed(() => {
    const ids = new Set<string>();
    for (const link of this.links()) {
      for (const id of link.key.split("|").slice(0, 2)) ids.add(id);
    }
    return ids;
  });

  protected readonly agentToolList = computed(() => {
    const tools = this.tools();
    const activeTools = this.activeTools();
    return tools.length > 6
      ? [...tools]
          .toSorted(
            (a, b) =>
              Number(activeTools.some((item) => item.id === b.id)) -
              Number(activeTools.some((item) => item.id === a.id)),
          )
          .slice(0, 5)
      : tools;
  });
  protected readonly agentToolsLabel = computed(() => {
    const activeTools = this.activeTools();
    return `Tools: ${this.tools()
      .map(
        (tool) =>
          `${tool.name}${activeTools.some((item) => item.id === tool.id) ? " (in use)" : ""}`,
      )
      .join(", ")}`;
  });
  protected agentLabel(): string {
    return `${this.agent().name}${this.agent().subtitle ? `, ${this.agent().subtitle}` : ""} – ${this.status()}${
      this.interactive() ? ". Add files or tools" : ""
    }`;
  }
  protected readonly emptyMessage = computed(() =>
    this.liveMemories().length === 0 && this.tools().length === 0 ? "Nothing remembered yet" : null,
  );
  protected readonly cardMemory = computed(() => {
    const card = this.card();
    return card?.kind === "memory"
      ? this.liveMemories().find((memory) => memory.id === card.id)
      : undefined;
  });
  protected readonly cardTool = computed(() => {
    const card = this.card();
    return card?.kind === "tool" ? this.toolMap().get(card.id) : undefined;
  });
  protected readonly relatedOfCard = computed(() => {
    const cardMemory = this.cardMemory();
    return cardMemory
      ? this.liveMemories().filter(
          (other) =>
            other.id !== cardMemory.id &&
            (cardMemory.related?.includes(other.id) || other.related?.includes(cardMemory.id)),
        )
      : [];
  });
  protected readonly viaTool = computed(() => {
    const memory = this.cardMemory();
    const via = memory?.via;
    return via ? this.toolMap().get(via) : undefined;
  });
  protected readonly replacedMemory = computed(() => {
    const cardMemory = this.cardMemory();
    return cardMemory?.replaces
      ? this.liveMemories().find((memory) => memory.id === cardMemory.replaces)
      : undefined;
  });
  protected readonly replacedByMemory = computed(() => {
    const cardMemory = this.cardMemory();
    return cardMemory
      ? this.liveMemories().find((memory) => memory.replaces === cardMemory.id)
      : undefined;
  });
  protected readonly addOptions = computed(() =>
    this.catalog().filter((tool) => !this.tools().some((current) => current.id === tool.id)),
  );
  protected readonly cardLabel = computed(() => {
    const card = this.card();
    if (!card) return "";
    if (card.kind === "add") return `Add to ${this.agent().name}`;
    if (card.kind === "more") {
      return `${
        card.side === "memory"
          ? this.liveMemories().length - VISIBLE_WITH_MORE
          : this.tools().length - VISIBLE_WITH_MORE
      } more`;
    }
    return this.cardMemory()?.text ?? this.cardTool()?.name ?? "";
  });

  constructor() {
    afterNextRender(() => {
      const element = this.root()?.nativeElement;
      if (!element) return;
      const measure = () => {
        const next = element.getBoundingClientRect().width;
        if (next > 0) this.width.set(next);
      };
      measure();
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });

    effect(() => {
      const known = this.known;
      const memories = this.memories();
      const tools = this.tools();
      const using = this.using();
      const agentName = this.agent().name;
      const toolMap = this.toolMap();
      const nodeMap = new Map(this.view().entries.map((entry) => [entry.key, entry]));
      if (known === null) {
        this.known = new Set([
          ...memories.map((memory) => `mem:${memory.id}`),
          ...tools.map((tool) => `tool:${tool.id}`),
        ]);
        this.knownUsing = new Set(using);
        return;
      }
      const locate = (key: string) =>
        nodeMap.get(key) ??
        (key.startsWith("mem:") ? nodeMap.get("more:memory") : nodeMap.get("more:tool"));
      const queue: Flight[] = [];
      const pending: string[] = [];
      let message: string | null = null;

      const introduced = using.filter((id) => toolMap.has(id) && !this.knownUsing?.has(id));
      if (introduced.length > 0) {
        this.knownUsing = new Set([...introduced, ...(this.knownUsing ?? [])]);
        const names = introduced
          .map((id) => toolMap.get(id)?.name)
          .filter((name): name is string => Boolean(name));
        if (names.length > 0) message = `${agentName} is using ${names.join(", ")}`;
        for (const id of introduced) {
          const entry = locate(`tool:${id}`);
          if (entry) {
            queue.push({
              key: `u:${id}:${(this.flightSeq += 1)}`,
              d: entry.d,
              to: entry.key,
              id: `tool:${id}`,
              learning: false,
            });
          }
        }
      }

      const freshTools = tools.filter((tool) => !known.has(`tool:${tool.id}`));
      if (freshTools.length > 0 && freshTools.every((tool) => locate(`tool:${tool.id}`))) {
        for (const tool of freshTools) known.add(`tool:${tool.id}`);
        message = `${agentName} can now reach ${freshTools.map((tool) => tool.name).join(", ")}`;
        for (const tool of freshTools) {
          const entry = locate(`tool:${tool.id}`);
          if (!entry) continue;
          pending.push(`tool:${tool.id}`);
          queue.push({
            key: `n:${tool.id}`,
            d: entry.d,
            to: entry.key,
            id: `tool:${tool.id}`,
            learning: false,
          });
        }
      }

      const freshMemories = memories.filter((memory) => !known.has(`mem:${memory.id}`));
      if (freshMemories.length > 0 && freshMemories.every((memory) => locate(`mem:${memory.id}`))) {
        for (const memory of freshMemories) known.add(`mem:${memory.id}`);
        message = `${agentName} learned: ${freshMemories[freshMemories.length - 1]?.text ?? ""}`;
        for (const memory of freshMemories) {
          const entry = locate(`mem:${memory.id}`);
          if (!entry) continue;
          const via = memory.via ? nodeMap.get(`tool:${memory.via}`) : undefined;
          pending.push(`mem:${memory.id}`);
          queue.push({
            key: `m:${memory.id}`,
            d: via
              ? `${reversePath(via.d)}L${entry.from[0]} ${entry.from[1]}${entry.d.replace(/^M[^HVQL]+/, "")}`
              : entry.d,
            to: entry.key,
            id: `mem:${memory.id}`,
            learning: true,
          });
        }
      }

      if (message) this.announcement.set(message);
      if (queue.length === 0) return;
      if (prefersReducedMotion()) {
        const ids = new Set(pending);
        this.waiting.update((current) => current.filter((key) => !ids.has(key)));
        return;
      }
      this.waiting.update((current) => [...current, ...pending]);
      this.flights.update((current) => [...current, ...queue]);
    });

    afterRenderEffect(() => {
      const flights = this.flights();
      const svg = this.light()?.nativeElement;
      if (flights.length > 0 && svg) {
        for (const flight of flights) {
          if (this.handledFlights.has(flight.key)) continue;
          this.handledFlights.add(flight.key);
          const paths = [
            ...svg.querySelectorAll<SVGPathElement>(`path[data-flight="${flight.key}"]`),
          ];
          const length = paths[0]?.getTotalLength?.() ?? 0;
          if (!length || typeof paths[0]?.animate !== "function") {
            this.arrive(flight);
            this.done(flight);
            continue;
          }
          const duration = Math.max(520, Math.min(1300, 380 + length * 1.6));
          const animations = paths.map((element, index) => {
            const dash = (44 * (8 - index)) / 8;
            element.style.strokeDasharray = `${dash} ${length + 88}`;
            const offset = (value: number) => -(value - dash / 2);
            return element.animate(
              [
                { strokeDashoffset: `${offset(-22)}` },
                { strokeDashoffset: `${offset(length + 22)}` },
              ],
              { duration, easing: "cubic-bezier(0.45, 0, 0.3, 1)", fill: "both" },
            );
          });
          const timer = window.setTimeout(() => {
            this.arrive(flight);
            this.timers.delete(timer);
          }, duration * 0.88);
          this.timers.add(timer);
          const doneTimer = window.setTimeout(() => {
            animations.forEach((animation) => {
              try {
                animation.cancel();
              } catch {
                // Already finished.
              }
            });
            this.done(flight);
            this.timers.delete(doneTimer);
          }, duration);
          this.timers.add(doneTimer);
        }
      }
    });

    afterRenderEffect((onCleanup) => {
      if (!this.card()) return;
      const element = this.cardRef()?.nativeElement;
      if (!element) return;
      if (typeof element.showPopover === "function" && !element.hasAttribute("data-shown")) {
        try {
          element.showPopover();
        } catch {
          // The popover is already open.
        }
        element.setAttribute("data-shown", "");
      }
      const opener = this.openerRef;
      if (!opener) return;
      const place = () => {
        const cardWidth = element.offsetWidth;
        const cardHeight = element.offsetHeight;
        if (cardWidth === 0 || cardHeight === 0) return;
        const anchor = opener.getBoundingClientRect();
        const bounds = (this.root()?.nativeElement ?? document.body).getBoundingClientRect();
        const minX = Math.max(8, bounds.left);
        const maxX = Math.min(window.innerWidth - 8, bounds.right);
        const gap = this.card()?.kind === "add" ? 6 : 8;
        const below =
          anchor.bottom + gap + cardHeight <= window.innerHeight - 8 ||
          anchor.top - gap - cardHeight < 8;
        const top = below ? anchor.bottom + gap : anchor.top - gap - cardHeight;
        const left = Math.min(
          Math.max(anchor.left + anchor.width / 2 - cardWidth / 2, minX),
          Math.max(minX, maxX - cardWidth),
        );
        this.placement.update((current) =>
          current &&
          Math.abs(current.left - left) < 1 &&
          Math.abs(current.top - top) < 1 &&
          current.up === !below
            ? current
            : { left: Math.round(left), top: Math.round(top), up: !below },
        );
      };
      place();
      const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
      observer?.observe(element);
      window.addEventListener("scroll", place, true);
      window.addEventListener("resize", place);
      if (this.addWide() && this.card()?.kind === "add") element.focus({ preventScroll: true });
      onCleanup(() => {
        observer?.disconnect();
        window.removeEventListener("scroll", place, true);
        window.removeEventListener("resize", place);
      });
    });

    effect((onCleanup) => {
      const card = this.card();
      if (!card) return;
      const onPointerDown = (event: PointerEvent) => {
        const target = event.target;
        if (!(target instanceof Node)) return;
        if (this.cardRef()?.nativeElement.contains(target)) return;
        if (this.openerRef?.contains(target)) return;
        if (
          target instanceof Element &&
          target.closest(".ui-mgc__mem, .ui-mgc__tool, .ui-mgc__agent, .ui-mgc__more")
        ) {
          return;
        }
        if (card.kind === "memory") this.onSelect.emit(null);
        this.card.set(null);
        this.placement.set(null);
        this.addWide.set(false);
        this.openerRef = null;
      };
      document.addEventListener("pointerdown", onPointerDown);
      onCleanup(() => document.removeEventListener("pointerdown", onPointerDown));
    });

    effect((onCleanup) => {
      if (!this.card()) return;
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        if (this.card()?.kind === "memory") this.onSelect.emit(null);
        this.card.set(null);
        this.placement.set(null);
        this.addWide.set(false);
        const opener = this.openerRef;
        this.openerRef = null;
        opener?.focus();
      };
      document.addEventListener("keydown", onKeyDown);
      onCleanup(() => document.removeEventListener("keydown", onKeyDown));
    });

    this.destroyRef.onDestroy(() => {
      for (const timer of this.timers) window.clearTimeout(timer);
    });
  }

  protected rootClass(): string {
    return cn("ui-mgc", this.className());
  }

  protected rootLabel(): string {
    return this.title() ?? `${this.agent().name}'s memory`;
  }

  protected stageStyle(): string {
    return cssText({ height: px(this.view().stageHeight) });
  }

  protected agentStyle(): string {
    const view = this.view();
    return cssText({
      left: px(view.agentLeft),
      top: px(view.agentTop),
      width: px(view.agentWidth),
      height: px(view.agentHeight),
    });
  }

  protected entryStyle(entry: Entry): string {
    return cssText({ left: px(entry.left), top: px(entry.top), width: px(entry.width) });
  }

  protected headStyle(top: number): string {
    return cssText({ top: px(top), left: "30px" });
  }

  protected cardStyle(): string {
    const placement = this.placement();
    return placement ? cssText({ left: px(placement.left), top: px(placement.top) }) : "";
  }

  protected cellStyle(cell: number): string {
    return cssText({
      animationDelay: `${(Math.floor(cell / 3) + (cell % 3)) * 120}ms`,
    });
  }

  protected letter(name: string): string {
    return letter(name);
  }

  protected enabled(kind: "memory" | "tool", id: string, disabled: boolean | undefined): boolean {
    return this.overrides()[`${kind}:${id}`] ?? !disabled;
  }

  protected isOutdated(memory: Memory, replaced: Set<string>): boolean {
    return isOutdated(memory, replaced);
  }

  protected lineOff(entry: Entry): string | null {
    if (entry.node === "memory") {
      return this.enabled("memory", entry.memory?.id ?? "", entry.memory?.disabled) ? null : "";
    }
    if (entry.node === "tool") {
      return this.enabled("tool", entry.tool?.id ?? "", entry.tool?.disabled) ? null : "";
    }
    return null;
  }

  protected memoryLabel(memory: Memory, enabled: boolean, recalled: boolean): string {
    const origin = memory.artifact ? `, from ${memory.artifact.name}` : "";
    const parts = [`${memory.text}${origin}`];
    if (isOutdated(memory, this.replaced())) parts.push("outdated");
    if (!enabled) parts.push("switched off");
    if (recalled) parts.push("recalled now");
    return parts.join(", ");
  }

  protected toolLabel(tool: MemoryTool, enabled: boolean, inUse: boolean): string {
    return [
      tool.name,
      tool.access,
      tool.scope,
      !enabled ? "switched off" : null,
      inUse ? "in use" : null,
    ]
      .filter(Boolean)
      .join(", ");
  }

  protected toolWhat(tool: MemoryTool): string {
    return [tool.access, tool.scope].filter(Boolean).join(" · ");
  }

  protected toolWhen(tool: MemoryTool): string {
    return tool.used !== undefined && Number.isFinite(tool.used)
      ? (timeAgo(this.clock() - tool.used) ?? "")
      : "";
  }

  protected toolUsed(tool: MemoryTool): string | null {
    return tool.used !== undefined && Number.isFinite(tool.used)
      ? timeAgo(this.clock() - tool.used)
      : null;
  }

  protected toolCalls(tool: MemoryTool): number | null {
    return tool.calls !== undefined && Number.isFinite(tool.calls)
      ? Math.max(0, Math.round(tool.calls))
      : null;
  }

  protected taughtBy(tool: MemoryTool): Memory[] {
    return this.liveMemories().filter((memory) => memory.via === tool.id);
  }

  protected kindLabel(artifact: MemoryArtifact): string {
    return KIND_LABEL[artifactKind(artifact)];
  }

  protected learnedAt(memory: Memory): string | null {
    return memory.learned !== undefined && Number.isFinite(memory.learned)
      ? this.renderDate()(memory.learned)
      : null;
  }

  protected usesOf(memory: Memory): number | null {
    return memory.uses !== undefined && Number.isFinite(memory.uses)
      ? Math.max(0, Math.round(memory.uses))
      : null;
  }

  protected moreLabel(entry: Entry): string {
    return `${entry.more} more ${entry.side === "memory" ? "memories" : "tools"}`;
  }

  protected moreMemoryLabel(memory: Memory): string {
    return `${memory.text} ${memory.artifact?.name ?? memory.source ?? ""}`.trim();
  }

  protected hiddenGlyphs(
    entry: Entry,
  ): Array<{ id: string; artifact?: MemoryArtifact; tool?: MemoryTool }> {
    if (entry.side === "memory") {
      return this.liveMemories()
        .slice(VISIBLE_WITH_MORE)
        .slice(0, 3)
        .map((memory) => ({ id: memory.id, artifact: memory.artifact }));
    }
    return this.tools()
      .slice(VISIBLE_WITH_MORE)
      .slice(0, 3)
      .map((tool) => ({ id: tool.id, tool }));
  }

  protected hasOutput(output: object): boolean {
    return hasOutput(output);
  }

  protected memoryCardOpen(id: string): boolean {
    const card = this.card();
    return card?.kind === "memory" && card.id === id;
  }

  protected toolCardOpen(id: string): boolean {
    const card = this.card();
    return card?.kind === "tool" && card.id === id;
  }

  protected moreCardOpen(side: Side): boolean {
    const card = this.card();
    return card?.kind === "more" && card.side === side;
  }

  protected moreCardSide(): Side {
    const card = this.card();
    return card?.kind === "more" ? card.side : "memory";
  }

  protected artifactLine(artifact: MemoryArtifact): string {
    const via = this.viaTool();
    return `${this.kindLabel(artifact)}${via ? ` · via ${via.name}` : ""}`;
  }

  protected entryOld(entry: Entry): string | null {
    return entry.memory ? (isOutdated(entry.memory, this.replaced()) ? "" : null) : null;
  }

  protected toolNote(tool: MemoryTool): string {
    const calls = this.toolCalls(tool);
    return tool.note ?? (calls !== null ? `${calls} calls` : "");
  }

  protected openMemory(memory: Memory, element: HTMLElement | null): void {
    const current = this.card();
    const open = current?.kind === "memory" && current.id === memory.id;
    if (!open) {
      this.openerRef = element;
      this.placement.set(null);
    }
    this.card.set(open ? null : { kind: "memory", id: memory.id });
    this.onSelect.emit(open ? null : memory);
  }

  protected openTool(tool: MemoryTool, element: HTMLElement | null): void {
    const current = this.card();
    const open = current?.kind === "tool" && current.id === tool.id;
    if (this.card()?.kind === "memory") this.onSelect.emit(null);
    if (!open) {
      this.openerRef = element;
      this.placement.set(null);
    }
    this.card.set(open ? null : { kind: "tool", id: tool.id });
  }

  protected dismiss(): void {
    if (this.card()?.kind === "memory") this.onSelect.emit(null);
    this.card.set(null);
    this.placement.set(null);
    this.addWide.set(false);
    const opener = this.openerRef;
    this.openerRef = null;
    opener?.focus();
  }

  protected toggle(kind: "memory" | "tool", id: string, disabled: boolean | undefined): void {
    const next = !this.enabled(kind, id, disabled);
    this.overrides.update((current) => ({ ...current, [`${kind}:${id}`]: next }));
    this.onToggle.emit({ kind, id, enabled: next });
  }

  protected forget(memory: Memory): void {
    this.onForget.emit(memory);
    this.card.set(null);
    this.placement.set(null);
    this.addWide.set(false);
    this.openerRef = null;
    this.agentRef()?.nativeElement.focus();
  }

  protected onAgentClick(event: Event): void {
    if (!this.interactive()) return;
    if (this.card()?.kind === "add") {
      this.dismiss();
      return;
    }
    if (this.card()?.kind === "memory") this.onSelect.emit(null);
    this.openerRef = event.currentTarget as HTMLElement;
    this.placement.set(null);
    this.addWide.set(false);
    this.card.set({ kind: "add" });
  }

  protected onAgentKeyDown(event: KeyboardEvent): void {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      this.focusEntry("memory", this.memFocusIndex());
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      this.focusEntry("tool", this.toolFocusIndex());
    }
  }

  protected onEntryKeyDown(event: KeyboardEvent, side: Side, index: number): void {
    const order = side === "memory" ? this.memVisual() : this.toolVisual();
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        this.focusEntry(side, index + 1);
        break;
      case "ArrowUp":
        event.preventDefault();
        this.focusEntry(side, index - 1);
        break;
      case "Home":
        event.preventDefault();
        this.focusEntry(side, 0);
        break;
      case "End":
        event.preventDefault();
        this.focusEntry(side, order.length - 1);
        break;
      case "ArrowRight":
        event.preventDefault();
        if (side === "memory") this.agentRef()?.nativeElement.focus();
        else this.focusEntry("tool", this.toolFocusIndex());
        break;
      case "ArrowLeft":
        event.preventDefault();
        if (side === "tool") this.agentRef()?.nativeElement.focus();
        else this.focusEntry("memory", this.memFocusIndex());
        break;
      default:
        break;
    }
  }

  private focusEntry(side: Side, index: number): void {
    const order = side === "memory" ? this.memVisual() : this.toolVisual();
    if (order.length === 0) return;
    const target = order[Math.min(Math.max(index, 0), order.length - 1)];
    if (!target) return;
    this.root()
      ?.nativeElement.querySelector<HTMLElement>(`button[data-key="${target.key}"]`)
      ?.focus();
  }

  protected toggleMore(entry: Entry): void {
    const side = entry.side;
    const current = this.card();
    const open = current?.kind === "more" && current.side === side;
    if (this.card()?.kind === "memory") this.onSelect.emit(null);
    if (!open) {
      this.openerRef =
        this.root()?.nativeElement.querySelector<HTMLElement>(`button[data-key="${entry.key}"]`) ??
        null;
      this.placement.set(null);
    }
    this.card.set(open ? null : { kind: "more", side });
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.over.set(true);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.over.set(false);
    const files = Array.from(event.dataTransfer?.files ?? []);
    if (files.length > 0) {
      this.onAddFiles.emit(files);
      this.closeAdd();
    }
  }

  protected onFileChange(event: Event): void {
    const files = Array.from((event.currentTarget as HTMLInputElement).files ?? []);
    if (files.length > 0) {
      this.onAddFiles.emit(files);
      this.closeAdd();
    }
  }

  protected browseFile(): void {
    this.fileRef()?.nativeElement.click();
  }

  protected addTool(tool: MemoryTool): void {
    this.onAddTool.emit(tool);
    this.closeAdd();
  }

  protected closeAdd(): void {
    this.card.set(null);
    this.placement.set(null);
    this.addWide.set(false);
    this.openerRef = null;
    this.agentRef()?.nativeElement.focus();
  }

  private arrive(flight: Flight): void {
    this.waiting.update((current) => current.filter((key) => key !== flight.id));
    this.revealed.update((current) => ({
      ...current,
      [flight.to]: (current[flight.to] ?? 0) + 1,
    }));
  }

  private done(flight: Flight): void {
    this.handledFlights.delete(flight.key);
    this.flights.update((current) => current.filter((item) => item.key !== flight.key));
  }
}
