import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
  untrack,
  For,
  Show,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useNow } from "../lib/now";
import { useChange } from "../lib/use-change";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/flow-builder/flow-builder.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

export type FlowKind = "trigger" | "action" | "agent" | "branch" | "wait";
export type FlowStatus = "idle" | "running" | "done" | "failed" | "skipped";

export interface FlowPath {
  id: string;
  title: string;
  steps: FlowStep[];
}

export interface FlowStep {
  id: string;
  kind: FlowKind;
  title: string;
  detail?: string;
  note?: string;
  icon?: string;
  paths?: FlowPath[];
}

export interface FlowTemplate {
  kind: FlowKind;
  title: string;
  detail?: string;
  icon?: string;
  paths?: string[];
}

export interface FlowBuilderProps {
  name?: string;
  steps?: FlowStep[];
  defaultSteps?: FlowStep[];
  onStepsChange?: (steps: FlowStep[]) => void;
  templates?: FlowTemplate[];
  triggers?: FlowTemplate[];
  status?: Record<string, FlowStatus>;
  selected?: string | null;
  defaultSelected?: string | null;
  onSelect?: (id: string | null) => void;
  onRun?: () => void;
  onStop?: () => void;
  height?: number;
  className?: string;
}

const KIND_WORD: Record<FlowKind, string> = {
  trigger: "Trigger",
  action: "Action",
  agent: "Agent",
  branch: "If / else",
  wait: "Wait",
};

const STATUS_WORD: Record<FlowStatus, string> = {
  idle: "",
  running: "Running",
  done: "Passed",
  failed: "Failed",
  skipped: "Skipped",
};

/** Tenths under ten seconds, whole seconds under a minute, then m:ss. */
function msLabel(ms: number): string {
  const seconds = Math.max(0, ms) / 1000;
  if (seconds < 10) return `${seconds.toFixed(1)}s`;
  if (seconds < 60) return `${Math.round(seconds)}s`;
  return `${Math.floor(seconds / 60)}m ${String(Math.round(seconds % 60)).padStart(2, "0")}s`;
}

function stepCount(count: number): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? "step" : "steps"}`;
}

/** What a step does when it carries no note of its own. */
function actText(step: FlowStep, isTrigger: boolean): string {
  if (isTrigger) return "Starts the flow";
  if (step.kind === "branch") {
    const paths = step.paths ?? [];
    if (paths.length === 0) return "Splits the flow";
    return `Goes on as ${paths.map((path, at) => path.title || `Path ${at + 1}`).join(" or ")}`;
  }
  if (step.kind === "wait") return "Holds, then carries on";
  if (step.kind === "agent") return "Reads, decides, writes";
  return "Runs one action";
}

const DEFAULT_ICON: Record<FlowKind, string> = {
  trigger: "webhook",
  action: "task",
  agent: "task",
  branch: "branch",
  wait: "wait",
};

/** The agent mark: 3 × 3 pixels, the lit cells in fixed positions. */
const ON_CELLS = new Set([0, 1, 2, 4, 6, 8]);

const NO_STEPS: FlowStep[] = [];
const NO_TEMPLATES: FlowTemplate[] = [];
const NO_STATUS: Record<string, FlowStatus> = {};

let serial = 0;

function nextId(prefix: string): string {
  serial += 1;
  return `${prefix}-${String(serial)}`;
}

function pathTemplate(template: FlowTemplate): FlowPath[] {
  return (template.paths ?? []).map((title) => ({ id: nextId("path"), title, steps: [] }));
}

/** Step ids in reading order, paths included. */
function orderOf(steps: FlowStep[], out: string[] = []): string[] {
  for (const step of steps) {
    out.push(step.id);
    for (const path of step.paths ?? []) orderOf(path.steps, out);
  }
  return out;
}

function indexOf(steps: FlowStep[]): Map<string, number> {
  const map = new Map<string, number>();
  const walk = (list: FlowStep[]): void => {
    for (const step of list) {
      map.set(step.id, map.size);
      for (const path of step.paths ?? []) walk(path.steps);
    }
  };
  walk(steps);
  return map;
}

function findStep(steps: FlowStep[], id: string): FlowStep | null {
  for (const step of steps) {
    if (step.id === id) return step;
    for (const path of step.paths ?? []) {
      const found = findStep(path.steps, id);
      if (found) return found;
    }
  }
  return null;
}

function slotOf(
  steps: FlowStep[],
  id: string,
  pathId: string | null = null,
): { pathId: string | null; index: number } | null {
  const index = steps.findIndex((step) => step.id === id);
  if (index >= 0) return { pathId, index };
  for (const step of steps) {
    for (const path of step.paths ?? []) {
      const found = slotOf(path.steps, id, path.id);
      if (found) return found;
    }
  }
  return null;
}

function withList(
  steps: FlowStep[],
  pathId: string | null,
  change: (list: FlowStep[]) => FlowStep[],
): FlowStep[] {
  if (pathId === null) return change(steps);
  return steps.map((step) =>
    step.paths?.some((path) => path.id === pathId)
      ? {
          ...step,
          paths: step.paths.map((path) =>
            path.id === pathId ? { ...path, steps: change(path.steps) } : path,
          ),
        }
      : step,
  );
}

function insertStep(
  steps: FlowStep[],
  pathId: string | null,
  afterId: string | null,
  step: FlowStep,
): FlowStep[] {
  return withList(steps, pathId, (list) => {
    const at = afterId === null ? 0 : list.findIndex((entry) => entry.id === afterId) + 1;
    return [...list.slice(0, at), step, ...list.slice(at)];
  });
}

function removeStep(steps: FlowStep[], id: string): FlowStep[] {
  const slot = slotOf(steps, id);
  if (!slot) return steps;
  return withList(steps, slot.pathId, (list) => {
    const index = list.findIndex((entry) => entry.id === id);
    if (index < 0) return list;
    const target = list[index];
    if (!target) return list;
    // An If / else hands its first path's steps back up.
    const handed = target.kind === "branch" ? (target.paths?.[0]?.steps ?? []) : [];
    return [...list.slice(0, index), ...handed, ...list.slice(index + 1)];
  });
}

function moveStep(steps: FlowStep[], id: string, delta: number): FlowStep[] {
  const slot = slotOf(steps, id);
  if (!slot) return steps;
  return withList(steps, slot.pathId, (list) => {
    const index = list.findIndex((entry) => entry.id === id);
    const next = index + delta;
    if (index < 0 || next < 0 || next >= list.length) return list;
    const copy = [...list];
    const [entry] = copy.splice(index, 1);
    if (!entry) return copy;
    copy.splice(next, 0, entry);
    return copy;
  });
}

const SVG = {
  width: 14,
  height: 14,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  "stroke-width": 1.5,
  "stroke-linecap": "round",
  "stroke-linejoin": "round",
  "aria-hidden": "true",
} as const;

function Glyph(props: { name: string }): JSX.Element {
  return (
    <Show when={props.name} fallback={<DefaultGlyph />}>
      {(name) => {
        switch (name()) {
          case "schedule":
            return (
              <svg {...SVG}>
                <path d="M16.5 2V5M7.5 2V5M12 2V5"></path>
                <path d="M13 3.5H11C7.70017 3.5 6.05025 3.5 5.02513 4.52513C4 5.55025 4 7.20017 4 10.5V15C4 18.2998 4 19.9497 5.02513 20.9749C6.05025 22 7.70017 22 11 22H13C16.2998 22 17.9497 22 18.9749 20.9749C20 19.9497 20 18.2998 20 15V10.5C20 7.20017 20 5.55025 18.9749 4.52512C17.9497 3.5 16.2998 3.5 13 3.5Z"></path>
                <path d="M8 15H12M8 11H16"></path>
              </svg>
            );
          case "slack":
            return (
              <svg {...SVG}>
                <path d="M13 9.25V3.75C13 2.7835 13.7835 2 14.75 2C15.7165 2 16.5 2.7835 16.5 3.75V9.25C16.5 10.2165 15.7165 11 14.75 11C13.7835 11 13 10.2165 13 9.25Z"></path>
                <path d="M7.5 20.25V14.75C7.5 13.7835 8.2835 13 9.25 13C10.2165 13 11 13.7835 11 14.75V20.25C11 21.2165 10.2165 22 9.25 22C8.2835 22 7.5 21.2165 7.5 20.25Z"></path>
                <path d="M14.75 13L20.25 13C21.2165 13 22 13.7835 22 14.75C22 15.7165 21.2165 16.5 20.25 16.5L14.75 16.5C13.7835 16.5 13 15.7165 13 14.75C13 13.7835 13.7835 13 14.75 13Z"></path>
                <path d="M3.75 7.5L9.25 7.5C10.2165 7.5 11 8.2835 11 9.25C11 10.2165 10.2165 11 9.25 11L3.75 11C2.7835 11 2 10.2165 2 9.25C2 8.2835 2.7835 7.5 3.75 7.5Z"></path>
                <path d="M7 3.75C7 4.7165 7.7835 5.5 8.75 5.5H10.5V3.75C10.5 2.7835 9.7165 2 8.75 2C7.7835 2 7 2.7835 7 3.75Z"></path>
                <path d="M17 20.25C17 19.2835 16.2165 18.5 15.25 18.5H13.5V20.25C13.5 21.2165 14.2835 22 15.25 22C16.2165 22 17 21.2165 17 20.25Z"></path>
                <path d="M20.25 7C19.2835 7 18.5 7.7835 18.5 8.75L18.5 10.5H20.25C21.2165 10.5 22 9.7165 22 8.75C22 7.7835 21.2165 7 20.25 7Z"></path>
                <path d="M3.75 17C4.7165 17 5.5 16.2165 5.5 15.25V13.5L3.75 13.5C2.7835 13.5 2 14.2835 2 15.25C2 16.2165 2.7835 17 3.75 17Z"></path>
              </svg>
            );
          case "database":
            return (
              <svg {...SVG}>
                <ellipse cx="12" cy="5" rx="8" ry="3"></ellipse>
                <path d="M7 10.842C7.60158 11.0229 8.27434 11.1718 9 11.282"></path>
                <path d="M20 12C20 13.6569 16.4183 15 12 15C7.58172 15 4 13.6569 4 12"></path>
                <path d="M7 17.842C7.60158 18.0229 8.27434 18.1718 9 18.282"></path>
                <path d="M20 5V19C20 20.6569 16.4183 22 12 22C7.58172 22 4 20.6569 4 19V5"></path>
              </svg>
            );
          case "mail":
            return (
              <svg {...SVG}>
                <path d="M2 6L8.91302 9.91697C11.4616 11.361 12.5384 11.361 15.087 9.91697L22 6"></path>
                <path d="M2.01577 13.4756C2.08114 16.5412 2.11383 18.0739 3.24496 19.2094C4.37608 20.3448 5.95033 20.3843 9.09883 20.4634C11.0393 20.5122 12.9607 20.5122 14.9012 20.4634C18.0497 20.3843 19.6239 20.3448 20.7551 19.2094C21.8862 18.0739 21.9189 16.5412 21.9842 13.4756C22.0053 12.4899 22.0053 11.5101 21.9842 10.5244C21.9189 7.45886 21.8862 5.92609 20.7551 4.79066C19.6239 3.65523 18.0497 3.61568 14.9012 3.53657C12.9607 3.48781 11.0393 3.48781 9.09882 3.53656C5.95033 3.61566 4.37608 3.65521 3.24495 4.79065C2.11382 5.92608 2.08114 7.45885 2.01576 10.5244C1.99474 11.5101 1.99475 12.4899 2.01577 13.4756Z"></path>
              </svg>
            );
          case "wait":
            return (
              <svg {...SVG}>
                <circle cx="12" cy="12" r="10"></circle>
                <path d="M12 8V12L14 14"></path>
              </svg>
            );
          case "branch":
            return (
              <svg {...SVG}>
                <path d="M7 19H13C15.8284 19 17.2426 19 18.1213 18.1213C19 17.2426 19 15.8284 19 13V10M19 10C19.7002 10 21.0085 11.9943 21.5 12.5M19 10C18.2998 10 16.9915 11.9943 16.5 12.5"></path>
                <path d="M5 7L5 17"></path>
                <circle cx="5" cy="5" r="2"></circle>
                <circle cx="19" cy="5" r="2"></circle>
                <circle cx="5" cy="19" r="2"></circle>
              </svg>
            );
          case "webhook":
            return (
              <svg {...SVG}>
                <path d="M6 9a6 6 0 0 1 12 0"></path>
                <path d="M9 12.5a3 3 0 0 1 6 0"></path>
                <path d="M12 15.5V17"></path>
                <circle cx="12" cy="19" r="2"></circle>
              </svg>
            );
          case "form":
            return (
              <svg {...SVG}>
                <rect x="4" y="3" width="16" height="18" rx="2.5"></rect>
                <path d="M8 8H16M8 12H16M8 16H12"></path>
              </svg>
            );
          case "message":
            return (
              <svg {...SVG}>
                <path d="M21 11.5C21 16.1944 16.9706 20 12 20C10.6641 20 9.40026 19.7264 8.26885 19.2413L3 21L4.65471 16.2783C3.61112 14.9476 3 13.2972 3 11.5C3 6.80558 7.02944 3 12 3C16.9706 3 21 6.80558 21 11.5Z"></path>
              </svg>
            );
          case "http":
            return (
              <svg {...SVG}>
                <path d="M4 8H17M13 4L17 8L13 12"></path>
                <path d="M20 16H7M11 12L7 16L11 20"></path>
              </svg>
            );
          case "user":
            return (
              <svg {...SVG}>
                <circle cx="12" cy="8" r="4"></circle>
                <path d="M4 21C4 16.5817 7.58172 13 12 13C16.4183 13 20 16.5817 20 21"></path>
              </svg>
            );
          case "task":
            return (
              <svg {...SVG}>
                <path d="M4 12.5L9 17.5L20 6.5"></path>
              </svg>
            );
          case "flash":
            return (
              <svg {...SVG}>
                <path d="M13 2L4 14H10L9 22L20 10H14L13 2Z"></path>
              </svg>
            );
          default:
            return <DefaultGlyph />;
        }
      }}
    </Show>
  );
}

function DefaultGlyph(): JSX.Element {
  return (
    <svg {...SVG}>
      <circle cx="12" cy="12" r="8"></circle>
    </svg>
  );
}

function Mark(props: { busy: boolean }): JSX.Element {
  return (
    <span class="ui-flbc__mark" data-busy={props.busy ? "" : undefined} aria-hidden="true">
      {Array.from({ length: 9 }, (_, cell) => (
        <i
          data-on={ON_CELLS.has(cell) ? "" : undefined}
          style={{ "animation-delay": `${(Math.floor(cell / 3) + (cell % 3)) * 120}ms` }}
        />
      ))}
    </span>
  );
}

/** The soft floor of light a step gets while it runs. */
function Got(): JSX.Element {
  return (
    <span class="ui-flbc__got" aria-hidden="true">
      <span class="ui-flbc__floor">
        <span class="ui-flbc__floor-turn">
          <span class="ui-flbc__floor-rise" />
        </span>
      </span>
      <span class="ui-flbc__gf ui-flbc__gf--color">
        <span class="ui-flbc__gf-bleed">
          <svg viewBox="0 0 2200 2200" aria-hidden="true">
            <ellipse cx="1100" cy="1520" rx="900" ry="620" fill="var(--ui-flbc-floor-2)" />
            <ellipse cx="1100" cy="1840" rx="600" ry="380" fill="var(--ui-flbc-floor-1)" />
          </svg>
        </span>
      </span>
      <span class="ui-flbc__gf ui-flbc__gf--light">
        <span class="ui-flbc__gf-bleed">
          <svg viewBox="0 0 2200 2200" aria-hidden="true">
            <ellipse cx="1100" cy="1400" rx="700" ry="500" fill="var(--ui-flbc-floor-3)" />
          </svg>
        </span>
      </span>
    </span>
  );
}

function PlusIcon(): JSX.Element {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M12 4V20M20 12H4"></path>
    </svg>
  );
}

interface Stamp {
  start: number;
  end?: number;
}

interface MenuState {
  pathId: string | null;
  afterId: string | null;
  triggers: boolean;
  label: string;
  left: number;
  top: number;
  up: boolean;
}

interface RunInfo {
  total: number;
  runningStep: FlowStep | null;
  failedStep: FlowStep | null;
  doneSteps: number;
  allDone: boolean;
  pill: { tone: string; badge: string; text: string } | null;
}

export function FlowBuilder(props: FlowBuilderProps): JSX.Element {
  const uid = createUniqueId();
  const [own, setOwn] = useChange<FlowStep[]>(
    () => props.steps,
    untrack(() => (props.defaultSteps === undefined ? NO_STEPS : props.defaultSteps)),
    (next) => props.onStepsChange?.(next),
  );
  const [ownPick, setOwnPick] = createSignal<string | null>(
    untrack(() => (props.defaultSelected === undefined ? null : props.defaultSelected)),
  );
  const pick = () => (props.selected === undefined ? ownPick() : props.selected);
  const [menu, setMenu] = createSignal<MenuState | null>(null);
  let pendingId: string | null = null;
  const [removed, setRemoved] = createSignal<string | null>(null);
  const [panning, setPanning] = createSignal(false);
  let rootEl: HTMLDivElement | undefined;
  let canvasEl: HTMLDivElement | undefined;
  let menuEl: HTMLDivElement | undefined;
  let anchorEl: HTMLElement | null = null;
  const cards = new Map<string, HTMLButtonElement>();
  const [undoStack, setUndoStack] = createSignal<FlowStep[][]>([]);
  let dragState: { x: number; y: number; left: number; top: number } | null = null;
  const [stampMap, setStampMap] = createSignal<Map<string, Stamp>>(new Map());
  const order = createMemo(() => orderOf(own()));
  const index = createMemo(() => indexOf(own()));
  const status = () => (props.status === undefined ? NO_STATUS : props.status);
  const templates = () => (props.templates === undefined ? NO_TEMPLATES : props.templates);
  const triggers = () => (props.triggers === undefined ? NO_TEMPLATES : props.triggers);
  const height = () => (props.height === undefined ? 420 : props.height);
  const name = () => (props.name === undefined ? "Untitled workflow" : props.name);
  const running = createMemo(() => Object.values(status()).some((tone) => tone === "running"));
  const now = useNow(running, () => undefined, 100);

  createEffect(
    () => removed(),
    (title) => {
      if (title === null) return undefined;
      const id = window.setTimeout(() => setRemoved(() => null), 6000);
      return () => window.clearTimeout(id);
    },
  );

  createEffect(
    () => status(),
    (next) => {
      const at = Date.now();
      // Wall-clock stamps are only knowable at the moment the status prop changes.
      setStampMap((prev) => {
        let map = prev;
        for (const [id, tone] of Object.entries(next)) {
          const stamp = map.get(id);
          if (tone === "running" && !stamp) {
            if (map === prev) map = new Map(prev);
            map.set(id, { start: at });
          }
          if (tone === "done" || tone === "failed") {
            if (!stamp) {
              if (map === prev) map = new Map(prev);
              map.set(id, { start: at, end: at });
            } else if (stamp.end === undefined) {
              if (map === prev) map = new Map(prev);
              map.set(id, { start: stamp.start, end: at });
            }
          }
        }
        return map;
      });
    },
  );

  createEffect(
    () => own(),
    (list) => {
      const id = pendingId;
      pendingId = null;
      if (!id || list.length === 0) return;
      cards.get(id)?.focus();
    },
  );

  createEffect(
    () => menu(),
    (open) => {
      if (!open) return;
      menuEl?.querySelector<HTMLButtonElement>(".ui-flbc__item-btn")?.focus();
    },
  );

  // Opens centred on the flow.
  createEffect(
    () => height(),
    () => {
      const canvas = canvasEl;
      if (!canvas) return;
      canvas.scrollLeft = Math.max(0, (canvas.scrollWidth - canvas.clientWidth) / 2);
      canvas.scrollTop = Math.max(0, (canvas.scrollHeight - canvas.clientHeight) / 2);
    },
  );

  const timeOf = (id: string, tone: FlowStatus): string => {
    const stamp = stampMap().get(id);
    if (!stamp) return tone === "idle" || tone === "skipped" ? "–" : "";
    if (tone === "running") return msLabel(now() - stamp.start);
    if (tone === "done" || tone === "failed") return msLabel((stamp.end ?? now()) - stamp.start);
    return "–";
  };

  const select = (id: string | null): void => {
    if (props.selected === undefined) setOwnPick(() => id);
    props.onSelect?.(id);
  };

  const commit = (next: FlowStep[], focus: string | null): void => {
    setUndoStack((prev) => [...prev.slice(-19), own()]);
    setOwn(next);
    pendingId = focus;
  };

  const undo = (): void => {
    const previous = undoStack().at(-1);
    if (!previous) return;
    setUndoStack((prev) => prev.slice(0, -1));
    setOwn(previous);
    setRemoved(() => null);
    const picked = pick();
    if (picked && !findStep(previous, picked)) select(null);
  };

  const add = (template: FlowTemplate, pathId: string | null, afterId: string | null): void => {
    const step: FlowStep = {
      id: nextId(template.kind),
      kind: template.kind,
      title: template.title,
      detail: template.detail,
      icon: template.icon,
      paths: pathTemplate(template),
    };
    commit(insertStep(own(), pathId, afterId, step), step.id);
    select(step.id);
  };

  const remove = (id: string): void => {
    const step = findStep(own(), id);
    if (!step) return;
    const ids = order();
    const at = ids.indexOf(id);
    const focus = at > 0 ? (ids[at - 1] ?? null) : (ids[at + 1] ?? null);
    commit(removeStep(own(), id), focus);
    setRemoved(() => step.title);
    if (pick() === id) select(null);
  };

  const move = (id: string, delta: number): void => {
    const step = findStep(own(), id);
    if (!step) return;
    const moved = moveStep(own(), id, delta);
    if (moved === own()) return;
    commit(moved, id);
  };

  const openMenu = (
    pathId: string | null,
    afterId: string | null,
    fromTriggers: boolean,
    label: string,
    element: HTMLElement,
  ): void => {
    const root = rootEl;
    if (!root) return;
    anchorEl = element;
    const rootRect = root.getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    const width = Math.min(248, Math.max(0, rootRect.width - 16));
    const left = Math.max(8, Math.min(rect.left - rootRect.left - 12, rootRect.width - width - 8));
    let top = rect.bottom - rootRect.top + 6;
    const up = top + 300 > rootRect.height;
    if (up) top = Math.max(8, rect.top - rootRect.top - 6 - 300);
    setMenu({ pathId, afterId, triggers: fromTriggers, label, left, top, up });
  };

  const closeMenu = (refocus: boolean): void => {
    const anchor = anchorEl;
    anchorEl = null;
    setMenu(() => null);
    if (refocus) anchor?.focus();
  };

  const focusCard = (id: string | null): void => {
    if (!id) return;
    cards.get(id)?.focus();
  };

  const onCardKeyDown = (
    event: KeyboardEvent & { currentTarget: HTMLButtonElement },
    step: FlowStep,
  ): void => {
    if (event.altKey && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      event.preventDefault();
      move(step.id, event.key === "ArrowUp" ? -1 : 1);
      return;
    }
    if (event.key === "Backspace" || event.key === "Delete") {
      event.preventDefault();
      remove(step.id);
      return;
    }
    if (
      event.key !== "ArrowUp" &&
      event.key !== "ArrowDown" &&
      event.key !== "Home" &&
      event.key !== "End"
    ) {
      return;
    }
    event.preventDefault();
    const ids = order();
    const at = ids.indexOf(step.id);
    if (event.key === "Home") focusCard(ids[0] ?? null);
    else if (event.key === "End") focusCard(ids.at(-1) ?? null);
    else if (event.key === "ArrowDown") focusCard(ids[at + 1] ?? step.id);
    else focusCard(ids[at - 1] ?? step.id);
  };

  const onRootKeyDown = (event: KeyboardEvent & { currentTarget: HTMLDivElement }): void => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      undo();
      return;
    }
    if (event.key === "Escape") {
      if (menu()) closeMenu(true);
      else if (pick()) select(null);
    }
  };

  const onMenuKeyDown = (event: KeyboardEvent & { currentTarget: HTMLDivElement }): void => {
    const items = Array.from(
      menuEl?.querySelectorAll<HTMLButtonElement>(".ui-flbc__item-btn") ?? [],
    );
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeMenu(true);
      return;
    }
    if (!items.length) return;
    const at = items.findIndex((item) => item === document.activeElement);
    let next = at;
    if (event.key === "ArrowDown") next = at + 1 >= items.length ? 0 : at + 1;
    else if (event.key === "ArrowUp") next = at <= 0 ? items.length - 1 : at - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = items.length - 1;
    else return;
    event.preventDefault();
    items[next]?.focus();
  };

  const onRootPointerDown = (event: PointerEvent & { currentTarget: HTMLDivElement }): void => {
    if (!menu()) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (menuEl?.contains(target)) return;
    if (target.closest(".ui-flbc__plus, .ui-flbc__start")) return;
    closeMenu(false);
  };

  const onPanStart = (event: PointerEvent & { currentTarget: HTMLDivElement }): void => {
    const canvas = canvasEl;
    if (!canvas || event.button !== 0) return;
    if (event.target instanceof Element && event.target.closest("button")) return;
    dragState = {
      x: event.clientX,
      y: event.clientY,
      left: canvas.scrollLeft,
      top: canvas.scrollTop,
    };
    if (typeof canvas.setPointerCapture === "function") canvas.setPointerCapture(event.pointerId);
    setPanning(true);
  };

  const onPanMove = (event: PointerEvent & { currentTarget: HTMLDivElement }): void => {
    const canvas = canvasEl;
    if (!canvas || !dragState) return;
    canvas.scrollLeft = dragState.left - (event.clientX - dragState.x);
    canvas.scrollTop = dragState.top - (event.clientY - dragState.y);
  };

  const onPanEnd = (event: PointerEvent & { currentTarget: HTMLDivElement }): void => {
    const canvas = canvasEl;
    dragState = null;
    setPanning(false);
    if (
      canvas &&
      typeof canvas.hasPointerCapture === "function" &&
      typeof canvas.releasePointerCapture === "function" &&
      canvas.hasPointerCapture(event.pointerId)
    ) {
      canvas.releasePointerCapture(event.pointerId);
    }
  };

  const runInfo = createMemo<RunInfo>(() => {
    const list = own();
    const tones = status();
    const ids = order();
    const total = ids.length;
    let runningStep: FlowStep | null = null;
    let failedStep: FlowStep | null = null;
    let doneSteps = 0;
    for (const id of ids) {
      const tone = tones[id];
      if (tone === "running" && !runningStep) runningStep = findStep(list, id);
      if (tone === "failed" && !failedStep) failedStep = findStep(list, id);
      if (tone === "done") doneSteps += 1;
    }
    const allDone =
      !running() && total > 0 && ids.every((id) => tones[id] !== undefined && tones[id] !== "idle");
    const pill = running()
      ? { tone: "info", badge: "Running", text: runningStep?.title ?? "" }
      : failedStep
        ? { tone: "alert", badge: "Failed", text: `at ${failedStep.title}` }
        : allDone
          ? { tone: "ok", badge: "Passed", text: `${stepCount(doneSteps)} ran` }
          : null;
    return { total, runningStep, failedStep, doneSteps, allDone, pill };
  });
  const total = () => runInfo().total;
  const startChoices = () => (triggers().length ? triggers() : templates());
  const menuChoices = createMemo(() => (menu()?.triggers ? startChoices() : templates()));

  const link = (
    key: string,
    placement: { pathId: string | null; afterId: string | null },
    at: number,
    opts: {
      end?: boolean;
      dot?: boolean;
      flow?: () => FlowStatus | undefined;
      label: string;
    },
  ): JSX.Element => {
    const expanded = () => {
      const open = menu();
      return (
        open !== null && open.pathId === placement.pathId && open.afterId === placement.afterId
      );
    };
    const flowWord = () => {
      const value = opts.flow?.();
      return value && value !== "idle" ? value : undefined;
    };
    return (
      <div
        class="ui-flbc__link"
        data-end={opts.end ? "" : undefined}
        data-flow={flowWord()}
        style={withVars({ "--ui-flbc-i": at })}
      >
        {opts.dot === false ? null : <i class="ui-flbc__dot" />}
        <Button
          unstyled
          type="button"
          class="ui-flbc__plus"
          aria-label={opts.label}
          aria-haspopup="menu"
          aria-expanded={expanded() ? "true" : "false"}
          disabled={running()}
          onClick={(event) =>
            openMenu(placement.pathId, placement.afterId, false, opts.label, event.currentTarget)
          }
        >
          <PlusIcon />
        </Button>
      </div>
    );
  };

  const item = (
    step: FlowStep,
    pathId: string | null,
    position: number,
    previous: FlowStep | null,
  ): JSX.Element => {
    const at = () => index().get(step.id) ?? 0;
    const tone = (): FlowStatus => status()[step.id] ?? "idle";
    const isPicked = () => pick() === step.id;
    const tagId = `${uid}-${step.id}-st`;
    const tagTone = () => {
      const value = tone();
      return value === "running" || value === "done" || value === "failed" ? value : undefined;
    };
    const tagWord = () => (tone() === "idle" ? KIND_WORD[step.kind] : STATUS_WORD[tone()]);
    const flow = (): FlowStatus | undefined => (tone() === "idle" ? undefined : tone());
    const before =
      previous === null && pathId === null
        ? null
        : link(`${pathId ?? "root"}:${step.id}`, { pathId, afterId: previous?.id ?? null }, at(), {
            dot: previous !== null,
            flow: previous === null ? flow : () => status()[step.id] ?? "idle",
            label:
              previous === null
                ? `Add a step at the start of ${pathTitle(pathId)}`
                : `Add a step after ${previous.title}`,
          });
    onSettled(() => () => cards.delete(step.id));

    return (
      <div class="ui-flbc__item">
        {before}
        <div
          class="ui-flbc__step"
          data-step={step.id}
          data-kind={pathId === null && position === 0 ? "trigger" : step.kind}
          data-status={tone() === "idle" ? undefined : tone()}
          data-selected={isPicked() ? "" : undefined}
          style={withVars({ "--ui-flbc-i": at() })}
        >
          {isPicked() && !running() && !(pathId === null && position === 0 && own().length > 1) ? (
            <Button
              unstyled
              type="button"
              class="ui-flbc__remove"
              aria-label={`Remove ${step.title}`}
              onClick={() => remove(step.id)}
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M6 6L18 18M18 6L6 18"></path>
              </svg>
            </Button>
          ) : null}
          <Button
            unstyled
            type="button"
            class="ui-flbc__card"
            aria-pressed={isPicked() ? "true" : "false"}
            aria-describedby={tagId}
            title={step.detail ? `${step.title} – ${step.detail}` : step.title}
            ref={(node) => {
              cards.set(step.id, node);
            }}
            onClick={() => select(step.id)}
            onKeyDown={(event) => onCardKeyDown(event, step)}
          >
            <span class="ui-flbc__face">
              {tone() === "running" ? <Got /> : null}
              <span class="ui-flbc__top">
                <span class="ui-flbc__tile">
                  {step.kind === "agent" ? (
                    <Mark busy={tone() === "running"} />
                  ) : (
                    <Glyph name={step.icon ?? DEFAULT_ICON[step.kind]} />
                  )}
                </span>
                <span class="ui-flbc__text">
                  <span class="ui-flbc__title" dir="auto">
                    {step.title}
                  </span>
                  <span class="ui-flbc__detail" dir="auto">
                    {step.detail ||
                      KIND_WORD[pathId === null && position === 0 ? "trigger" : step.kind]}
                  </span>
                </span>
                <span class="ui-flbc__tag" id={tagId} data-tone={tagTone()}>
                  {tone() === "running" ? <span class="ui-flbc__spin" aria-hidden="true" /> : null}
                  {tone() === "done" ? (
                    <svg
                      width="11"
                      height="11"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M5 14L8.5 17.5L19 6.5" />
                    </svg>
                  ) : null}
                  {tone() === "failed" ? (
                    <svg
                      width="11"
                      height="11"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M18 6L6.00081 17.9992M17.9992 18L6 6.00085" />
                    </svg>
                  ) : null}
                  {tagWord()}
                </span>
              </span>
              <span
                class="ui-flbc__act"
                dir="auto"
                data-live={tone() === "running" ? "" : undefined}
              >
                {step.note || actText(step, pathId === null && position === 0)}
              </span>
              <span class="ui-flbc__meter-row" aria-hidden="true">
                <span class="ui-flbc__meter" data-tone={tagTone()}>
                  <i />
                </span>
                <span class="ui-flbc__num">{timeOf(step.id, tone())}</span>
              </span>
            </span>
          </Button>
        </div>
        {step.paths?.length ? (
          <div class="ui-flbc__fork" style={withVars({ "--ui-flbc-i": at() })}>
            <i class="ui-flbc__dot" />
            <div class="ui-flbc__lanes">
              <For each={step.paths}>
                {(path) => {
                  const lane = path.steps;
                  return (
                    <div
                      class="ui-flbc__lane"
                      data-skipped={status()[path.id] === "skipped" ? "" : undefined}
                    >
                      <span class="ui-flbc__path" title={path.title} dir="auto">
                        {path.title}
                      </span>
                      <For each={lane}>
                        {(child, positionInLane) => (
                          <span style={{ display: "contents" }}>
                            {item(
                              child,
                              path.id,
                              positionInLane(),
                              positionInLane() === 0 ? null : (lane[positionInLane() - 1] ?? null),
                            )}
                          </span>
                        )}
                      </For>
                      {link(
                        `${path.id}:end`,
                        { pathId: path.id, afterId: lane.at(-1)?.id ?? null },
                        total(),
                        {
                          end: true,
                          dot: lane.length > 0,
                          flow: () => {
                            const last = lane.at(-1);
                            return last ? (status()[last.id] ?? "idle") : "idle";
                          },
                          label: lane.length
                            ? `Add a step after ${lane.at(-1)!.title}`
                            : `Add a step to ${path.title}`,
                        },
                      )}
                    </div>
                  );
                }}
              </For>
            </div>
          </div>
        ) : null}
      </div>
    );
  };

  const tail = (): JSX.Element | null => {
    const list = own();
    const last = list.at(-1);
    if (!last || (last.kind === "branch" && last.paths?.length)) return null;
    return link("root:end", { pathId: null, afterId: last.id }, total(), {
      end: true,
      dot: true,
      flow: () => status()[last.id] ?? "idle",
      label: `Add a step after ${last.title}`,
    });
  };

  return (
    <div
      ref={(node) => {
        rootEl = node;
      }}
      class={cn("ui-flbc", props.className)}
      aria-label={name()}
      data-selecting={pick() ? "" : undefined}
      data-running={running() ? "" : undefined}
      onKeyDown={onRootKeyDown}
      onPointerDown={onRootPointerDown}
    >
      <div class="ui-flbc__head">
        <div class="ui-flbc__name">
          <h3 title={name()} dir="auto">
            {name()}
          </h3>
          <span dir="auto">{stepCount(total())}</span>
        </div>
        {running() && props.onStop ? (
          <Button unstyled type="button" class="ui-flbc__run" onClick={() => props.onStop?.()}>
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <rect x="7" y="7" width="10" height="10" rx="1.5"></rect>
            </svg>
            Stop
          </Button>
        ) : props.onRun ? (
          <Button
            unstyled
            type="button"
            class="ui-flbc__run"
            data-solid=""
            disabled={running() || total() < 2}
            onClick={() => props.onRun?.()}
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M8 5.5V18.5L19 12L8 5.5Z"></path>
            </svg>
            {running() ? "Running…" : "Run test"}
          </Button>
        ) : null}
      </div>
      <div
        ref={(node) => {
          canvasEl = node;
        }}
        class="ui-flbc__canvas"
        data-panning={panning() ? "" : undefined}
        style={{ height: `${height()}px` }}
        onPointerDown={onPanStart}
        onPointerMove={onPanMove}
        onPointerUp={onPanEnd}
        onPointerCancel={onPanEnd}
      >
        <div class="ui-flbc__flow">
          {own().length === 0 ? (
            <Button
              unstyled
              type="button"
              class="ui-flbc__start"
              aria-haspopup="menu"
              aria-expanded={menu() !== null && menu()!.triggers ? "true" : "false"}
              onClick={(event) => openMenu(null, null, true, "Add a trigger", event.currentTarget)}
            >
              <span class="ui-flbc__tile">
                <PlusIcon />
              </span>
              <span class="ui-flbc__text">
                <span class="ui-flbc__title" dir="auto">
                  Add a trigger
                </span>
                <span class="ui-flbc__detail" dir="auto">
                  What starts this workflow
                </span>
              </span>
            </Button>
          ) : (
            <>
              <For each={own()}>
                {(step, position) =>
                  item(
                    step,
                    null,
                    position(),
                    position() === 0 ? null : (own()[position() - 1] ?? null),
                  )
                }
              </For>
              {tail()}
            </>
          )}
        </div>
      </div>
      <footer class="ui-flbc__foot" role="status" aria-live="polite">
        {removed() !== null && !running() ? (
          <>
            <span class="ui-flbc__note">
              Removed <b>{removed()}</b>
            </span>
            <Button unstyled type="button" class="ui-flbc__undo" onClick={() => undo()}>
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M4 8H13A5 5 0 0 1 13 18H8"></path>
                <path d="M8 4L4 8L8 12"></path>
              </svg>
              Undo
            </Button>
          </>
        ) : runInfo().pill ? (
          <span class="ui-flbc__note">
            <span class="ui-flbc__pill" data-tone={runInfo().pill!.tone}>
              {runInfo().pill!.badge}
            </span>
            <span class="ui-flbc__note-text">{runInfo().pill!.text}</span>
          </span>
        ) : (
          <span class="ui-flbc__note" data-keys={pick() ? "" : undefined}>
            {pick() ? (
              <>
                <kbd>⌥</kbd>
                <kbd>↑↓</kbd> moves · <kbd>⌫</kbd> removes · <kbd>Esc</kbd> deselects
              </>
            ) : total() > 0 ? (
              "Add steps with the + on each line"
            ) : (
              "Start with what sets it off"
            )}
          </span>
        )}
      </footer>
      {menu() ? (
        <div
          ref={(node) => {
            menuEl = node;
          }}
          class="ui-flbc__menu"
          role="menu"
          tabindex={-1}
          aria-label={menu()!.label}
          data-up={menu()!.up ? "" : undefined}
          style={{ left: `${menu()!.left}px`, top: `${menu()!.top}px` }}
          onKeyDown={onMenuKeyDown}
        >
          <For each={menuChoices()}>
            {(template, position) => (
              <Button
                unstyled
                type="button"
                role="menuitem"
                class="ui-flbc__item-btn"
                style={{ "animation-delay": `${position() * 18}ms` }}
                onClick={() => {
                  const open = menu();
                  if (!open) return;
                  closeMenu(false);
                  add(template, open.pathId, open.afterId);
                }}
              >
                <span class="ui-flbc__menu-icon">
                  <Glyph name={template.icon ?? DEFAULT_ICON[template.kind]} />
                </span>
                <span class="ui-flbc__menu-text">
                  <span>{template.title}</span>
                  {template.detail ? <span>{template.detail}</span> : null}
                </span>
              </Button>
            )}
          </For>
        </div>
      ) : null}
    </div>
  );
}

function pathTitle(pathId: string | null): string {
  return pathId ?? "the flow";
}
