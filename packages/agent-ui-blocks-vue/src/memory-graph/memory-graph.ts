import {
  computed,
  defineComponent,
  h,
  onMounted,
  onScopeDispose,
  ref,
  shallowRef,
  watch,
  type Component,
  type PropType,
  type VNode,
  type VNodeChild,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { Switch as UISwitch } from "@ui-sdk/vue/switch";
import { Button } from "@danzatsu/agent-ui-vue/button";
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
  logo?: VNodeChild;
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
  logo?: VNodeChild;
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
  logo?: VNodeChild;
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
  /** Node key the overlay lands on (may be the "+more" node). */
  to: string;
  /** Waiting key removed when the light arrives. */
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
  /** Which edge of the node the connector arrives on: the got overlay's rotation. */
  edge: "left" | "right" | "top" | "bottom";
  from: [number, number];
  d: string;
}

/** Six spots a side, filled from the middle out: every other angle inwards-outwards. */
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

function MemoryLabel({
  memory,
  replaced,
  off,
  recalled,
}: {
  memory: Memory;
  replaced: Set<string>;
  off: boolean;
  recalled: boolean;
}): string {
  const origin = memory.artifact ? `, from ${memory.artifact.name}` : "";
  const parts = [`${memory.text}${origin}`];
  if (isOutdated(memory, replaced)) parts.push("outdated");
  if (off) parts.push("switched off");
  if (recalled) parts.push("recalled now");
  return parts.join(", ");
}

function letter(name: string): string {
  return name.trim().slice(0, 1).toUpperCase();
}

function ChatGlyph(): VNode {
  return h("svg", { viewBox: "0 0 24 24" }, [
    h("path", {
      d: "M9 3.5h9A3 3 0 0 1 21 6.5v6a3 3 0 0 1-3 3h-.5V18l-3-2.5H9a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3Z",
      fill: "#00A1FF",
    }),
    h("path", {
      d: "M3 9.5a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v5.5a3 3 0 0 1-3 3H9.2L5.5 21v-3H6a3 3 0 0 1-3-3z",
      fill: "#3CC7FF",
    }),
  ]);
}

function PdfGlyph(): VNode {
  return h("svg", { viewBox: "0 0 24 24" }, [
    h("rect", { x: "2", y: "2", width: "20", height: "20", rx: "5", fill: "#B30B00" }),
    h("path", {
      d: "M17.6 14.05c-.62-.63-2.3-.37-2.7-.32-.6-.57-1-1.27-1.15-1.52.21-.62.36-1.24.37-1.9 0-.57-.23-1.19-.87-1.19-.23 0-.45.14-.57.33-.28.48-.17 1.45.27 2.45a15.7 15.7 0 0 1-1.03 2.58c-.95.37-2.95 1.29-3.14 2.3-.06.3.04.6.27.79.23.18.5.25.78.25 1.13 0 2.26-1.55 3.03-2.89.65-.21 1.67-.52 2.69-.7 1.2 1.06 2.25 1.23 2.79 1.23.73 0 1-.32 1.08-.53.15-.37.03-.78-.1-.88Zm-.75.52c-.04.22-.26.37-.6.37-.08 0-.17-.01-.26-.04-.61-.15-1.18-.45-1.67-.85.41-.06 1.34-.15 2.01 0 .26.07.53.23.52.52Zm-4.22-5.13c.04-.07.12-.11.2-.11.21 0 .25.25.25.46-.02.48-.11.95-.27 1.41-.35-.92-.28-1.56-.18-1.76Zm-.04 4.39c.25-.48.6-1.37.73-1.74.28.47.75 1.02 1 1.27 0 .02-.98.21-1.73.47Zm-1.84 1.24c-.72 1.18-1.46 1.93-1.86 1.93a.38.38 0 0 1-.21-.06.32.32 0 0 1-.12-.28c.05-.43.88-1.05 2.19-1.59Z",
      fill: "#fff",
    }),
  ]);
}

function WordGlyph(): VNode {
  return h("svg", { viewBox: "0 0 32 32" }, [
    h("path", {
      d: "M28.806 3H9.705A1.192 1.192 0 0 0 8.512 4.191V9.5L19.581 12.75 30 9.5V4.191A1.192 1.192 0 0 0 28.806 3Z",
      fill: "#41A5EE",
    }),
    h("path", { d: "M30 9.5H8.512V16l11.069 1.95L30 16Z", fill: "#2B7CD3" }),
    h("path", { d: "M8.512 16v6.5l10.418 1.3L30 22.5V16Z", fill: "#185ABD" }),
    h("path", {
      d: "M9.705 29h19.1A1.192 1.192 0 0 0 30 27.809V22.5H8.512v5.309A1.192 1.192 0 0 0 9.705 29Z",
      fill: "#103F91",
    }),
    h("rect", { x: "2", y: "8", width: "16", height: "16", rx: "1.19", fill: "#185ABD" }),
    h("path", {
      d: "M7.05 19.1c.04.27.06.5.07.7h.03c.02-.19.05-.42.1-.69l.11-.6 1.24-5.33h1.6l1.29 5.25c.07.31.13.62.16.94h.03c.03-.31.07-.61.12-.91l1.03-5.28h1.46l-1.8 7.64h-1.71l-1.23-5.07a7.6 7.6 0 0 1-.12-.62 5.6 5.6 0 0 1-.06-.4h-.02l-.08.44c-.03.17-.07.36-.11.56l-1.15 5.09H6.39l-1.84-7.64h1.5l1.13 5.35c.03.11.05.25.07.42Z",
      fill: "#fff",
    }),
  ]);
}

function ExcelGlyph(): VNode {
  return h("svg", { viewBox: "0 0 32 32" }, [
    h("path", {
      d: "M19.581 15.35 8.512 13.4v14.409A1.192 1.192 0 0 0 9.705 29h19.1A1.192 1.192 0 0 0 30 27.809V22.5Z",
      fill: "#185C37",
    }),
    h("path", {
      d: "M19.581 3H9.705A1.192 1.192 0 0 0 8.512 4.191V9.5L19.581 16l5.861 1.95L30 16V9.5Z",
      fill: "#21A366",
    }),
    h("path", { d: "M8.512 9.5h11.069V16H8.512Z", fill: "#107C41" }),
    h("path", {
      d: "M28.806 3h-9.225v6.5H30V4.191A1.192 1.192 0 0 0 28.806 3Z",
      fill: "#33C481",
    }),
    h("path", { d: "M19.581 16H30v6.5H19.581Z", fill: "#107C41" }),
    h("rect", { x: "2", y: "8", width: "16", height: "16", rx: "1.19", fill: "#107C41" }),
    h("path", {
      d: "m5.9 20.4 3.27-5.07-3-5.04h2.4l1.64 3.2c.15.3.25.53.3.68h.02c.1-.24.22-.46.34-.7l1.75-3.18h2.21l-3.07 5.01 3.15 5.1h-2.36l-1.89-3.54a2.86 2.86 0 0 1-.22-.47h-.03a2.2 2.2 0 0 1-.22.46l-1.95 3.55Z",
      fill: "#fff",
    }),
  ]);
}

function MailGlyph(): VNode {
  return h("svg", { viewBox: "0 0 24 24" }, [
    h("rect", { x: "2", y: "4", width: "20", height: "16", rx: "3", fill: "#5B8DEF" }),
    h("path", {
      d: "m4 7 8 6 8-6",
      fill: "none",
      stroke: "#fff",
      "stroke-width": "1.6",
      "stroke-linecap": "round",
    }),
  ]);
}

function LinkGlyph(): VNode {
  return h("svg", { viewBox: "0 0 24 24" }, [
    h("path", {
      d: "M10 14a4 4 0 0 0 5.7 0l2.6-2.6a4 4 0 0 0-5.7-5.7L11.4 7",
      fill: "none",
      stroke: "#8A8F98",
      "stroke-width": "1.8",
      "stroke-linecap": "round",
    }),
    h("path", {
      d: "M14 10a4 4 0 0 0-5.7 0l-2.6 2.6a4 4 0 0 0 5.7 5.7l1.2-1.2",
      fill: "none",
      stroke: "#8A8F98",
      "stroke-width": "1.8",
      "stroke-linecap": "round",
    }),
  ]);
}

function PageGlyph(): VNode {
  return h("svg", { viewBox: "0 0 24 24" }, [
    h("path", { d: "M6 2h8l4 4v16H6z", fill: "#E8EAED" }),
    h("path", { d: "M14 2v4h4", fill: "#C7CBD1" }),
    h("path", {
      d: "M8.5 12h7M8.5 16h7",
      stroke: "#B4B8BF",
      "stroke-width": "1.4",
      "stroke-linecap": "round",
    }),
  ]);
}

function FileGlyph({ artifact }: { artifact: MemoryArtifact }): VNodeChild {
  if (artifact.logo) return artifact.logo;
  switch (artifactKind(artifact)) {
    case "chat":
      return ChatGlyph();
    case "mail":
      return MailGlyph();
    case "link":
      return LinkGlyph();
    case "doc":
    case "md":
      return WordGlyph();
    case "sheet":
    case "csv":
      return ExcelGlyph();
    case "pdf":
      return PdfGlyph();
    default:
      return PageGlyph();
  }
}

const PIXEL_CELL_KEYS = ["a", "b", "c", "d", "e", "f", "g", "h", "i"] as const;

const PixelMark = defineComponent({
  name: "PixelMark",
  props: {
    id: { type: String, required: true },
    busy: { type: Boolean, default: false },
  },
  setup(props) {
    return () => {
      const cells = pixelCells(props.id);
      return h(
        "span",
        { class: "ui-mgc__mark", "data-busy": props.busy ? "" : undefined, "aria-hidden": "true" },
        cells.map((on, cell) =>
          h("i", {
            key: PIXEL_CELL_KEYS[cell] ?? cell,
            "data-on": on ? "" : undefined,
            style: { animationDelay: `${(Math.floor(cell / 3) + (cell % 3)) * 120}ms` },
          }),
        ),
      );
    };
  },
});

/** A comet of eight stroked paths: the light running from the agent to a fresh node. */
const FlightLight = defineComponent({
  name: "FlightLight",
  props: {
    d: { type: String, required: true },
    onArrive: { type: Function as PropType<() => void>, required: true },
    onDone: { type: Function as PropType<() => void>, required: true },
  },
  setup(props) {
    const paths: Array<SVGPathElement | null> = [];
    let dispose: (() => void) | undefined;

    onMounted(() => {
      const elements = paths.filter((element): element is SVGPathElement => Boolean(element));
      const length = elements[0]?.getTotalLength?.() ?? 0;
      if (!length || typeof elements[0]?.animate !== "function") {
        props.onArrive();
        props.onDone();
        return;
      }
      const duration = Math.max(520, Math.min(1300, 380 + length * 1.6));
      const animations = elements.map((element, index) => {
        const dash = (44 * (8 - index)) / 8;
        element.style.strokeDasharray = `${dash} ${length + 88}`;
        const offset = (value: number) => -(value - dash / 2);
        return element.animate(
          [{ strokeDashoffset: `${offset(-22)}` }, { strokeDashoffset: `${offset(length + 22)}` }],
          { duration, easing: "cubic-bezier(0.45, 0, 0.3, 1)", fill: "both" },
        );
      });
      const timer = window.setTimeout(() => props.onArrive(), duration * 0.88);
      const last = animations[animations.length - 1];
      if (last) last.onfinish = () => props.onDone();
      dispose = () => {
        window.clearTimeout(timer);
        for (const animation of animations) animation.cancel();
      };
    });

    onScopeDispose(() => dispose?.());

    return () =>
      Array.from({ length: 8 }, (_, index) =>
        h("path", {
          key: index,
          ref: (element: unknown) => {
            paths[index] = element as SVGPathElement | null;
          },
          d: props.d,
        }),
      );
  },
});

function PlusGlyph(): VNode {
  return h("svg", { viewBox: "0 0 16 16", width: "12", height: "12", "aria-hidden": "true" }, [
    h("path", {
      d: "M8 3v10M3 8h10",
      stroke: "currentColor",
      "stroke-width": "1.6",
      "stroke-linecap": "round",
    }),
  ]);
}

function CloseGlyph(): VNode {
  return h("svg", { viewBox: "0 0 16 16", width: "14", height: "14", "aria-hidden": "true" }, [
    h("path", {
      d: "M4 4l8 8M12 4l-8 8",
      stroke: "currentColor",
      "stroke-width": "1.6",
      "stroke-linecap": "round",
    }),
  ]);
}

function OpenGlyph(): VNode {
  return h("svg", { viewBox: "0 0 16 16", width: "14", height: "14", "aria-hidden": "true" }, [
    h("path", {
      d: "M6 10l4-4M7 4h5v5",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.6",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
  ]);
}

function ForgetGlyph(): VNode {
  return h(
    "svg",
    {
      viewBox: "0 0 24 24",
      width: "14",
      height: "14",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.8",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [
      h("path", {
        d: "M4 7h16M9 7V5h6v2M6.5 7l.8 12a2 2 0 0 0 2 1.9h5.4a2 2 0 0 0 2-1.9l.8-12M10 11v6M14 11v6",
      }),
    ],
  );
}

function FolderGlyph(): VNode {
  return h("svg", { viewBox: "0 0 67 67", fill: "none", "aria-hidden": "true" }, [
    h("path", {
      d: "M11.17 15.35v15.36h44.67v-6.98c0-3.86-3.13-6.98-6.98-6.98H33.5l-3.93-5.89a5.58 5.58 0 0 0-4.64-2.49h-6.78c-3.86 0-6.98 3.13-6.98 6.98Z",
      fill: "#00A1FF",
    }),
    h("path", {
      d: "M33.5 16.75l-3.93-5.89a5.58 5.58 0 0 0-4.64-2.49h-6.78c-3.86 0-6.98 3.13-6.98 6.98v15.36h44.67v-6.98c0-3.86-3.13-6.98-6.98-6.98H33.5Zm0 0h-9.77",
      stroke: "#00A1FF",
      "stroke-width": "4.19",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
    h("path", {
      d: "M6.59 42.38c-1.05-5.26-1.57-7.89-.08-9.67l.31-.34c1.66-1.66 4.59-1.66 10.45-1.66h32.46c5.86 0 8.79 0 10.45 1.66l.31.34c1.49 1.78.97 4.41-.08 9.67-1.51 7.56-2.26 11.34-5.1 13.66l-.6.46c-3.01 2.13-7.23 2.13-15.66 2.13h-11.1c-8.43 0-12.64 0-15.66-2.13l-.6-.46c-2.84-2.32-3.6-6.1-5.1-13.66Z",
      fill: "#3CC7FF",
      stroke: "#3CC7FF",
      "stroke-width": "4.19",
    }),
  ]);
}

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
  const points: Array<{ to: [number, number]; control?: [number, number] }> = [];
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

function elementOf(instance: unknown): HTMLElement | null {
  if (!instance) return null;
  if (instance instanceof Element) return instance as HTMLElement;
  if (typeof instance !== "object") return null;
  const el = Reflect.get(instance, "$el");
  return el instanceof HTMLElement ? el : null;
}

export const MemoryGraph = defineComponent({
  name: "MemoryGraph",
  inheritAttrs: false,
  props: {
    agent: { type: Object as PropType<MemoryGraphAgent>, required: true },
    memories: { type: Array as PropType<Memory[]>, required: true },
    tools: { type: Array as PropType<MemoryTool[]>, required: true },
    using: { type: Array as PropType<string[]>, default: () => [] },
    recalling: { type: Array as PropType<string[]>, default: () => [] },
    onToggle: {
      type: Function as PropType<(kind: "memory" | "tool", id: string, enabled: boolean) => void>,
      default: undefined,
    },
    onForget: { type: Function as PropType<(memory: Memory) => void>, default: undefined },
    catalog: { type: Array as PropType<MemoryTool[]>, default: () => [] },
    onAddTool: { type: Function as PropType<(tool: MemoryTool) => void>, default: undefined },
    onAddFiles: { type: Function as PropType<(files: File[]) => void>, default: undefined },
    onSelect: { type: Function as PropType<(memory: Memory | null) => void>, default: undefined },
    title: { type: String, default: undefined },
    now: { type: Number, default: undefined },
    renderDate: {
      type: Function as PropType<(ms: number) => string>,
      default: DEFAULT_FORMAT_DATE,
    },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const rootRef = shallowRef<HTMLElement | null>(null);
    const cardRef = shallowRef<HTMLElement | null>(null);
    let agentEl: HTMLButtonElement | null = null;
    let fileEl: HTMLInputElement | null = null;
    let openerEl: HTMLElement | null = null;
    const nodeEls: Record<string, HTMLElement | null> = {};
    let known: Set<string> | null = null;
    let knownUsing: Set<string> | null = null;
    let flightSeq = 0;

    const width = ref(760);
    const card = shallowRef<CardState | null>(null);
    const addWide = ref(false);
    const placement = shallowRef<{ left: number; top: number; up: boolean } | null>(null);
    const overrides = shallowRef<Record<string, boolean>>({});
    const memFocus = ref(0);
    const toolFocus = ref(0);
    const hovered = shallowRef<string | null>(null);
    const waiting = shallowRef<string[]>([]);
    const revealed = shallowRef<Record<string, number>>({});
    const flights = shallowRef<Flight[]>([]);
    const announcement = ref("");
    const over = ref(false);

    const liveMemories = computed(() => props.memories);
    const replaced = computed(
      () =>
        new Set(
          props.memories.map((memory) => memory.replaces).filter((id): id is string => Boolean(id)),
        ),
    );
    const interactive = computed(
      () =>
        Boolean(props.onAddFiles) ||
        (Boolean(props.onAddTool) &&
          props.catalog.some((tool) => !props.tools.some((current) => current.id === tool.id))),
    );
    const toolMap = computed(() => new Map(props.tools.map((tool) => [tool.id, tool])));

    const isEnabled = (
      kind: "memory" | "tool",
      id: string,
      disabled: boolean | undefined,
    ): boolean => overrides.value[`${kind}:${id}`] ?? !disabled;

    const clock = useNow(
      () => props.tools.some((tool) => tool.used !== undefined),
      () => props.now,
    );
    const activeTools = computed(() =>
      props.tools.filter(
        (tool) => props.using.includes(tool.id) && isEnabled("tool", tool.id, tool.disabled),
      ),
    );
    const activeMemories = computed(() =>
      props.memories.filter(
        (memory) =>
          props.recalling.includes(memory.id) && isEnabled("memory", memory.id, memory.disabled),
      ),
    );
    const learning = computed(
      () =>
        waiting.value.some((key) => key.startsWith("mem:")) ||
        flights.value.some((item) => item.learning),
    );
    const remembered = computed(
      () => props.memories.filter((memory) => !isOutdated(memory, replaced.value)).length,
    );
    const countLabel = computed(() =>
      remembered.value === 0
        ? "Nothing remembered yet"
        : remembered.value === 1
          ? "1 memory"
          : `${remembered.value} memories`,
    );
    const status = computed(() =>
      activeTools.value.length
        ? `Using ${activeTools.value.map((tool) => tool.name).join(", ")}`
        : activeMemories.value.length
          ? `Recalling ${activeMemories.value.length} ${activeMemories.value.length === 1 ? "memory" : "memories"}`
          : learning.value
            ? "Learning…"
            : countLabel.value,
    );
    const busy = computed(
      () => activeTools.value.length > 0 || activeMemories.value.length > 0 || learning.value,
    );

    const stageData = computed(() => {
      const stageWidth = width.value;
      const wide = stageWidth >= WIDE_AT;
      const agentHeight = props.tools.length > 0 ? AGENT_H : AGENT_H_NO_TOOLS;
      const agentWidth = wide ? AGENT_W : Math.min(stageWidth, NARROW_AGENT_W);
      const agentLeft = wide ? Math.round(stageWidth / 2 - AGENT_W / 2) : 0;
      const agentTop = wide ? Math.round(STAGE_H / 2 - agentHeight / 2) : 0;

      const memoryMore =
        props.memories.length > SPOTS ? props.memories.length - VISIBLE_WITH_MORE : 0;
      const visibleMemories =
        memoryMore > 0 ? props.memories.slice(0, VISIBLE_WITH_MORE) : props.memories;
      const toolMore = props.tools.length > SPOTS ? props.tools.length - VISIBLE_WITH_MORE : 0;
      const visibleTools = toolMore > 0 ? props.tools.slice(0, VISIBLE_WITH_MORE) : props.tools;

      const entries: Entry[] = [];
      const heads: Array<{ side: Side; top: number; count: number }> = [];
      let narrowCursor = agentHeight + 12;

      if (wide) {
        const slots = middleOut(SPOTS);
        const place = (side: Side, item: Memory | MemoryTool, index: number) => {
          const slot = slots[index] ?? slots[slots.length - 1] ?? 0;
          const box = ringBox(stageWidth, slot, side === "memory" ? -1 : 1, STAGE_H);
          const memory = "text" in item ? item : undefined;
          entries.push({
            key: `${side === "memory" ? "mem" : "tool"}:${item.id}`,
            side,
            node: side,
            slot,
            memory,
            tool: "text" in item ? undefined : item,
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
            const memory = "text" in item ? item : undefined;
            entries.push({
              key: `${side === "memory" ? "mem" : "tool"}:${item.id}`,
              side,
              node: side,
              slot: 0,
              memory,
              tool: "text" in item ? undefined : item,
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
          props.memories,
          props.memories.filter((memory) => !isOutdated(memory, replaced.value)).length,
        );
        stack("tool", props.tools, props.tools.length);
        for (const entry of entries) {
          entry.d = elbowPath(18, agentHeight, NARROW_NODE_X, entry.top + NODE_H / 2);
        }
      }
      const stageHeight = wide ? STAGE_H : narrowCursor;

      const dots = [
        ...new Map(entries.map((entry) => [entry.from.join("-"), entry.from])).values(),
      ];
      const entryMap = new Map(entries.map((entry) => [entry.key, entry]));
      const memEntries = entries.filter((entry) => entry.side === "memory");
      const toolEntries = entries.filter((entry) => entry.side === "tool");
      const byPosition = (a: Entry, b: Entry) => a.top - b.top || a.left - b.left;
      const memVisual = [...memEntries].toSorted(byPosition);
      const toolVisual = [...toolEntries].toSorted(byPosition);
      const memIndex = new Map(memVisual.map((entry, index) => [entry.key, index]));
      const toolIndex = new Map(toolVisual.map((entry, index) => [entry.key, index]));
      const memFocusIndex = Math.min(memFocus.value, Math.max(0, memVisual.length - 1));
      const toolFocusIndex = Math.min(toolFocus.value, Math.max(0, toolVisual.length - 1));

      return {
        stageWidth,
        wide,
        agentHeight,
        agentWidth,
        agentLeft,
        agentTop,
        memoryMore,
        toolMore,
        visibleMemories,
        visibleTools,
        entries,
        heads,
        stageHeight,
        dots,
        entryMap,
        memEntries,
        toolEntries,
        memVisual,
        toolVisual,
        memIndex,
        toolIndex,
        memFocusIndex,
        toolFocusIndex,
      };
    });

    const hotKeys = computed(
      () =>
        new Set<string>([
          ...activeTools.value.map((tool) => `tool:${tool.id}`),
          ...activeMemories.value.map((memory) => `mem:${memory.id}`),
        ]),
    );

    const openMemory = (memory: Memory, element: HTMLElement | null) => {
      const open = card.value?.kind === "memory" && card.value.id === memory.id;
      if (!open) {
        openerEl = element;
        placement.value = null;
      }
      card.value = open ? null : { kind: "memory", id: memory.id };
      props.onSelect?.(open ? null : memory);
    };

    const openTool = (tool: MemoryTool, element: HTMLElement | null) => {
      const open = card.value?.kind === "tool" && card.value.id === tool.id;
      if (card.value?.kind === "memory") props.onSelect?.(null);
      if (!open) {
        openerEl = element;
        placement.value = null;
      }
      card.value = open ? null : { kind: "tool", id: tool.id };
    };

    const dismiss = () => {
      if (card.value?.kind === "memory") props.onSelect?.(null);
      card.value = null;
      placement.value = null;
      addWide.value = false;
      const opener = openerEl;
      openerEl = null;
      if (opener) opener.focus();
    };

    const toggle = (kind: "memory" | "tool", id: string, disabled: boolean | undefined) => {
      const next = !isEnabled(kind, id, disabled);
      overrides.value = { ...overrides.value, [`${kind}:${id}`]: next };
      props.onToggle?.(kind, id, next);
    };

    const forget = (memory: Memory) => {
      props.onForget?.(memory);
      card.value = null;
      placement.value = null;
      addWide.value = false;
      openerEl = null;
      agentEl?.focus();
    };

    const focusEntry = (side: Side, index: number) => {
      const order = side === "memory" ? stageData.value.memVisual : stageData.value.toolVisual;
      if (order.length === 0) return;
      const target = order[Math.min(Math.max(index, 0), order.length - 1)];
      if (target) nodeEls[target.key]?.focus();
    };

    const onEntryKeyDown = (event: KeyboardEvent, side: Side, index: number) => {
      const order = side === "memory" ? stageData.value.memVisual : stageData.value.toolVisual;
      switch (event.key) {
        case "ArrowDown":
          event.preventDefault();
          focusEntry(side, index + 1);
          break;
        case "ArrowUp":
          event.preventDefault();
          focusEntry(side, index - 1);
          break;
        case "Home":
          event.preventDefault();
          focusEntry(side, 0);
          break;
        case "End":
          event.preventDefault();
          focusEntry(side, order.length - 1);
          break;
        case "ArrowRight":
          event.preventDefault();
          if (side === "memory") agentEl?.focus();
          else focusEntry("tool", stageData.value.toolFocusIndex);
          break;
        case "ArrowLeft":
          event.preventDefault();
          if (side === "tool") agentEl?.focus();
          else focusEntry("memory", stageData.value.memFocusIndex);
          break;
        default:
          break;
      }
    };

    const onAgentKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        focusEntry("memory", stageData.value.memFocusIndex);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        focusEntry("tool", stageData.value.toolFocusIndex);
      }
    };

    onMounted(() => {
      const element = rootRef.value;
      if (!element) return;
      const measure = () => {
        const next = element.getBoundingClientRect().width;
        if (next > 0) width.value = next;
      };
      measure();
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      onScopeDispose(() => observer.disconnect());
    });

    watch(
      [() => props.memories, () => props.tools, () => props.using, () => props.agent.name, toolMap],
      () => {
        const currentKnown = known;
        if (currentKnown === null) {
          known = new Set([
            ...props.memories.map((memory) => `mem:${memory.id}`),
            ...props.tools.map((tool) => `tool:${tool.id}`),
          ]);
          knownUsing = new Set(props.using);
          return;
        }
        const nodeMap = stageData.value.entryMap;
        if (!nodeMap) return;
        const locate = (key: string) =>
          nodeMap.get(key) ??
          (key.startsWith("mem:") ? nodeMap.get("more:memory") : nodeMap.get("more:tool"));
        const queue: Flight[] = [];
        const pending: string[] = [];
        let message: string | null = null;

        const introduced = props.using.filter(
          (id) => toolMap.value.has(id) && !knownUsing?.has(id),
        );
        if (introduced.length > 0) {
          knownUsing = new Set([...introduced, ...(knownUsing ?? [])]);
          const names = introduced
            .map((id) => toolMap.value.get(id)?.name)
            .filter((name): name is string => Boolean(name));
          if (names.length > 0) message = `${props.agent.name} is using ${names.join(", ")}`;
          for (const id of introduced) {
            const entry = locate(`tool:${id}`);
            if (entry) {
              queue.push({
                key: `u:${id}:${(flightSeq += 1)}`,
                d: entry.d,
                to: entry.key,
                id: `tool:${id}`,
                learning: false,
              });
            }
          }
        }

        const freshTools = props.tools.filter((tool) => !currentKnown.has(`tool:${tool.id}`));
        if (freshTools.length > 0 && freshTools.every((tool) => locate(`tool:${tool.id}`))) {
          for (const tool of freshTools) currentKnown.add(`tool:${tool.id}`);
          message = `${props.agent.name} can now reach ${freshTools.map((tool) => tool.name).join(", ")}`;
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

        const freshMemories = props.memories.filter(
          (memory) => !currentKnown.has(`mem:${memory.id}`),
        );
        if (
          freshMemories.length > 0 &&
          freshMemories.every((memory) => locate(`mem:${memory.id}`))
        ) {
          for (const memory of freshMemories) currentKnown.add(`mem:${memory.id}`);
          message = `${props.agent.name} learned: ${freshMemories[freshMemories.length - 1]?.text ?? ""}`;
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

        if (message) announcement.value = message;
        if (queue.length === 0) return;
        if (prefersReducedMotion()) {
          waiting.value = waiting.value.filter((key) => !pending.includes(key));
          return;
        }
        waiting.value = [...waiting.value, ...pending];
        flights.value = [...flights.value, ...queue];
      },
      { immediate: true, flush: "post" },
    );

    watch(
      [card, addWide],
      (_values, _previous, onCleanup) => {
        const current = card.value;
        if (!current) return;
        const element = cardRef.value;
        if (!element) return;
        if (typeof element.showPopover === "function" && !element.hasAttribute("data-shown")) {
          try {
            element.showPopover();
          } catch {
            // The popover is already open.
          }
          element.setAttribute("data-shown", "");
        }
        const opener = openerEl;
        if (!opener) return;
        const place = () => {
          const cardWidth = element.offsetWidth;
          const cardHeight = element.offsetHeight;
          if (cardWidth === 0 || cardHeight === 0) return;
          const anchor = opener.getBoundingClientRect();
          const bounds = (rootRef.value ?? document.body).getBoundingClientRect();
          const minX = Math.max(8, bounds.left);
          const maxX = Math.min(window.innerWidth - 8, bounds.right);
          const gap = current.kind === "add" ? 6 : 8;
          const below =
            anchor.bottom + gap + cardHeight <= window.innerHeight - 8 ||
            anchor.top - gap - cardHeight < 8;
          const top = below ? anchor.bottom + gap : anchor.top - gap - cardHeight;
          const left = Math.min(
            Math.max(anchor.left + anchor.width / 2 - cardWidth / 2, minX),
            Math.max(minX, maxX - cardWidth),
          );
          const currentPlacement = placement.value;
          placement.value =
            currentPlacement &&
            Math.abs(currentPlacement.left - left) < 1 &&
            Math.abs(currentPlacement.top - top) < 1 &&
            currentPlacement.up === !below
              ? currentPlacement
              : { left: Math.round(left), top: Math.round(top), up: !below };
        };
        place();
        const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
        observer?.observe(element);
        window.addEventListener("scroll", place, true);
        window.addEventListener("resize", place);
        if (addWide.value && current.kind === "add") element.focus({ preventScroll: true });
        onCleanup(() => {
          observer?.disconnect();
          window.removeEventListener("scroll", place, true);
          window.removeEventListener("resize", place);
        });
      },
      { flush: "post" },
    );

    watch(
      card,
      (current, _previous, onCleanup) => {
        if (!current) return;
        const onPointerDown = (event: PointerEvent) => {
          const target = event.target;
          if (!(target instanceof Node)) return;
          if (cardRef.value?.contains(target)) return;
          if (openerEl?.contains(target)) return;
          if (
            target instanceof Element &&
            target.closest(".ui-mgc__mem, .ui-mgc__tool, .ui-mgc__agent, .ui-mgc__more")
          ) {
            return;
          }
          if (current.kind === "memory") props.onSelect?.(null);
          card.value = null;
          placement.value = null;
          addWide.value = false;
          openerEl = null;
        };
        const onKeyDown = (event: KeyboardEvent) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          if (current.kind === "memory") props.onSelect?.(null);
          card.value = null;
          placement.value = null;
          addWide.value = false;
          const opener = openerEl;
          openerEl = null;
          if (opener) opener.focus();
        };
        document.addEventListener("pointerdown", onPointerDown);
        document.addEventListener("keydown", onKeyDown);
        onCleanup(() => {
          document.removeEventListener("pointerdown", onPointerDown);
          document.removeEventListener("keydown", onKeyDown);
        });
      },
      { flush: "post" },
    );

    const hoveredMemoryId = computed(() =>
      hovered.value?.startsWith("mem:") ? hovered.value.slice(4) : null,
    );
    const pointedId = computed(
      () => (card.value?.kind === "memory" ? card.value.id : null) ?? hoveredMemoryId.value,
    );
    const linkedToolId = computed(() =>
      pointedId.value
        ? liveMemories.value.find((entry) => entry.id === pointedId.value)?.via
        : undefined,
    );
    const links = computed(() => {
      const result: Array<{ key: string; d: string; replace: boolean }> = [];
      if (!pointedId.value || !stageData.value.wide) return result;
      const seen = new Set<string>();
      const memory = liveMemories.value.find((entry) => entry.id === pointedId.value);
      const pair = (aId: string, bId: string, replace: boolean) => {
        if (aId === bId) return;
        const key = `${[aId, bId].toSorted().join("|")}${replace ? "|replace" : ""}`;
        if (seen.has(key)) return;
        const a = stageData.value.entryMap.get(`mem:${aId}`);
        const b = stageData.value.entryMap.get(`mem:${bId}`);
        if (!a || !b) return;
        seen.add(key);
        result.push({ key, d: linkPath(a, b, result.length), replace });
      };
      if (memory) {
        for (const id of memory.related ?? []) pair(memory.id, id, false);
        for (const other of liveMemories.value) {
          if (other.related?.includes(memory.id)) pair(other.id, memory.id, false);
        }
        if (memory.replaces) pair(memory.id, memory.replaces, true);
        for (const other of liveMemories.value) {
          if (other.replaces === memory.id) pair(other.id, memory.id, true);
        }
      }
      return result;
    });
    const linkedIds = computed(() => {
      const ids = new Set<string>();
      for (const link of links.value) {
        for (const id of link.key.split("|").slice(0, 2)) ids.add(id);
      }
      return ids;
    });

    const cardMemory = computed(() => {
      const current = card.value;
      return current?.kind === "memory"
        ? liveMemories.value.find((memory) => memory.id === current.id)
        : undefined;
    });
    const cardTool = computed(() =>
      card.value?.kind === "tool" ? toolMap.value.get(card.value.id) : undefined,
    );

    const gotOverlay = (entry: Entry): VNode | null => {
      if (!(revealed.value[entry.key] ?? 0)) return null;
      return h("span", { class: "ui-mgc__got", "data-side": entry.edge }, [
        h("span", { class: "ui-mgc__floor" }, [
          h("span", { class: "ui-mgc__floor-turn" }, [
            h("span", { class: "ui-mgc__floor-rise" }, [
              h("span", { class: "ui-mgc__gf ui-mgc__gf--color" }, [
                h("span", { class: "ui-mgc__gf-bleed" }, [
                  h("svg", { viewBox: "0 0 2200 931", "aria-hidden": "true" }, [
                    h("path", {
                      d: "M0 931V212Q420 44 900 170t1300 60v701Z",
                      fill: "#0190fe",
                      opacity: "0.5",
                    }),
                  ]),
                ]),
              ]),
              h("span", { class: "ui-mgc__gf ui-mgc__gf--light" }, [
                h("span", { class: "ui-mgc__gf-bleed" }, [
                  h("svg", { viewBox: "0 0 2200 785", "aria-hidden": "true" }, [
                    h("path", {
                      d: "M0 785V196Q520 20 1080 150t1120 70v565Z",
                      fill: "#ffffff",
                      opacity: "0.6",
                    }),
                  ]),
                ]),
              ]),
            ]),
          ]),
        ]),
      ]);
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const st = stageData.value;
      const rememberedNow = remembered.value;
      const countLabelNow = countLabel.value;
      const statusNow = status.value;
      const busyNow = busy.value;
      const hot = hotKeys.value;
      const linksNow = links.value;
      const linked = linkedIds.value;
      const waitingKeys = new Set(waiting.value);
      const currentCard = card.value;
      const cardMem = cardMemory.value;
      const cardToolValue = cardTool.value;
      const relatedOfCard = cardMem
        ? liveMemories.value.filter(
            (other) =>
              other.id !== cardMem.id &&
              (cardMem.related?.includes(other.id) || other.related?.includes(cardMem.id)),
          )
        : [];
      const viaTool = cardMem?.via ? toolMap.value.get(cardMem.via) : undefined;
      const replacedMemory = cardMem?.replaces
        ? liveMemories.value.find((memory) => memory.id === cardMem.replaces)
        : undefined;
      const replacedByMemory = cardMem
        ? liveMemories.value.find((memory) => memory.replaces === cardMem.id)
        : undefined;

      const nodeRef = (key: string) => (instance: unknown) => {
        nodeEls[key] = elementOf(instance);
      };

      const renderMemory = (entry: Entry, memory: Memory): VNode => {
        const visual = st.memIndex.get(entry.key) ?? 0;
        const enabled = isEnabled("memory", memory.id, memory.disabled);
        const outdated = isOutdated(memory, replaced.value);
        const open = currentCard?.kind === "memory" && currentCard.id === memory.id;
        const recalled = activeMemories.value.some((item) => item.id === memory.id);
        return h(
          Button,
          {
            unstyled: true,
            key: entry.key,
            ref: nodeRef(entry.key),
            type: "button",
            className: "ui-mgc__node ui-mgc__mem",
            tabindex: visual === st.memFocusIndex ? 0 : -1,
            "aria-haspopup": "dialog",
            "aria-expanded": open,
            "aria-label": MemoryLabel({
              memory,
              replaced: replaced.value,
              off: !enabled,
              recalled,
            }),
            "data-old": outdated ? "" : undefined,
            "data-off": !enabled ? "" : undefined,
            "data-hot": hot.has(entry.key) ? "" : undefined,
            "data-open": open ? "" : undefined,
            "data-linked": linked.has(memory.id) ? "" : undefined,
            "data-rising": waitingKeys.has(entry.key) ? "" : undefined,
            onFocus: () => {
              memFocus.value = visual;
            },
            onClick: (event: MouseEvent) => openMemory(memory, event.currentTarget as HTMLElement),
            onKeydown: (event: KeyboardEvent) => onEntryKeyDown(event, "memory", visual),
            onPointerenter: () => {
              hovered.value = entry.key;
            },
            onPointerleave: () => {
              hovered.value = null;
            },
          },
          {
            default: () => [
              h("span", { class: "ui-mgc__text", dir: "auto", title: memory.text }, memory.text),
              h(
                "span",
                { class: "ui-mgc__sub", dir: "auto", title: memory.source },
                memory.source ?? memory.tag ?? "Remembered",
              ),
              memory.artifact
                ? h("span", { class: "ui-mgc__from" }, [
                    h("span", { class: "ui-mgc__file", "aria-hidden": "true" }, [
                      FileGlyph({ artifact: memory.artifact }),
                    ]),
                    h(
                      "span",
                      {
                        class: "ui-mgc__fname",
                        dir: "auto",
                        title: memory.artifact.name,
                      },
                      memory.artifact.name,
                    ),
                  ])
                : null,
              gotOverlay(entry),
            ],
          },
        );
      };

      const renderTool = (entry: Entry, tool: MemoryTool): VNode => {
        const visual = st.toolIndex.get(entry.key) ?? 0;
        const enabled = isEnabled("tool", tool.id, tool.disabled);
        const open = currentCard?.kind === "tool" && currentCard.id === tool.id;
        const inUse = activeTools.value.some((item) => item.id === tool.id);
        const when =
          tool.used !== undefined && Number.isFinite(tool.used)
            ? (timeAgo(clock() - tool.used) ?? "")
            : "";
        const what = [tool.access, tool.scope].filter(Boolean).join(" · ");
        const calls = tool.calls !== undefined && Number.isFinite(tool.calls) ? tool.calls : null;
        return h(
          Button,
          {
            unstyled: true,
            key: entry.key,
            ref: nodeRef(entry.key),
            type: "button",
            className: "ui-mgc__node ui-mgc__tool",
            tabindex: visual === st.toolFocusIndex ? 0 : -1,
            "aria-haspopup": "dialog",
            "aria-expanded": open,
            "aria-label": [
              tool.name,
              tool.access,
              tool.scope,
              !enabled ? "switched off" : null,
              inUse ? "in use" : null,
            ]
              .filter(Boolean)
              .join(", "),
            "data-off": !enabled ? "" : undefined,
            "data-hot": hot.has(entry.key) ? "" : undefined,
            "data-linked": linkedToolId.value === tool.id ? "" : undefined,
            "data-open": open ? "" : undefined,
            "data-rising": waitingKeys.has(entry.key) ? "" : undefined,
            onFocus: () => {
              toolFocus.value = visual;
            },
            onClick: (event: MouseEvent) => openTool(tool, event.currentTarget as HTMLElement),
            onKeydown: (event: KeyboardEvent) => onEntryKeyDown(event, "tool", visual),
          },
          {
            default: () => [
              h("span", { class: "ui-mgc__tool-head" }, [
                h("span", { class: "ui-mgc__tool-logo", "aria-hidden": "true" }, [
                  tool.logo ?? h("span", { class: "ui-mgc__letter" }, letter(tool.name)),
                ]),
                h("span", { class: "ui-mgc__tool-name", dir: "auto", title: tool.name }, tool.name),
                h(
                  "span",
                  { class: "ui-mgc__tool-when", "data-live": inUse ? "" : undefined },
                  !enabled ? "Off" : inUse ? "In use" : when,
                ),
              ]),
              h(
                "span",
                { class: "ui-mgc__tool-what", dir: "auto", title: what },
                what || "Connected",
              ),
              h(
                "span",
                { class: "ui-mgc__sub", dir: "auto", title: tool.note },
                tool.note ?? (calls !== null ? `${Math.max(0, Math.round(calls))} calls` : ""),
              ),
              gotOverlay(entry),
            ],
          },
        );
      };

      const renderMore = (entry: Entry, side: Side): VNode => {
        const visual = (side === "memory" ? st.memIndex : st.toolIndex).get(entry.key) ?? 0;
        const focusIndex = side === "memory" ? st.memFocusIndex : st.toolFocusIndex;
        const hidden =
          side === "memory"
            ? liveMemories.value.slice(VISIBLE_WITH_MORE).map((memory) => ({
                id: memory.id,
                glyph: h("span", { class: "ui-mgc__file", "aria-hidden": "true" }, [
                  memory.artifact ? FileGlyph({ artifact: memory.artifact }) : PageGlyph(),
                ]),
              }))
            : props.tools.slice(VISIBLE_WITH_MORE).map((tool) => ({
                id: tool.id,
                glyph: tool.logo ?? h("span", { class: "ui-mgc__letter" }, letter(tool.name)),
              }));
        const open = currentCard?.kind === "more" && currentCard.side === side;
        const label = `${entry.more} more ${side === "memory" ? "memories" : "tools"}`;
        return h(
          Button,
          {
            unstyled: true,
            key: entry.key,
            ref: nodeRef(entry.key),
            type: "button",
            className: "ui-mgc__node ui-mgc__more",
            tabindex: visual === focusIndex ? 0 : -1,
            "aria-haspopup": "dialog",
            "aria-expanded": open,
            "aria-label": label,
            "data-open": open ? "" : undefined,
            onFocus: () => {
              if (side === "memory") memFocus.value = visual;
              else toolFocus.value = visual;
            },
            onClick: () => {
              if (currentCard?.kind === "memory") props.onSelect?.(null);
              if (!open) {
                openerEl = nodeEls[entry.key] ?? null;
                placement.value = null;
              }
              card.value = open ? null : { kind: "more", side };
            },
            onKeydown: (event: KeyboardEvent) => onEntryKeyDown(event, side, visual),
          },
          {
            default: () => [
              h("span", { class: "ui-mgc__more-logos", "aria-hidden": "true" }, [
                hidden
                  .slice(0, 3)
                  .map((item) =>
                    h("span", { key: item.id, class: "ui-mgc__more-logo" }, [item.glyph]),
                  ),
              ]),
              h("span", { class: "ui-mgc__more-who" }, [
                h("span", { class: "ui-mgc__text" }, `+${entry.more} more`),
                h(
                  "span",
                  { class: "ui-mgc__sub" },
                  side === "memory"
                    ? entry.more === 1
                      ? "memory"
                      : "memories"
                    : entry.more === 1
                      ? "tool"
                      : "tools",
                ),
              ]),
            ],
          },
        );
      };

      const renderSwitch = (
        kind: "memory" | "tool",
        id: string,
        disabled: boolean | undefined,
        label: string,
      ): VNode => {
        const on = isEnabled(kind, id, disabled);
        return h(
          UISwitch,
          {
            checked: on,
            onCheckedChange: () => toggle(kind, id, disabled),
          },
          {
            render: ({
              props: partProps,
              children,
            }: {
              props: Record<string, unknown>;
              children: unknown;
            }) => {
              const content =
                typeof children === "function"
                  ? [h(children as Component)]
                  : Array.isArray(children)
                    ? children
                    : children
                      ? [children as VNodeChild]
                      : [];
              return h(
                Button,
                {
                  ...partProps,
                  unstyled: true,
                  type: "button",
                  className: "ui-mgc__switch-row",
                },
                { default: () => content },
              );
            },
            default: () => [
              h("span", {}, label),
              h(
                "span",
                { class: "ui-mgc__switch", "data-on": on ? "" : undefined, "aria-hidden": "true" },
                [h("i")],
              ),
            ],
          },
        );
      };

      const renderMemoryCard = (memory: Memory): VNode => {
        const artifact = memory.artifact;
        const enabled = isEnabled("memory", memory.id, memory.disabled);
        const outdated = isOutdated(memory, replaced.value);
        const recalled = activeMemories.value.some((item) => item.id === memory.id);
        const learned =
          memory.learned !== undefined && Number.isFinite(memory.learned)
            ? props.renderDate(memory.learned)
            : null;
        const uses = memory.uses !== undefined && Number.isFinite(memory.uses) ? memory.uses : null;
        const related = relatedOfCard.filter(
          (other) => other.id !== replacedByMemory?.id && other.id !== replacedMemory?.id,
        );
        return h("div", { class: "ui-mgc__card-in" }, [
          h("div", { class: "ui-mgc__card-top" }, [
            memory.tag ? h("span", { class: "ui-mgc__chip" }, memory.tag) : null,
            outdated ? h("span", { class: "ui-mgc__chip" }, "Outdated") : null,
            !enabled ? h("span", { class: "ui-mgc__chip" }, "Off") : null,
            recalled
              ? h("span", { class: "ui-mgc__chip", "data-tone": "run" }, "Recalled now")
              : null,
            h(
              Button,
              {
                unstyled: true,
                type: "button",
                className: "ui-mgc__card-close",
                "aria-label": "Close",
                onClick: dismiss,
              },
              { default: () => [CloseGlyph()] },
            ),
          ]),
          h(
            "p",
            { class: "ui-mgc__card-text", dir: "auto", "data-old": outdated ? "" : undefined },
            memory.text,
          ),
          artifact
            ? h("div", { class: "ui-mgc__card-file" }, [
                h("span", { class: "ui-mgc__file", "aria-hidden": "true" }, [
                  FileGlyph({ artifact }),
                ]),
                h("span", { class: "ui-mgc__card-fname" }, [
                  h("b", { dir: "auto", title: artifact.name }, artifact.name),
                  h(
                    "span",
                    {},
                    `${KIND_LABEL[artifactKind(artifact)]}${viaTool ? ` · via ${viaTool.name}` : ""}`,
                  ),
                ]),
                artifact.href
                  ? h(
                      "a",
                      {
                        class: "ui-mgc__card-open",
                        href: artifact.href,
                        target: "_blank",
                        rel: "noreferrer",
                        "aria-label": `Open ${artifact.name}`,
                      },
                      [OpenGlyph()],
                    )
                  : null,
              ])
            : null,
          memory.source ? h("p", { class: "ui-mgc__card-src", dir: "auto" }, memory.source) : null,
          replacedByMemory
            ? h("p", { class: "ui-mgc__card-note" }, [
                "Replaced by ",
                h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-mgc__card-link",
                    onClick: () =>
                      openMemory(
                        replacedByMemory,
                        nodeEls[`mem:${replacedByMemory.id}`] ?? openerEl,
                      ),
                  },
                  { default: () => [replacedByMemory.text] },
                ),
              ])
            : replacedMemory
              ? h("p", { class: "ui-mgc__card-note" }, [
                  "Replaces ",
                  h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-mgc__card-link",
                      "data-old": "",
                      onClick: () =>
                        openMemory(replacedMemory, nodeEls[`mem:${replacedMemory.id}`] ?? openerEl),
                    },
                    { default: () => [replacedMemory.text] },
                  ),
                ])
              : null,
          related.length > 0
            ? h("div", { class: "ui-mgc__card-rel" }, [
                h("span", {}, "Linked to"),
                related.map((other) =>
                  h(
                    Button,
                    {
                      unstyled: true,
                      key: other.id,
                      type: "button",
                      className: "ui-mgc__card-link",
                      title: other.text,
                      onClick: () => openMemory(other, nodeEls[`mem:${other.id}`] ?? openerEl),
                    },
                    { default: () => [other.text] },
                  ),
                ),
              ])
            : null,
          renderSwitch("memory", memory.id, memory.disabled, "Use this memory"),
          h("div", { class: "ui-mgc__card-foot" }, [
            h("span", { class: "ui-mgc__card-meta" }, [
              learned ? h("span", {}, `Learned ${learned}`) : null,
              uses !== null ? h("span", {}, `Used ${Math.max(0, Math.round(uses))}×`) : null,
            ]),
            props.onForget
              ? h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-mgc__btn",
                    onClick: () => forget(memory),
                  },
                  { default: () => [ForgetGlyph(), "Forget"] },
                )
              : null,
          ]),
        ]);
      };

      const renderToolCard = (tool: MemoryTool): VNode => {
        const inUse = activeTools.value.some((item) => item.id === tool.id);
        const used =
          tool.used !== undefined && Number.isFinite(tool.used)
            ? timeAgo(clock() - tool.used)
            : null;
        const calls = tool.calls !== undefined && Number.isFinite(tool.calls) ? tool.calls : null;
        const taught = liveMemories.value.filter((memory) => memory.via === tool.id);
        return h("div", { class: "ui-mgc__card-in" }, [
          h("div", { class: "ui-mgc__card-top" }, [
            h("span", { class: "ui-mgc__logo" }, [
              tool.logo ?? h("span", { class: "ui-mgc__letter" }, letter(tool.name)),
            ]),
            h(
              "p",
              { class: "ui-mgc__card-text ui-mgc__card-name", dir: "auto", title: tool.name },
              tool.name,
            ),
            inUse ? h("span", { class: "ui-mgc__chip", "data-tone": "run" }, "In use") : null,
            h(
              Button,
              {
                unstyled: true,
                type: "button",
                className: "ui-mgc__card-close",
                "aria-label": "Close",
                onClick: dismiss,
              },
              { default: () => [CloseGlyph()] },
            ),
          ]),
          tool.access || tool.scope
            ? h("p", { class: "ui-mgc__card-tags" }, [
                tool.access ? h("span", { class: "ui-mgc__chip" }, tool.access) : null,
                tool.scope
                  ? h("span", { class: "ui-mgc__chip", title: tool.scope }, tool.scope)
                  : null,
              ])
            : null,
          renderSwitch("tool", tool.id, tool.disabled, "Allow access"),
          taught.length > 0
            ? h("div", { class: "ui-mgc__card-rel" }, [
                h("span", {}, "Taught"),
                taught.map((memory) =>
                  h(
                    Button,
                    {
                      unstyled: true,
                      key: memory.id,
                      type: "button",
                      className: "ui-mgc__card-link",
                      "data-old": isOutdated(memory, replaced.value) ? "" : undefined,
                      title: memory.text,
                      onClick: () => openMemory(memory, nodeEls[`mem:${memory.id}`] ?? openerEl),
                    },
                    { default: () => [memory.text] },
                  ),
                ),
              ])
            : null,
          used || calls !== null
            ? h("div", { class: "ui-mgc__card-foot" }, [
                h("span", { class: "ui-mgc__card-meta" }, [
                  used ? h("span", {}, `Used ${used}`) : null,
                  calls !== null ? h("span", {}, `${Math.max(0, Math.round(calls))} calls`) : null,
                ]),
              ])
            : null,
        ]);
      };

      const closeAdd = () => {
        card.value = null;
        placement.value = null;
        addWide.value = false;
        openerEl = null;
        agentEl?.focus();
      };

      const renderMoreCard = (side: Side): VNode => {
        const header = h("div", { class: "ui-mgc__card-top" }, [
          h("p", { class: "ui-mgc__card-text ui-mgc__card-name" }, [
            side === "tool" ? "More tools" : "More memories",
          ]),
          h(
            Button,
            {
              unstyled: true,
              type: "button",
              className: "ui-mgc__card-close",
              "aria-label": "Close",
              onClick: dismiss,
            },
            { default: () => [CloseGlyph()] },
          ),
        ]);
        if (side === "tool") {
          return h("div", { class: "ui-mgc__card-in" }, [
            header,
            h("ul", { class: "ui-mgc__add-list" }, [
              props.tools.slice(VISIBLE_WITH_MORE).map((tool) =>
                h("li", { key: tool.id }, [
                  h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-mgc__add-tool",
                      "data-off": !isEnabled("tool", tool.id, tool.disabled) ? "" : undefined,
                      onClick: () => openTool(tool, openerEl),
                    },
                    {
                      default: () => [
                        h("span", { class: "ui-mgc__logo" }, [
                          tool.logo ?? h("span", { class: "ui-mgc__letter" }, letter(tool.name)),
                        ]),
                        h("span", { class: "ui-mgc__tool-who" }, [
                          h("span", { class: "ui-mgc__tool-name", dir: "auto" }, [tool.name]),
                          h("span", { class: "ui-mgc__tool-what", dir: "auto" }, [
                            [tool.access, tool.scope].filter(Boolean).join(" · "),
                          ]),
                        ]),
                      ],
                    },
                  ),
                ]),
              ),
            ]),
          ]);
        }
        return h("div", { class: "ui-mgc__card-in" }, [
          header,
          h("ul", { class: "ui-mgc__add-list" }, [
            liveMemories.value.slice(VISIBLE_WITH_MORE).map((memory) =>
              h("li", { key: memory.id }, [
                h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-mgc__add-tool",
                    "aria-label":
                      `${memory.text} ${memory.artifact?.name ?? memory.source ?? ""}`.trim(),
                    "data-off": !isEnabled("memory", memory.id, memory.disabled) ? "" : undefined,
                    onClick: () => openMemory(memory, openerEl),
                  },
                  {
                    default: () => [
                      h("span", { class: "ui-mgc__logo" }, [
                        h("span", { class: "ui-mgc__file", "aria-hidden": "true" }, [
                          memory.artifact ? FileGlyph({ artifact: memory.artifact }) : PageGlyph(),
                        ]),
                      ]),
                      h("span", { class: "ui-mgc__tool-who" }, [
                        h(
                          "span",
                          {
                            class: "ui-mgc__tool-name",
                            dir: "auto",
                            "data-old": isOutdated(memory, replaced.value) ? "" : undefined,
                          },
                          memory.text,
                        ),
                        h("span", { class: "ui-mgc__tool-what", dir: "auto" }, [
                          memory.artifact?.name ?? memory.source ?? "",
                        ]),
                      ]),
                    ],
                  },
                ),
              ]),
            ),
          ]),
        ]);
      };

      const renderAddCard = (): VNode => {
        const options = props.catalog.filter(
          (tool) => !props.tools.some((current) => current.id === tool.id),
        );
        return h("div", { class: "ui-mgc__add", "data-wide": addWide.value ? "" : undefined }, [
          addWide.value
            ? [
                h("div", { class: "ui-mgc__card-top" }, [
                  h("p", { class: "ui-mgc__card-text ui-mgc__card-name" }, [
                    `Add to ${props.agent.name}`,
                  ]),
                  h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-mgc__card-close",
                      "aria-label": "Close",
                      onClick: dismiss,
                    },
                    { default: () => [CloseGlyph()] },
                  ),
                ]),
                props.onAddFiles
                  ? h(
                      "div",
                      {
                        class: "ui-mgc__drop",
                        "data-over": over.value ? "" : undefined,
                        onDragover: (event: DragEvent) => {
                          event.preventDefault();
                          over.value = true;
                        },
                        onDragleave: () => {
                          over.value = false;
                        },
                        onDrop: (event: DragEvent) => {
                          event.preventDefault();
                          over.value = false;
                          const files = Array.from(event.dataTransfer?.files ?? []);
                          if (files.length > 0) {
                            props.onAddFiles?.(files);
                            closeAdd();
                          }
                        },
                      },
                      [
                        h("span", { class: "ui-mgc__drop-icon", "aria-hidden": "true" }, [
                          FolderGlyph(),
                        ]),
                        h("span", { class: "ui-mgc__drop-text" }, [
                          h("span", { class: "ui-mgc__drop-title" }, "Drop a file"),
                          h("span", { class: "ui-mgc__drop-hint" }, [
                            "or ",
                            h(
                              Button,
                              {
                                unstyled: true,
                                type: "button",
                                className: "ui-mgc__drop-browse",
                                onClick: () => fileEl?.click(),
                              },
                              { default: () => ["browse"] },
                            ),
                          ]),
                        ]),
                        h("input", {
                          ref: (element: unknown) => {
                            fileEl = element as HTMLInputElement | null;
                          },
                          type: "file",
                          multiple: true,
                          hidden: true,
                          onChange: (event: Event) => {
                            const files = Array.from(
                              (event.currentTarget as HTMLInputElement).files ?? [],
                            );
                            if (files.length > 0) {
                              props.onAddFiles?.(files);
                              closeAdd();
                            }
                          },
                        }),
                      ],
                    )
                  : null,
                props.onAddTool && options.length > 0
                  ? h("div", { class: "ui-mgc__add-tools" }, [
                      h("p", { class: "ui-mgc__add-head" }, "Connect a tool"),
                      h("ul", { class: "ui-mgc__add-list" }, [
                        options.map((tool) =>
                          h("li", { key: tool.id }, [
                            h(
                              Button,
                              {
                                unstyled: true,
                                type: "button",
                                className: "ui-mgc__add-tool",
                                onClick: () => {
                                  props.onAddTool?.(tool);
                                  closeAdd();
                                },
                              },
                              {
                                default: () => [
                                  h("span", { class: "ui-mgc__logo" }, [
                                    tool.logo ??
                                      h("span", { class: "ui-mgc__letter" }, letter(tool.name)),
                                  ]),
                                  h("span", { class: "ui-mgc__tool-who" }, [
                                    h("span", { class: "ui-mgc__tool-name", dir: "auto" }, [
                                      tool.name,
                                    ]),
                                    h("span", { class: "ui-mgc__tool-what", dir: "auto" }, [
                                      [tool.access, tool.scope].filter(Boolean).join(" · ") ||
                                        "Connect",
                                    ]),
                                  ]),
                                  h("span", { class: "ui-mgc__add-plus", "aria-hidden": "true" }, [
                                    PlusGlyph(),
                                  ]),
                                ],
                              },
                            ),
                          ]),
                        ),
                      ]),
                    ])
                  : null,
              ]
            : h(
                Button,
                {
                  unstyled: true,
                  type: "button",
                  className: "ui-mgc__add-btn",
                  onClick: () => {
                    addWide.value = true;
                  },
                },
                { default: () => [PlusGlyph(), "Add"] },
              ),
        ]);
      };

      const renderAgentTools =
        props.tools.length > 0
          ? h(
              "span",
              {
                class: "ui-mgc__agent-tools",
                "aria-label": `Tools: ${props.tools
                  .map(
                    (tool) => `${tool.name}${activeTools.value.includes(tool) ? " (in use)" : ""}`,
                  )
                  .join(", ")}`,
              },
              [
                (props.tools.length > 6
                  ? [...props.tools]
                      .toSorted(
                        (a, b) =>
                          Number(activeTools.value.includes(b)) -
                          Number(activeTools.value.includes(a)),
                      )
                      .slice(0, 5)
                  : props.tools
                ).map((tool) => {
                  const enabled = isEnabled("tool", tool.id, tool.disabled);
                  const inUse = activeTools.value.some((item) => item.id === tool.id);
                  return h(
                    "span",
                    {
                      key: tool.id,
                      class: "ui-mgc__agent-tool",
                      title: tool.name,
                      "data-on": inUse ? "" : undefined,
                      "data-off": !enabled ? "" : undefined,
                    },
                    [tool.logo ?? h("span", { class: "ui-mgc__letter" }, letter(tool.name))],
                  );
                }),
                props.tools.length > 6
                  ? h("span", { class: "ui-mgc__agent-tool ui-mgc__agent-more" }, [
                      `+${props.tools.length - 5}`,
                    ])
                  : null,
              ],
            )
          : null;

      const agentLabel = `${props.agent.name}${props.agent.subtitle ? `, ${props.agent.subtitle}` : ""} – ${statusNow}${
        interactive.value ? ". Add files or tools" : ""
      }`;
      const emptyMessage =
        liveMemories.value.length === 0 && props.tools.length === 0
          ? "Nothing remembered yet"
          : null;

      const sectionChildren = [
        props.title
          ? h("div", { class: "ui-mgc__bar" }, [
              h("p", { class: "ui-mgc__title", dir: "auto", title: props.title }, [props.title]),
              h("p", { class: "ui-mgc__sum" }, [
                h("span", {}, [countLabelNow]),
                props.tools.length > 0
                  ? h("span", {}, [
                      props.tools.length === 1 ? "1 tool" : `${props.tools.length} tools`,
                    ])
                  : null,
              ]),
            ])
          : null,
        h(
          "div",
          {
            class: "ui-mgc__stage",
            "data-wide": st.wide ? "" : undefined,
            style: { height: `${st.stageHeight}px` },
          },
          [
            h(
              "svg",
              {
                class: "ui-mgc__lines",
                width: st.stageWidth,
                height: st.stageHeight,
                "aria-hidden": "true",
              },
              [
                st.entries.map((entry) =>
                  h("path", {
                    key: entry.key,
                    class: "ui-mgc__line",
                    "data-hot": hot.has(entry.key) ? "" : undefined,
                    "data-lit":
                      entry.node === "tool" && entry.tool?.id === linkedToolId.value
                        ? ""
                        : undefined,
                    "data-old":
                      entry.memory && isOutdated(entry.memory, replaced.value) ? "" : undefined,
                    "data-wait": waitingKeys.has(entry.key) ? "" : undefined,
                    "data-off":
                      entry.node === "memory"
                        ? isEnabled("memory", entry.memory?.id ?? "", entry.memory?.disabled)
                          ? undefined
                          : ""
                        : entry.node === "tool"
                          ? isEnabled("tool", entry.tool?.id ?? "", entry.tool?.disabled)
                            ? undefined
                            : ""
                          : undefined,
                    d: entry.d,
                  }),
                ),
                linksNow.map((link) =>
                  h("path", {
                    key: link.key,
                    class: "ui-mgc__link",
                    "data-replace": link.replace ? "" : undefined,
                    d: link.d,
                  }),
                ),
              ],
            ),
            h(
              "svg",
              {
                class: "ui-mgc__lines ui-mgc__dots",
                width: st.stageWidth,
                height: st.stageHeight,
                "aria-hidden": "true",
              },
              st.dots.map((point) =>
                h("circle", {
                  key: point.join("-"),
                  class: "ui-mgc__ring",
                  cx: point[0],
                  cy: point[1],
                  r: 3,
                }),
              ),
            ),
            h(
              "svg",
              {
                class: "ui-mgc__lines ui-mgc__light",
                width: st.stageWidth,
                height: st.stageHeight,
                "aria-hidden": "true",
              },
              flights.value.map((flight) =>
                h(FlightLight, {
                  key: flight.key,
                  d: flight.d,
                  onArrive: () => {
                    waiting.value = waiting.value.filter((key) => key !== flight.id);
                    revealed.value = {
                      ...revealed.value,
                      [flight.to]: (revealed.value[flight.to] ?? 0) + 1,
                    };
                  },
                  onDone: () => {
                    flights.value = flights.value.filter((item) => item.key !== flight.key);
                  },
                }),
              ),
            ),
            h(
              Button,
              {
                unstyled: true,
                ref: (instance: unknown) => {
                  agentEl = elementOf(instance) as HTMLButtonElement | null;
                },
                type: "button",
                className: "ui-mgc__node ui-mgc__agent",
                "aria-haspopup": interactive.value ? "dialog" : undefined,
                "aria-expanded": interactive.value ? currentCard?.kind === "add" : undefined,
                "aria-label": agentLabel,
                "data-static": interactive.value ? undefined : "",
                "data-open": currentCard?.kind === "add" ? "" : undefined,
                style: {
                  left: `${st.agentLeft}px`,
                  top: `${st.agentTop}px`,
                  width: `${st.agentWidth}px`,
                  height: `${st.agentHeight}px`,
                },
                onClick: (event: MouseEvent) => {
                  if (!interactive.value) return;
                  if (currentCard?.kind === "add") {
                    dismiss();
                    return;
                  }
                  if (currentCard?.kind === "memory") props.onSelect?.(null);
                  openerEl = event.currentTarget as HTMLElement;
                  placement.value = null;
                  addWide.value = false;
                  card.value = { kind: "add" };
                },
                onKeydown: onAgentKeyDown,
              },
              {
                default: () => [
                  h("span", { class: "ui-mgc__agent-top" }, [
                    h("span", { class: "ui-mgc__avatar" }, [
                      props.agent.logo ?? h(PixelMark, { id: props.agent.id, busy: busyNow }),
                    ]),
                    h("span", { class: "ui-mgc__who" }, [
                      h(
                        "span",
                        { class: "ui-mgc__name", dir: "auto", title: props.agent.name },
                        props.agent.name,
                      ),
                      busyNow
                        ? h(
                            "span",
                            { class: "ui-mgc__status", "data-live": "", title: statusNow },
                            statusNow,
                          )
                        : h(
                            "span",
                            {
                              class: "ui-mgc__status",
                              dir: "auto",
                              title: props.agent.subtitle ?? statusNow,
                            },
                            props.agent.subtitle ?? statusNow,
                          ),
                    ]),
                  ]),
                  renderAgentTools,
                ],
              },
            ),
            st.heads.map((head) =>
              h(
                "p",
                {
                  key: head.side,
                  class: "ui-mgc__head",
                  style: { top: `${head.top}px`, left: "30px" },
                },
                [head.side === "memory" ? "Memory" : "Tools", " ", h("span", {}, [head.count])],
              ),
            ),
            liveMemories.value.length > 0
              ? h("ul", { class: "ui-mgc__list", "aria-label": "Memory" }, [
                  st.memEntries
                    .filter((entry) => entry.node !== "more")
                    .map((entry) =>
                      h(
                        "li",
                        {
                          key: entry.key,
                          style: {
                            left: `${entry.left}px`,
                            top: `${entry.top}px`,
                            width: `${entry.width}px`,
                          },
                        },
                        [entry.memory ? renderMemory(entry, entry.memory) : null],
                      ),
                    ),
                ])
              : null,
            props.tools.length > 0
              ? h("ul", { class: "ui-mgc__list", "aria-label": "Tools" }, [
                  st.toolEntries
                    .filter((entry) => entry.node !== "more")
                    .map((entry) =>
                      h(
                        "li",
                        {
                          key: entry.key,
                          style: {
                            left: `${entry.left}px`,
                            top: `${entry.top}px`,
                            width: `${entry.width}px`,
                          },
                        },
                        [entry.tool ? renderTool(entry, entry.tool) : null],
                      ),
                    ),
                ])
              : null,
            st.entries.some((entry) => entry.node === "more")
              ? h("ul", { class: "ui-mgc__list", "aria-label": "More" }, [
                  st.entries
                    .filter((entry) => entry.node === "more")
                    .map((entry) =>
                      h(
                        "li",
                        {
                          key: entry.key,
                          style: {
                            left: `${entry.left}px`,
                            top: `${entry.top}px`,
                            width: `${entry.width}px`,
                          },
                        },
                        [renderMore(entry, entry.side)],
                      ),
                    ),
                ])
              : null,
            emptyMessage ? h("p", { class: "ui-mgc__empty" }, emptyMessage) : null,
          ],
        ),
        h("span", { class: "ui-mgc__sr", "aria-live": "polite" }, announcement.value),
        currentCard
          ? currentCard.kind === "add"
            ? h(
                "div",
                {
                  ref: cardRef,
                  class: "ui-mgc__card",
                  "data-kind": "add",
                  "data-wide": addWide.value ? "" : undefined,
                  "data-up": placement.value?.up ? "" : undefined,
                  popover: "manual",
                  role: "dialog",
                  "aria-label": `Add to ${props.agent.name}`,
                  tabindex: -1,
                  style: placement.value
                    ? { left: `${placement.value.left}px`, top: `${placement.value.top}px` }
                    : undefined,
                },
                [renderAddCard()],
              )
            : currentCard.kind === "more"
              ? h(
                  "div",
                  {
                    ref: cardRef,
                    class: "ui-mgc__card",
                    "data-up": placement.value?.up ? "" : undefined,
                    popover: "manual",
                    role: "dialog",
                    "aria-label": `${
                      currentCard.side === "memory"
                        ? liveMemories.value.length - VISIBLE_WITH_MORE
                        : props.tools.length - VISIBLE_WITH_MORE
                    } more`,
                    tabindex: -1,
                    style: placement.value
                      ? { left: `${placement.value.left}px`, top: `${placement.value.top}px` }
                      : undefined,
                  },
                  [renderMoreCard(currentCard.side)],
                )
              : h(
                  "div",
                  {
                    ref: cardRef,
                    class: "ui-mgc__card",
                    "data-up": placement.value?.up ? "" : undefined,
                    popover: "manual",
                    role: "dialog",
                    "aria-label": cardMem?.text ?? cardToolValue?.name ?? "",
                    tabindex: -1,
                    style: placement.value
                      ? { left: `${placement.value.left}px`, top: `${placement.value.top}px` }
                      : undefined,
                  },
                  [
                    cardMem
                      ? renderMemoryCard(cardMem)
                      : cardToolValue
                        ? renderToolCard(cardToolValue)
                        : null,
                  ],
                )
          : null,
      ];

      return h(
        "section",
        {
          ...rest,
          ref: rootRef,
          class: cn("ui-mgc", props.className, attrClass as string | undefined),
          "aria-label": props.title ?? `${props.agent.name}'s memory`,
        },
        sectionChildren,
      );
    };
  },
});
