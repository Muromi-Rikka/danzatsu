import {
  computed,
  defineComponent,
  h,
  onMounted,
  shallowRef,
  useId,
  watch,
  type PropType,
  type VNodeChild,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useNow } from "../lib/now";
import { useChange } from "../lib/use-change";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/flow-builder/flow-builder.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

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
  "aria-hidden": true,
} as const;

function Glyph(name: string) {
  switch (name) {
    case "schedule":
      return h("svg", { ...SVG }, [
        h("path", { d: "M16.5 2V5M7.5 2V5M12 2V5" }),
        h("path", {
          d: "M13 3.5H11C7.70017 3.5 6.05025 3.5 5.02513 4.52513C4 5.55025 4 7.20017 4 10.5V15C4 18.2998 4 19.9497 5.02513 20.9749C6.05025 22 7.70017 22 11 22H13C16.2998 22 17.9497 22 18.9749 20.9749C20 19.9497 20 18.2998 20 15V10.5C20 7.20017 20 5.55025 18.9749 4.52512C17.9497 3.5 16.2998 3.5 13 3.5Z",
        }),
        h("path", { d: "M8 15H12M8 11H16" }),
      ]);
    case "slack":
      return h("svg", { ...SVG }, [
        h("path", {
          d: "M13 9.25V3.75C13 2.7835 13.7835 2 14.75 2C15.7165 2 16.5 2.7835 16.5 3.75V9.25C16.5 10.2165 15.7165 11 14.75 11C13.7835 11 13 10.2165 13 9.25Z",
        }),
        h("path", {
          d: "M7.5 20.25V14.75C7.5 13.7835 8.2835 13 9.25 13C10.2165 13 11 13.7835 11 14.75V20.25C11 21.2165 10.2165 22 9.25 22C8.2835 22 7.5 21.2165 7.5 20.25Z",
        }),
        h("path", {
          d: "M14.75 13L20.25 13C21.2165 13 22 13.7835 22 14.75C22 15.7165 21.2165 16.5 20.25 16.5L14.75 16.5C13.7835 16.5 13 15.7165 13 14.75C13 13.7835 13.7835 13 14.75 13Z",
        }),
        h("path", {
          d: "M3.75 7.5L9.25 7.5C10.2165 7.5 11 8.2835 11 9.25C11 10.2165 10.2165 11 9.25 11L3.75 11C2.7835 11 2 10.2165 2 9.25C2 8.2835 2.7835 7.5 3.75 7.5Z",
        }),
        h("path", {
          d: "M7 3.75C7 4.7165 7.7835 5.5 8.75 5.5H10.5V3.75C10.5 2.7835 9.7165 2 8.75 2C7.7835 2 7 2.7835 7 3.75Z",
        }),
        h("path", {
          d: "M17 20.25C17 19.2835 16.2165 18.5 15.25 18.5H13.5V20.25C13.5 21.2165 14.2835 22 15.25 22C16.2165 22 17 21.2165 17 20.25Z",
        }),
        h("path", {
          d: "M20.25 7C19.2835 7 18.5 7.7835 18.5 8.75L18.5 10.5H20.25C21.2165 10.5 22 9.7165 22 8.75C22 7.7835 21.2165 7 20.25 7Z",
        }),
        h("path", {
          d: "M3.75 17C4.7165 17 5.5 16.2165 5.5 15.25V13.5L3.75 13.5C2.7835 13.5 2 14.2835 2 15.25C2 16.2165 2.7835 17 3.75 17Z",
        }),
      ]);
    case "database":
      return h("svg", { ...SVG }, [
        h("ellipse", { cx: 12, cy: 5, rx: 8, ry: 3 }),
        h("path", { d: "M7 10.842C7.60158 11.0229 8.27434 11.1718 9 11.282" }),
        h("path", {
          d: "M20 12C20 13.6569 16.4183 15 12 15C7.58172 15 4 13.6569 4 12",
        }),
        h("path", { d: "M7 17.842C7.60158 18.0229 8.27434 18.1718 9 18.282" }),
        h("path", {
          d: "M20 5V19C20 20.6569 16.4183 22 12 22C7.58172 22 4 20.6569 4 19V5",
        }),
      ]);
    case "mail":
      return h("svg", { ...SVG }, [
        h("path", {
          d: "M2 6L8.91302 9.91697C11.4616 11.361 12.5384 11.361 15.087 9.91697L22 6",
        }),
        h("path", {
          d: "M2.01577 13.4756C2.08114 16.5412 2.11383 18.0739 3.24496 19.2094C4.37608 20.3448 5.95033 20.3843 9.09883 20.4634C11.0393 20.5122 12.9607 20.5122 14.9012 20.4634C18.0497 20.3843 19.6239 20.3448 20.7551 19.2094C21.8862 18.0739 21.9189 16.5412 21.9842 13.4756C22.0053 12.4899 22.0053 11.5101 21.9842 10.5244C21.9189 7.45886 21.8862 5.92609 20.7551 4.79066C19.6239 3.65523 18.0497 3.61568 14.9012 3.53657C12.9607 3.48781 11.0393 3.48781 9.09882 3.53656C5.95033 3.61566 4.37608 3.65521 3.24495 4.79065C2.11382 5.92608 2.08114 7.45885 2.01576 10.5244C1.99474 11.5101 1.99475 12.4899 2.01577 13.4756Z",
        }),
      ]);
    case "wait":
      return h("svg", { ...SVG }, [
        h("circle", { cx: 12, cy: 12, r: 10 }),
        h("path", { d: "M12 8V12L14 14" }),
      ]);
    case "branch":
      return h("svg", { ...SVG }, [
        h("path", {
          d: "M7 19H13C15.8284 19 17.2426 19 18.1213 18.1213C19 17.2426 19 15.8284 19 13V10M19 10C19.7002 10 21.0085 11.9943 21.5 12.5M19 10C18.2998 10 16.9915 11.9943 16.5 12.5",
        }),
        h("path", { d: "M5 7L5 17" }),
        h("circle", { cx: 5, cy: 5, r: 2 }),
        h("circle", { cx: 19, cy: 5, r: 2 }),
        h("circle", { cx: 5, cy: 19, r: 2 }),
      ]);
    case "webhook":
      return h("svg", { ...SVG }, [
        h("path", { d: "M6 9a6 6 0 0 1 12 0" }),
        h("path", { d: "M9 12.5a3 3 0 0 1 6 0" }),
        h("path", { d: "M12 15.5V17" }),
        h("circle", { cx: 12, cy: 19, r: 2 }),
      ]);
    case "form":
      return h("svg", { ...SVG }, [
        h("rect", { x: 4, y: 3, width: 16, height: 18, rx: 2.5 }),
        h("path", { d: "M8 8H16M8 12H16M8 16H12" }),
      ]);
    case "message":
      return h("svg", { ...SVG }, [
        h("path", {
          d: "M21 11.5C21 16.1944 16.9706 20 12 20C10.6641 20 9.40026 19.7264 8.26885 19.2413L3 21L4.65471 16.2783C3.61112 14.9476 3 13.2972 3 11.5C3 6.80558 7.02944 3 12 3C16.9706 3 21 6.80558 21 11.5Z",
        }),
      ]);
    case "http":
      return h("svg", { ...SVG }, [
        h("path", { d: "M4 8H17M13 4L17 8L13 12" }),
        h("path", { d: "M20 16H7M11 12L7 16L11 20" }),
      ]);
    case "user":
      return h("svg", { ...SVG }, [
        h("circle", { cx: 12, cy: 8, r: 4 }),
        h("path", { d: "M4 21C4 16.5817 7.58172 13 12 13C16.4183 13 20 16.5817 20 21" }),
      ]);
    case "task":
      return h("svg", { ...SVG }, [h("path", { d: "M4 12.5L9 17.5L20 6.5" })]);
    case "flash":
      return h("svg", { ...SVG }, [h("path", { d: "M13 2L4 14H10L9 22L20 10H14L13 2Z" })]);
    default:
      return h("svg", { ...SVG }, [h("circle", { cx: 12, cy: 12, r: 8 })]);
  }
}

function Mark(busy: boolean) {
  return h(
    "span",
    { class: "ui-flbc__mark", "data-busy": busy ? "" : undefined, "aria-hidden": "true" },
    Array.from({ length: 9 }, (_, cell) =>
      h("i", {
        key: cell,
        "data-on": ON_CELLS.has(cell) ? "" : undefined,
        style: { animationDelay: `${(Math.floor(cell / 3) + (cell % 3)) * 120}ms` },
      }),
    ),
  );
}

/** The soft floor of light a step gets while it runs. */
function Got() {
  return h("span", { class: "ui-flbc__got", "aria-hidden": "true" }, [
    h("span", { class: "ui-flbc__floor" }, [
      h("span", { class: "ui-flbc__floor-turn" }, [h("span", { class: "ui-flbc__floor-rise" })]),
    ]),
    h("span", { class: "ui-flbc__gf ui-flbc__gf--color" }, [
      h("span", { class: "ui-flbc__gf-bleed" }, [
        h("svg", { viewBox: "0 0 2200 2200", "aria-hidden": "true" }, [
          h("ellipse", { cx: 1100, cy: 1520, rx: 900, ry: 620, fill: "var(--ui-flbc-floor-2)" }),
          h("ellipse", { cx: 1100, cy: 1840, rx: 600, ry: 380, fill: "var(--ui-flbc-floor-1)" }),
        ]),
      ]),
    ]),
    h("span", { class: "ui-flbc__gf ui-flbc__gf--light" }, [
      h("span", { class: "ui-flbc__gf-bleed" }, [
        h("svg", { viewBox: "0 0 2200 2200", "aria-hidden": "true" }, [
          h("ellipse", { cx: 1100, cy: 1400, rx: 700, ry: 500, fill: "var(--ui-flbc-floor-3)" }),
        ]),
      ]),
    ]),
  ]);
}

function PlusIcon() {
  return h(
    "svg",
    {
      width: 12,
      height: 12,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": 1.5,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [h("path", { d: "M12 4V20M20 12H4" })],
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

const unwrapElement = (value: unknown): HTMLElement | null => {
  if (!value) return null;
  const candidate = value as { $el?: unknown };
  const element = (candidate.$el ?? value) as HTMLElement | undefined;
  return element && typeof (element as HTMLElement).nodeType === "number" ? element : null;
};

function pathTitle(pathId: string | null): string {
  return pathId ?? "the flow";
}

export const FlowBuilder = defineComponent({
  name: "FlowBuilder",
  inheritAttrs: false,
  props: {
    name: { type: String, default: "Untitled workflow" },
    steps: { type: Array as PropType<FlowStep[]>, default: undefined },
    defaultSteps: { type: Array as PropType<FlowStep[]>, default: () => NO_STEPS },
    onStepsChange: {
      type: Function as PropType<(steps: FlowStep[]) => void>,
      default: undefined,
    },
    templates: { type: Array as PropType<FlowTemplate[]>, default: () => NO_TEMPLATES },
    triggers: { type: Array as PropType<FlowTemplate[]>, default: () => NO_TEMPLATES },
    status: {
      type: Object as PropType<Record<string, FlowStatus>>,
      default: () => NO_STATUS,
    },
    selected: { type: String as PropType<string | null>, default: undefined },
    defaultSelected: { type: String as PropType<string | null>, default: null },
    onSelect: {
      type: Function as PropType<(id: string | null) => void>,
      default: undefined,
    },
    onRun: { type: Function as PropType<() => void>, default: undefined },
    onStop: { type: Function as PropType<() => void>, default: undefined },
    height: { type: Number, default: 420 },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const uid = useId();
    const [own, setOwn] = useChange<FlowStep[]>(
      () => props.steps,
      props.defaultSteps,
      (next) => props.onStepsChange?.(next),
    );
    const ownPick = shallowRef<string | null>(props.defaultSelected);
    const pick = computed(() => (props.selected === undefined ? ownPick.value : props.selected));
    const menu = shallowRef<MenuState | null>(null);
    const pending = { value: null as string | null };
    const removed = shallowRef<string | null>(null);
    const panning = shallowRef(false);
    const rootRef = shallowRef<HTMLElement | null>(null);
    const canvasRef = shallowRef<HTMLElement | null>(null);
    const menuRef = shallowRef<HTMLElement | null>(null);
    const anchorRef = { value: null as HTMLElement | null };
    const cards = new Map<string, HTMLElement>();
    const undoStack = shallowRef<FlowStep[][]>([]);
    const drag = { value: null as { x: number; y: number; left: number; top: number } | null };
    const stampMap = shallowRef<Map<string, Stamp>>(new Map());
    const order = computed(() => orderOf(own()));
    const index = computed(() => indexOf(own()));
    const running = computed(() => Object.values(props.status).some((tone) => tone === "running"));
    const now = useNow(
      () => running.value,
      () => undefined,
      100,
    );

    watch(
      removed,
      (id, _old, onCleanup) => {
        if (id === null) return;
        const timer = window.setTimeout(() => {
          removed.value = null;
        }, 6000);
        onCleanup(() => window.clearTimeout(timer));
      },
      { flush: "post" },
    );

    watch(
      () => props.status,
      () => {
        const at = Date.now();
        let next = stampMap.value;
        for (const [id, tone] of Object.entries(props.status)) {
          const stamp = next.get(id);
          if (tone === "running" && !stamp) {
            if (next === stampMap.value) next = new Map(stampMap.value);
            next.set(id, { start: at });
          }
          if (tone === "done" || tone === "failed") {
            if (!stamp) {
              if (next === stampMap.value) next = new Map(stampMap.value);
              next.set(id, { start: at, end: at });
            } else if (stamp.end === undefined) {
              if (next === stampMap.value) next = new Map(stampMap.value);
              next.set(id, { start: stamp.start, end: at });
            }
          }
        }
        if (next !== stampMap.value) stampMap.value = next;
      },
      { immediate: true, flush: "post" },
    );

    watch(
      () => own(),
      () => {
        const id = pending.value;
        pending.value = null;
        if (!id || own().length === 0) return;
        cards.get(id)?.focus();
      },
      { flush: "post" },
    );

    watch(
      menu,
      (value) => {
        if (!value) return;
        menuRef.value?.querySelector<HTMLElement>(".ui-flbc__item-btn")?.focus();
      },
      { flush: "post" },
    );

    // Opens centred on the flow.
    const centre = (): void => {
      const canvas = canvasRef.value;
      if (!canvas) return;
      canvas.scrollLeft = Math.max(0, (canvas.scrollWidth - canvas.clientWidth) / 2);
      canvas.scrollTop = Math.max(0, (canvas.scrollHeight - canvas.clientHeight) / 2);
    };
    onMounted(centre);
    watch(() => props.height, centre, { flush: "post" });

    const timeOf = (id: string, tone: FlowStatus): string => {
      const stamp = stampMap.value.get(id);
      if (!stamp) return tone === "idle" || tone === "skipped" ? "–" : "";
      if (tone === "running") return msLabel(now() - stamp.start);
      if (tone === "done" || tone === "failed") return msLabel((stamp.end ?? now()) - stamp.start);
      return "–";
    };

    const select = (id: string | null): void => {
      if (props.selected === undefined) ownPick.value = id;
      props.onSelect?.(id);
    };

    const commit = (next: FlowStep[], focus: string | null): void => {
      undoStack.value = [...undoStack.value.slice(-19), own()];
      setOwn(next);
      pending.value = focus;
    };

    const undo = (): void => {
      const previous = undoStack.value.at(-1);
      if (!previous) return;
      undoStack.value = undoStack.value.slice(0, -1);
      setOwn(previous);
      removed.value = null;
      if (pick.value && !findStep(previous, pick.value)) select(null);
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
      const at = order.value.indexOf(id);
      const focus = at > 0 ? (order.value[at - 1] ?? null) : (order.value[at + 1] ?? null);
      commit(removeStep(own(), id), focus);
      removed.value = step.title;
      if (pick.value === id) select(null);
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
      const root = rootRef.value;
      if (!root) return;
      anchorRef.value = element;
      const rootRect = root.getBoundingClientRect();
      const rect = element.getBoundingClientRect();
      const width = Math.min(248, Math.max(0, rootRect.width - 16));
      const left = Math.max(
        8,
        Math.min(rect.left - rootRect.left - 12, rootRect.width - width - 8),
      );
      let top = rect.bottom - rootRect.top + 6;
      const up = top + 300 > rootRect.height;
      if (up) top = Math.max(8, rect.top - rootRect.top - 6 - 300);
      menu.value = { pathId, afterId, triggers: fromTriggers, label, left, top, up };
    };

    const closeMenu = (refocus: boolean): void => {
      const anchor = anchorRef.value;
      anchorRef.value = null;
      menu.value = null;
      if (refocus) anchor?.focus();
    };

    const focusCard = (id: string | null): void => {
      if (!id) return;
      cards.get(id)?.focus();
    };

    const onCardKeyDown = (event: KeyboardEvent, step: FlowStep): void => {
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
      const at = order.value.indexOf(step.id);
      if (event.key === "Home") focusCard(order.value[0] ?? null);
      else if (event.key === "End") focusCard(order.value.at(-1) ?? null);
      else if (event.key === "ArrowDown") focusCard(order.value[at + 1] ?? step.id);
      else focusCard(order.value[at - 1] ?? step.id);
    };

    const onRootKeyDown = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        undo();
        return;
      }
      if (event.key === "Escape") {
        if (menu.value) closeMenu(true);
        else if (pick.value) select(null);
      }
    };

    const onMenuKeyDown = (event: KeyboardEvent): void => {
      const items = Array.from(
        menuRef.value?.querySelectorAll<HTMLElement>(".ui-flbc__item-btn") ?? [],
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

    const onRootPointerDown = (event: PointerEvent): void => {
      if (!menu.value) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (menuRef.value?.contains(target)) return;
      if (target.closest(".ui-flbc__plus, .ui-flbc__start")) return;
      closeMenu(false);
    };

    const onPanStart = (event: PointerEvent): void => {
      const canvas = canvasRef.value;
      if (!canvas || event.button !== 0) return;
      if (event.target instanceof Element && event.target.closest("button")) return;
      drag.value = {
        x: event.clientX,
        y: event.clientY,
        left: canvas.scrollLeft,
        top: canvas.scrollTop,
      };
      if (typeof canvas.setPointerCapture === "function") canvas.setPointerCapture(event.pointerId);
      panning.value = true;
    };

    const onPanMove = (event: PointerEvent): void => {
      const canvas = canvasRef.value;
      if (!canvas || !drag.value) return;
      canvas.scrollLeft = drag.value.left - (event.clientX - drag.value.x);
      canvas.scrollTop = drag.value.top - (event.clientY - drag.value.y);
    };

    const onPanEnd = (event: PointerEvent): void => {
      const canvas = canvasRef.value;
      drag.value = null;
      panning.value = false;
      if (
        canvas &&
        typeof canvas.hasPointerCapture === "function" &&
        typeof canvas.releasePointerCapture === "function" &&
        canvas.hasPointerCapture(event.pointerId)
      ) {
        canvas.releasePointerCapture(event.pointerId);
      }
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const current = own();
      const currentPick = pick.value;
      const total = order.value.length;
      let runningStep: FlowStep | null = null;
      let failedStep: FlowStep | null = null;
      let doneSteps = 0;
      for (const id of order.value) {
        const tone = props.status[id];
        if (tone === "running" && !runningStep) runningStep = findStep(current, id);
        if (tone === "failed" && !failedStep) failedStep = findStep(current, id);
        if (tone === "done") doneSteps += 1;
      }
      const allDone =
        !running.value &&
        total > 0 &&
        order.value.every((id) => props.status[id] !== undefined && props.status[id] !== "idle");
      const pill = running.value
        ? { tone: "info", badge: "Running", text: runningStep?.title ?? "" }
        : failedStep
          ? { tone: "alert", badge: "Failed", text: `at ${failedStep.title}` }
          : allDone
            ? { tone: "ok", badge: "Passed", text: `${stepCount(doneSteps)} ran` }
            : null;
      const startChoices = props.triggers.length ? props.triggers : props.templates;
      const menuChoices = menu.value
        ? menu.value.triggers
          ? startChoices
          : props.templates
        : NO_TEMPLATES;

      const link = (
        key: string,
        placement: { pathId: string | null; afterId: string | null },
        at: number,
        opts: { end?: boolean; dot?: boolean; flow?: FlowStatus; label: string },
      ) => {
        const expanded =
          menu.value !== null &&
          menu.value.pathId === placement.pathId &&
          menu.value.afterId === placement.afterId;
        return h(
          "div",
          {
            key,
            class: "ui-flbc__link",
            "data-end": opts.end ? "" : undefined,
            "data-flow": opts.flow && opts.flow !== "idle" ? opts.flow : undefined,
            style: withVars({ "--ui-flbc-i": at }),
          },
          [
            opts.dot === false ? null : h("i", { class: "ui-flbc__dot" }),
            h(
              Button,
              {
                unstyled: true,
                type: "button",
                className: "ui-flbc__plus",
                "aria-label": opts.label,
                "aria-haspopup": "menu",
                "aria-expanded": expanded,
                disabled: running.value,
                onClick: (event: MouseEvent) =>
                  openMenu(
                    placement.pathId,
                    placement.afterId,
                    false,
                    opts.label,
                    event.currentTarget as HTMLElement,
                  ),
              },
              [PlusIcon()],
            ),
          ],
        );
      };

      const item = (
        step: FlowStep,
        pathId: string | null,
        position: number,
        previous: FlowStep | null,
      ) => {
        const at = index.value.get(step.id) ?? 0;
        const tone = props.status[step.id] ?? "idle";
        const isPicked = currentPick === step.id;
        const tagId = `${uid}-${step.id}-st`;
        const tagTone =
          tone === "running" || tone === "done" || tone === "failed" ? tone : undefined;
        const tagWord = tone === "idle" ? KIND_WORD[step.kind] : STATUS_WORD[tone];
        const flow = tone === "idle" ? undefined : tone;
        const before =
          previous === null && pathId === null
            ? null
            : link(
                `${pathId ?? "root"}:${step.id}`,
                { pathId, afterId: previous?.id ?? null },
                at,
                {
                  dot: previous !== null,
                  flow: previous === null ? flow : (props.status[step.id] ?? "idle"),
                  label:
                    previous === null
                      ? `Add a step at the start of ${pathTitle(pathId)}`
                      : `Add a step after ${previous.title}`,
                },
              );

        const isTrigger = pathId === null && position === 0;
        const faceChildren: VNodeChild[] = [];
        if (tone === "running") faceChildren.push(Got());
        const topChildren: VNodeChild[] = [];
        topChildren.push(
          h("span", { class: "ui-flbc__tile" }, [
            step.kind === "agent"
              ? Mark(tone === "running")
              : Glyph(step.icon ?? DEFAULT_ICON[step.kind]),
          ]),
          h("span", { class: "ui-flbc__text" }, [
            h("span", { class: "ui-flbc__title", dir: "auto" }, step.title),
            h(
              "span",
              { class: "ui-flbc__detail", dir: "auto" },
              step.detail || KIND_WORD[isTrigger ? "trigger" : step.kind],
            ),
          ]),
          h("span", { class: "ui-flbc__tag", id: tagId, "data-tone": tagTone }, [
            tone === "running"
              ? h("span", { class: "ui-flbc__spin", "aria-hidden": "true" })
              : null,
            tone === "done"
              ? h(
                  "svg",
                  {
                    width: 11,
                    height: 11,
                    viewBox: "0 0 24 24",
                    fill: "none",
                    stroke: "currentColor",
                    "stroke-width": 1.5,
                    "stroke-linecap": "round",
                    "stroke-linejoin": "round",
                    "aria-hidden": "true",
                  },
                  [h("path", { d: "M5 14L8.5 17.5L19 6.5" })],
                )
              : null,
            tone === "failed"
              ? h(
                  "svg",
                  {
                    width: 11,
                    height: 11,
                    viewBox: "0 0 24 24",
                    fill: "none",
                    stroke: "currentColor",
                    "stroke-width": 1.5,
                    "stroke-linecap": "round",
                    "stroke-linejoin": "round",
                    "aria-hidden": "true",
                  },
                  [h("path", { d: "M18 6L6.00081 17.9992M17.9992 18L6 6.00085" })],
                )
              : null,
            tagWord,
          ]),
        );
        topChildren.unshift(h("span", { class: "ui-flbc__top" }, topChildren.splice(0)));
        faceChildren.push(
          ...topChildren,
          h(
            "span",
            {
              class: "ui-flbc__act",
              dir: "auto",
              "data-live": tone === "running" ? "" : undefined,
            },
            step.note || actText(step, isTrigger),
          ),
          h("span", { class: "ui-flbc__meter-row", "aria-hidden": "true" }, [
            h("span", { class: "ui-flbc__meter", "data-tone": tagTone }, [h("i")]),
            h("span", { class: "ui-flbc__num" }, timeOf(step.id, tone)),
          ]),
        );

        const cardChildren: VNodeChild[] = [h("span", { class: "ui-flbc__face" }, faceChildren)];

        const stepChildren: VNodeChild[] = [
          isPicked && !running.value && !(isTrigger && current.length > 1)
            ? h(
                Button,
                {
                  unstyled: true,
                  type: "button",
                  className: "ui-flbc__remove",
                  "aria-label": `Remove ${step.title}`,
                  onClick: () => remove(step.id),
                },
                [
                  h(
                    "svg",
                    {
                      width: 12,
                      height: 12,
                      viewBox: "0 0 24 24",
                      fill: "none",
                      stroke: "currentColor",
                      "stroke-width": 1.5,
                      "stroke-linecap": "round",
                      "stroke-linejoin": "round",
                      "aria-hidden": "true",
                    },
                    [h("path", { d: "M6 6L18 18M18 6L6 18" })],
                  ),
                ],
              )
            : null,
          h(
            Button,
            {
              unstyled: true,
              type: "button",
              className: "ui-flbc__card",
              "aria-pressed": isPicked,
              "aria-describedby": tagId,
              title: step.detail ? `${step.title} – ${step.detail}` : step.title,
              ref: (element: unknown) => {
                const button = unwrapElement(element);
                if (button) cards.set(step.id, button);
                else cards.delete(step.id);
              },
              onClick: () => select(step.id),
              onKeydown: (event: KeyboardEvent) => onCardKeyDown(event, step),
            },
            cardChildren,
          ),
        ];

        const itemChildren: VNodeChild[] = [before];
        itemChildren.push(
          h(
            "div",
            {
              class: "ui-flbc__step",
              "data-step": step.id,
              "data-kind": isTrigger ? "trigger" : step.kind,
              "data-status": tone === "idle" ? undefined : tone,
              "data-selected": isPicked ? "" : undefined,
              style: withVars({ "--ui-flbc-i": at }),
            },
            stepChildren,
          ),
        );

        if (step.paths?.length) {
          itemChildren.push(
            h("div", { class: "ui-flbc__fork", style: withVars({ "--ui-flbc-i": at }) }, [
              h("i", { class: "ui-flbc__dot" }),
              h(
                "div",
                { class: "ui-flbc__lanes" },
                step.paths.map((path) => {
                  const lane = path.steps;
                  const laneChildren: VNodeChild[] = [
                    h(
                      "span",
                      { class: "ui-flbc__path", title: path.title, dir: "auto" },
                      path.title,
                    ),
                  ];
                  lane.forEach((child, positionInLane) => {
                    laneChildren.push(
                      h("span", { key: child.id, style: { display: "contents" } }, [
                        item(
                          child,
                          path.id,
                          positionInLane,
                          positionInLane === 0 ? null : (lane[positionInLane - 1] ?? null),
                        ),
                      ]),
                    );
                  });
                  laneChildren.push(
                    link(
                      `${path.id}:end`,
                      { pathId: path.id, afterId: lane.at(-1)?.id ?? null },
                      total,
                      {
                        end: true,
                        dot: lane.length > 0,
                        flow: lane.length ? (props.status[lane.at(-1)!.id] ?? "idle") : "idle",
                        label: lane.length
                          ? `Add a step after ${lane.at(-1)!.title}`
                          : `Add a step to ${path.title}`,
                      },
                    ),
                  );
                  return h(
                    "div",
                    {
                      class: "ui-flbc__lane",
                      key: path.id,
                      "data-skipped": props.status[path.id] === "skipped" ? "" : undefined,
                    },
                    laneChildren,
                  );
                }),
              ),
            ]),
          );
        }

        return h("div", { class: "ui-flbc__item", key: step.id }, itemChildren);
      };

      const last = current.at(-1);
      const tail =
        last && !(last.kind === "branch" && last.paths?.length)
          ? link("root:end", { pathId: null, afterId: last.id }, total, {
              end: true,
              dot: true,
              flow: props.status[last.id] ?? "idle",
              label: `Add a step after ${last.title}`,
            })
          : null;

      const flowChildren: VNodeChild[] =
        current.length === 0
          ? [
              h(
                Button,
                {
                  unstyled: true,
                  type: "button",
                  className: "ui-flbc__start",
                  "aria-haspopup": "menu",
                  "aria-expanded": menu.value !== null && menu.value.triggers,
                  onClick: (event: MouseEvent) =>
                    openMenu(null, null, true, "Add a trigger", event.currentTarget as HTMLElement),
                },
                [
                  h("span", { class: "ui-flbc__tile" }, [PlusIcon()]),
                  h("span", { class: "ui-flbc__text" }, [
                    h("span", { class: "ui-flbc__title", dir: "auto" }, "Add a trigger"),
                    h(
                      "span",
                      { class: "ui-flbc__detail", dir: "auto" },
                      "What starts this workflow",
                    ),
                  ]),
                ],
              ),
            ]
          : [
              ...current.map((step, position) =>
                item(step, null, position, position === 0 ? null : (current[position - 1] ?? null)),
              ),
              tail,
            ];

      const footerChildren: VNodeChild[] = [];
      if (removed.value !== null && !running.value) {
        footerChildren.push(
          h("span", { class: "ui-flbc__note" }, ["Removed ", h("b", {}, removed.value)]),
          h(
            Button,
            {
              unstyled: true,
              type: "button",
              className: "ui-flbc__undo",
              onClick: () => undo(),
            },
            [
              h(
                "svg",
                {
                  width: 12,
                  height: 12,
                  viewBox: "0 0 24 24",
                  fill: "none",
                  stroke: "currentColor",
                  "stroke-width": 1.5,
                  "stroke-linecap": "round",
                  "stroke-linejoin": "round",
                  "aria-hidden": "true",
                },
                [h("path", { d: "M4 8H13A5 5 0 0 1 13 18H8" }), h("path", { d: "M8 4L4 8L8 12" })],
              ),
              "Undo",
            ],
          ),
        );
      } else if (pill) {
        footerChildren.push(
          h("span", { class: "ui-flbc__note" }, [
            h("span", { class: "ui-flbc__pill", "data-tone": pill.tone }, pill.badge),
            h("span", { class: "ui-flbc__note-text" }, pill.text),
          ]),
        );
      } else {
        footerChildren.push(
          h("span", { class: "ui-flbc__note", "data-keys": currentPick ? "" : undefined }, [
            currentPick
              ? [
                  h("kbd", {}, "⌥"),
                  h("kbd", {}, "↑↓"),
                  " moves · ",
                  h("kbd", {}, "⌫"),
                  " removes · ",
                  h("kbd", {}, "Esc"),
                  " deselects",
                ]
              : total > 0
                ? "Add steps with the + on each line"
                : "Start with what sets it off",
          ]),
        );
      }

      const headerChildren: VNodeChild[] = [
        h("div", { class: "ui-flbc__name" }, [
          h("h3", { title: props.name, dir: "auto" }, props.name),
          h("span", { dir: "auto" }, stepCount(total)),
        ]),
      ];
      if (running.value && props.onStop) {
        headerChildren.push(
          h(
            Button,
            {
              unstyled: true,
              type: "button",
              className: "ui-flbc__run",
              onClick: () => props.onStop?.(),
            },
            [
              h(
                "svg",
                {
                  width: 12,
                  height: 12,
                  viewBox: "0 0 24 24",
                  fill: "none",
                  stroke: "currentColor",
                  "stroke-width": 1.5,
                  "stroke-linecap": "round",
                  "stroke-linejoin": "round",
                  "aria-hidden": "true",
                },
                [h("rect", { x: 7, y: 7, width: 10, height: 10, rx: 1.5 })],
              ),
              "Stop",
            ],
          ),
        );
      } else if (props.onRun) {
        headerChildren.push(
          h(
            Button,
            {
              unstyled: true,
              type: "button",
              className: "ui-flbc__run",
              "data-solid": "",
              disabled: running.value || total < 2,
              onClick: () => props.onRun?.(),
            },
            [
              h(
                "svg",
                {
                  width: 12,
                  height: 12,
                  viewBox: "0 0 24 24",
                  fill: "none",
                  stroke: "currentColor",
                  "stroke-width": 1.5,
                  "stroke-linecap": "round",
                  "stroke-linejoin": "round",
                  "aria-hidden": "true",
                },
                [h("path", { d: "M8 5.5V18.5L19 12L8 5.5Z" })],
              ),
              running.value ? "Running…" : "Run test",
            ],
          ),
        );
      }

      return h(
        "div",
        {
          ref: rootRef,
          ...rest,
          class: cn("ui-flbc", props.className, attrClass as string | undefined) || undefined,
          "aria-label": props.name,
          "data-selecting": currentPick ? "" : undefined,
          "data-running": running.value ? "" : undefined,
          onKeydown: onRootKeyDown,
          onPointerdown: onRootPointerDown,
        },
        [
          h("div", { class: "ui-flbc__head" }, headerChildren),
          h(
            "div",
            {
              ref: canvasRef,
              class: "ui-flbc__canvas",
              "data-panning": panning.value ? "" : undefined,
              style: { height: `${props.height}px` },
              onPointerdown: onPanStart,
              onPointermove: onPanMove,
              onPointerup: onPanEnd,
              onPointercancel: onPanEnd,
            },
            [h("div", { class: "ui-flbc__flow" }, flowChildren)],
          ),
          h(
            "footer",
            { class: "ui-flbc__foot", role: "status", "aria-live": "polite" },
            footerChildren,
          ),
          menu.value
            ? h(
                "div",
                {
                  ref: menuRef,
                  class: "ui-flbc__menu",
                  role: "menu",
                  tabindex: -1,
                  "aria-label": menu.value.label,
                  "data-up": menu.value.up ? "" : undefined,
                  style: { left: menu.value.left, top: menu.value.top },
                  onKeydown: onMenuKeyDown,
                },
                menuChoices.map((template, position) =>
                  h(
                    Button,
                    {
                      unstyled: true,
                      key: `${template.kind}-${template.title}`,
                      type: "button",
                      role: "menuitem",
                      className: "ui-flbc__item-btn",
                      style: { animationDelay: `${position * 18}ms` },
                      onClick: () => {
                        const { pathId, afterId } = menu.value!;
                        closeMenu(false);
                        add(template, pathId, afterId);
                      },
                    },
                    [
                      h("span", { class: "ui-flbc__menu-icon" }, [
                        Glyph(template.icon ?? DEFAULT_ICON[template.kind]),
                      ]),
                      h("span", { class: "ui-flbc__menu-text" }, [
                        h("span", {}, template.title),
                        template.detail ? h("span", {}, template.detail) : null,
                      ]),
                    ],
                  ),
                ),
              )
            : null,
        ],
      );
    };
  },
});
