import {
  computed,
  defineComponent,
  h,
  onMounted,
  onScopeDispose,
  onUpdated,
  shallowRef,
  watch,
  type CSSProperties,
  type PropType,
  type VNode,
  type VNodeChild,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import "@danzatsu/agent-ui-core/css/cost-waterfall/cost-waterfall.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type CostStepKind = "agent" | "llm" | "tool";
export type CostStepStatus = "running" | "done" | "failed";
export type CostMode = "cost" | "tokens";

export interface CostStep {
  id: string;
  name: string;
  kind: CostStepKind;
  status: CostStepStatus;
  model?: string;
  detail?: string;
  icon?: VNode | string | number | null;
  tokensIn?: number;
  tokensOut?: number;
  cost?: number;
  duration?: number;
  input?: string;
  output?: string;
  error?: string;
  children?: CostStep[];
}

export interface CostWaterfallProps {
  steps: CostStep[];
  task?: string;
  status?: CostStepStatus;
  mode?: CostMode;
  defaultMode?: CostMode;
  onModeChange?: (mode: CostMode) => void;
  collapsed?: string[];
  defaultCollapsed?: string[];
  onCollapsedChange?: (collapsed: string[]) => void;
  openId?: string | null;
  defaultOpenId?: string | null;
  onOpenChange?: (id: string | null, step?: CostStep) => void;
  maxHeight?: number;
  renderCost?: (amount: number) => string;
  title?: string;
  className?: string;
}

type Style = CSSProperties & Record<string, string | number>;

interface Row {
  step: CostStep;
  depth: number;
  parentId: string | undefined;
  hidden: boolean;
  start: number;
  size: number;
  split: number;
  credit: boolean;
}

const KIND_WORD: Record<CostStepKind, string> = {
  agent: "Sub-agent",
  llm: "LLM call",
  tool: "Tool call",
};

const STATUS_WORD: Record<CostStepStatus, string> = {
  running: "Running",
  done: "Done",
  failed: "Failed",
};

const LABELS: Record<CostStepKind, [string, string]> = {
  agent: ["Task", "Result"],
  llm: ["Prompt", "Response"],
  tool: ["Input", "Output"],
};

const RUNNING_HINT: Record<CostStepKind, string> = {
  agent: "Still working…",
  llm: "Waiting for the response…",
  tool: "Running…",
};

const NO_IDS: string[] = [];
const RANGE_GLIDE_MS = 720;
const ROW_DELAY_MS = 36;
const ROW_DELAY_BASE_MS = 60;
const ROW_DELAY_MAX_MS = 400;
const SWITCH_MS = 600;
const CLOSE_MS = 240;

function finite(value: number | undefined): number | undefined {
  return value !== undefined && Number.isFinite(value) ? value : undefined;
}

function dollars(amount: number): string {
  if (amount < 0) return `−${dollars(-amount)}`;
  if (amount === 0) return "$0";
  if (amount < 0.001) return "<$0.001";
  if (amount < 0.01) return `$${amount.toFixed(3)}`;
  if (amount < 10) return `$${amount.toFixed(2)}`;
  return `$${Math.round(amount).toLocaleString("en-US")}`;
}

function countUp(value: number): string {
  if (value < 1_000) return String(Math.round(value));
  if (value < 100_000) return `${(value / 1_000).toFixed(1)}k`;
  if (value < 999_500) return `${Math.round(value / 1_000)}k`;
  return `${(value / 1_000_000).toFixed(1)}M`;
}

function clockLabel(ms: number): string {
  if (ms < 1_000) return `${Math.max(0, Math.round(ms))}ms`;
  if (ms < 10_000) return `${(ms / 1_000).toFixed(1)}s`;
  const seconds = Math.round(ms / 1_000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${String(seconds % 60).padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? `${hours}h ${String(minutes % 60).padStart(2, "0")}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

function reduceMotion(): boolean {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function easeOutCubic(value: number): number {
  return value < 0.5 ? 4 * value * value * value : 1 - (-2 * value + 2) ** 3 / 2;
}

function niceCeil(value: number): number {
  const unit = 10 ** Math.floor(Math.log10(value));
  const mantissa =
    [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((step) => step * unit >= value - 1e-12) ?? 10;
  return mantissa * unit;
}

function tickStep(range: number, count: number): number {
  const unit = range / count;
  const floor = 10 ** Math.floor(Math.log10(unit));
  return ([1, 2, 5, 10].find((step) => step * floor >= unit - 1e-12) ?? 10) * floor;
}

function ownValue(step: CostStep, mode: CostMode): number {
  if (mode === "cost") return finite(step.cost) ?? 0;
  return Math.max(0, finite(step.tokensIn) ?? 0) + Math.max(0, finite(step.tokensOut) ?? 0);
}

function tokensOf(step: CostStep): [number, number] {
  return (step.children ?? []).reduce<[number, number]>(
    (totals, child) => {
      const [into, out] = tokensOf(child);
      return [totals[0] + into, totals[1] + out];
    },
    [Math.max(0, finite(step.tokensIn) ?? 0), Math.max(0, finite(step.tokensOut) ?? 0)],
  );
}

function costOf(step: CostStep): number {
  return (
    (finite(step.cost) ?? 0) + (step.children ?? []).reduce((sum, child) => sum + costOf(child), 0)
  );
}

function knowsCost(step: CostStep): boolean {
  return finite(step.cost) !== undefined || (step.children ?? []).some(knowsCost);
}

function allOf(step: CostStep): CostStep[] {
  return [step, ...(step.children ?? []).flatMap(allOf)];
}

function descendantsOf(step: CostStep): CostStep[] {
  return (step.children ?? []).flatMap(allOf);
}

function hasRunning(step: CostStep): boolean {
  return step.status === "running" || (step.children ?? []).some(hasRunning);
}

function findStep(steps: readonly CostStep[], id: string): CostStep | undefined {
  for (const step of steps) {
    if (step.id === id) return step;
    const hit = step.children ? findStep(step.children, id) : undefined;
    if (hit) return hit;
  }
  return undefined;
}

function autosize(node: HTMLParagraphElement | null): void {
  if (!node) return;
  if (node.scrollHeight > node.clientHeight + 1) node.tabIndex = 0;
  else node.removeAttribute("tabindex");
}

function SparkIcon() {
  return h("svg", { width: 14, height: 14, viewBox: "0 0 14 14", "aria-hidden": "true" }, [
    h("path", {
      d: "M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z",
      fill: "currentColor",
    }),
    h("circle", { cx: 11.6, cy: 11.4, r: 1.1, fill: "currentColor", opacity: 0.55 }),
  ]);
}

function ChevronGlyph() {
  return h(
    "svg",
    { width: 12, height: 12, viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": 1.8,
      }),
    ],
  );
}

function SpinnerGlyph() {
  return h(
    "svg",
    {
      class: "ui-cwfc__spin",
      width: 12,
      height: 12,
      viewBox: "0 0 24 24",
      fill: "none",
      "aria-hidden": "true",
    },
    [
      h("circle", {
        cx: 12,
        cy: 12,
        r: 8.5,
        stroke: "currentColor",
        "stroke-opacity": "0.25",
        "stroke-width": 2.5,
      }),
      h("path", {
        d: "M12 3.5A8.5 8.5 0 0 1 20.5 12",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-width": 2.5,
      }),
    ],
  );
}

function WarningGlyph() {
  return h(
    "svg",
    { width: 12, height: 12, viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": 2,
      }),
      h("path", {
        d: "M12 9V13",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": 2.2,
      }),
      h("path", {
        d: "M12 16.8V17",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": 2.6,
      }),
    ],
  );
}

export const CostWaterfall = defineComponent({
  name: "CostWaterfall",
  inheritAttrs: false,
  props: {
    steps: { type: Array as PropType<CostStep[]>, required: true },
    task: { type: String, default: undefined },
    status: { type: String as PropType<CostStepStatus>, default: undefined },
    mode: { type: String as PropType<CostMode>, default: undefined },
    defaultMode: { type: String as PropType<CostMode>, default: "cost" },
    onModeChange: {
      type: Function as PropType<(mode: CostMode) => void>,
      default: undefined,
    },
    collapsed: { type: Array as PropType<string[]>, default: undefined },
    defaultCollapsed: { type: Array as PropType<string[]>, default: () => NO_IDS },
    onCollapsedChange: {
      type: Function as PropType<(collapsed: string[]) => void>,
      default: undefined,
    },
    openId: { type: String as PropType<string | null>, default: undefined },
    defaultOpenId: { type: String as PropType<string | null>, default: null },
    onOpenChange: {
      type: Function as PropType<(id: string | null, step?: CostStep) => void>,
      default: undefined,
    },
    maxHeight: { type: Number, default: undefined },
    renderCost: {
      type: Function as PropType<(amount: number) => string>,
      default: dollars,
    },
    title: { type: String, default: "Run cost" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const rootRef = shallowRef<HTMLElement | null>(null);
    const layerRef = shallowRef<HTMLElement | null>(null);
    const nodes = new Map<string, HTMLElement>();
    let shownRange = 0;
    let firstRange = true;
    let rangeFrame = 0;
    let shownMode = props.mode ?? props.defaultMode;
    let firstSwitch = true;
    let previousOpen: string | null = null;
    let pendingFocus: string | null = null;

    const trackW = shallowRef(0);
    const switching = shallowRef(false);
    const closing = shallowRef<string | null>(null);
    const focusId = shallowRef<string | undefined>(undefined);
    const delayBook = shallowRef<{ seeded: boolean; values: Map<string, number> }>({
      seeded: false,
      values: new Map(),
    });

    const allSteps = computed(() => props.steps.flatMap(allOf));

    const openPayload = (next: string | null) => {
      props.onOpenChange?.(next, next === null ? undefined : findStep(props.steps, next));
    };

    const [metric, setMetric] = useChange<CostMode>(
      () => props.mode,
      props.defaultMode,
      (next) => props.onModeChange?.(next),
    );
    const [closedList, setClosed] = useChange<string[]>(
      () => props.collapsed,
      props.defaultCollapsed,
      (next) => props.onCollapsedChange?.(next),
    );
    const [open, setOpen] = useChange<string | null>(
      () => props.openId,
      props.defaultOpenId,
      openPayload,
    );
    const folded = computed(() => new Set(closedList()));

    const rowsData = computed(() => {
      const list: Row[] = [];
      let end = 0;
      let max = 0;
      const walk = (
        step: CostStep,
        depth: number,
        parentId: string | undefined,
        hidden: boolean,
      ) => {
        const row: Row = {
          step,
          depth,
          parentId,
          hidden,
          start: end,
          size: 0,
          split: 0,
          credit: false,
        };
        list.push(row);
        end += ownValue(step, metric());
        max = Math.max(max, end);
        const childHidden = hidden || folded.value.has(step.id);
        for (const child of step.children ?? []) walk(child, depth + 1, step.id, childHidden);
        row.credit = end < row.start;
        row.size = Math.abs(end - row.start);
        row.start = Math.max(0, Math.min(row.start, end));
        const [into, out] = tokensOf(step);
        row.split = metric() === "tokens" && into + out > 0 ? out / (into + out) : 0;
      };
      for (const step of props.steps) walk(step, 0, undefined, false);
      return { rows: list, reach: max };
    });

    const axis = computed(() =>
      niceCeil(Math.max(metric() === "cost" ? 0.1 : 10_000, rowsData.value.reach * 1.08)),
    );
    const tickCount = computed(() =>
      Math.min(6, Math.max(2, Math.round((trackW.value || 400) / 90))),
    );
    const tickGap = computed(() => tickStep(axis.value, tickCount.value));
    const ticks = computed(() => {
      const out: number[] = [];
      for (let value = 0; value < axis.value - tickGap.value * 0.01; value += tickGap.value) {
        out.push(Number(value.toPrecision(6)));
      }
      return out;
    });

    const visible = computed(() => rowsData.value.rows.filter((row) => !row.hidden));

    const activeId = computed(() => {
      let id = focusId.value;
      let row =
        id === undefined ? undefined : rowsData.value.rows.find((entry) => entry.step.id === id);
      while (row?.hidden) {
        id = row.parentId;
        row =
          id === undefined ? undefined : rowsData.value.rows.find((entry) => entry.step.id === id);
      }
      if (!visible.value.some((entry) => entry.step.id === id)) id = visible.value[0]?.step.id;
      return id;
    });

    const anyRunning = computed(() => allSteps.value.some((entry) => entry.status === "running"));
    const runState = computed(
      () =>
        props.status ??
        (anyRunning.value
          ? "running"
          : allSteps.value.some((entry) => entry.status === "failed") &&
              props.steps.at(-1)?.status === "failed"
            ? "failed"
            : "done"),
    );

    const totals = computed(() => {
      let tokensIn = 0;
      let tokensOut = 0;
      for (const entry of props.steps) {
        const [into, out] = tokensOf(entry);
        tokensIn += into;
        tokensOut += out;
      }
      return {
        tokensIn,
        tokensOut,
        totalCost: props.steps.reduce((sum, entry) => sum + costOf(entry), 0),
      };
    });

    const priced = computed(() =>
      allSteps.value.filter((entry) => entry.kind !== "agent" && (finite(entry.cost) ?? 0) > 0),
    );
    const expensive = computed(() =>
      priced.value.length
        ? priced.value.reduce((best, entry) =>
            (finite(entry.cost) ?? 0) > (finite(best.cost) ?? 0) ? entry : best,
          )
        : undefined,
    );
    const marksBest = computed(() => priced.value.length > 1);

    const delays = computed(() => {
      const book = delayBook.value;
      const out = new Map<string, number>();
      let fresh = 0;
      for (const row of rowsData.value.rows) {
        const known = book.values.get(row.step.id);
        if (known !== undefined) out.set(row.step.id, known);
        else {
          out.set(
            row.step.id,
            Math.min(
              ROW_DELAY_MAX_MS,
              (book.seeded ? 0 : ROW_DELAY_BASE_MS) + fresh * ROW_DELAY_MS,
            ),
          );
          fresh += 1;
        }
      }
      return out;
    });

    onMounted(() => {
      const layer = layerRef.value;
      if (!layer) return;
      const observer = new ResizeObserver(() => {
        trackW.value = layer.offsetWidth;
      });
      observer.observe(layer);
      trackW.value = layer.offsetWidth;
      onScopeDispose(() => observer.disconnect());
    });

    // The axis glides to its next round value; bars and ticks rescale with the variable.
    watch(
      [axis, metric],
      (_value, _old, onCleanup) => {
        const host = rootRef.value;
        if (!host) return;
        const apply = (value: number) => host.style.setProperty("--ui-cwfc-range", String(value));
        cancelAnimationFrame(rangeFrame);
        const changed = shownMode !== metric();
        shownMode = metric();
        if (firstRange || changed || reduceMotion()) {
          firstRange = false;
          shownRange = axis.value;
          apply(axis.value);
          return;
        }
        const from = shownRange;
        if (from === axis.value) return;
        const started = performance.now();
        const frame = () => {
          const progress = Math.min(1, (performance.now() - started) / RANGE_GLIDE_MS);
          const value = from + (axis.value - from) * easeOutCubic(progress);
          shownRange = progress < 1 ? value : axis.value;
          apply(value);
          if (progress < 1) rangeFrame = requestAnimationFrame(frame);
        };
        rangeFrame = requestAnimationFrame(frame);
        onCleanup(() => cancelAnimationFrame(rangeFrame));
      },
      { immediate: true, flush: "post" },
    );
    // `immediate` runs during setup, before the root exists; paint the seeded axis once mounted.
    onMounted(() => {
      const host = rootRef.value;
      if (!host || !firstRange) return;
      firstRange = false;
      shownRange = axis.value;
      host.style.setProperty("--ui-cwfc-range", String(axis.value));
    });
    onScopeDispose(() => cancelAnimationFrame(rangeFrame));

    watch(
      metric,
      (_value, _old, onCleanup) => {
        if (firstSwitch || reduceMotion()) {
          firstSwitch = false;
          return;
        }
        switching.value = true;
        const timer = window.setTimeout(() => {
          switching.value = false;
        }, SWITCH_MS);
        onCleanup(() => window.clearTimeout(timer));
      },
      { immediate: true, flush: "pre" },
    );

    // New rows keep their entry delay; later arrivals rise at once.
    watch(
      () => rowsData.value.rows,
      () => {
        const alive = new Set(rowsData.value.rows.map((row) => row.step.id));
        const previous = delayBook.value;
        const values = new Map(previous.values);
        let changed = false;
        for (const id of values.keys()) {
          if (!alive.has(id)) {
            values.delete(id);
            changed = true;
          }
        }
        let added = 0;
        for (const row of rowsData.value.rows) {
          if (values.has(row.step.id)) continue;
          values.set(
            row.step.id,
            Math.min(
              ROW_DELAY_MAX_MS,
              (previous.seeded ? 0 : ROW_DELAY_BASE_MS) + added * ROW_DELAY_MS,
            ),
          );
          added += 1;
          changed = true;
        }
        if (!changed && previous.seeded) return;
        delayBook.value = { seeded: true, values };
      },
      { flush: "pre", immediate: true },
    );

    // A closed window keeps its last frame for the fade, then unmounts.
    watch(
      open,
      (_value, _old, onCleanup) => {
        const before = previousOpen;
        previousOpen = open();
        if (before && before !== open() && !reduceMotion()) {
          closing.value = before;
          const timer = window.setTimeout(() => {
            closing.value = null;
          }, CLOSE_MS);
          onCleanup(() => window.clearTimeout(timer));
        }
      },
      { flush: "pre" },
    );

    onUpdated(() => {
      const id = pendingFocus;
      if (!id) return;
      pendingFocus = null;
      const node = nodes.get(id);
      node?.focus({ preventScroll: true });
      node?.scrollIntoView({ block: "nearest", behavior: reduceMotion() ? "auto" : "smooth" });
    });

    const moveTo = (id: string | undefined) => {
      if (!id) return;
      focusId.value = id;
      nodes.get(id)?.focus();
    };

    const toggleFold = (id: string) => {
      setClosed(
        folded.value.has(id) ? closedList().filter((item) => item !== id) : [...closedList(), id],
      );
    };

    const toggleOpen = (id: string) => {
      focusId.value = id;
      setOpen(open() === id ? null : id);
    };

    const revealExpensive = (id: string) => {
      const chain: string[] = [];
      let row = rowsData.value.rows.find((entry) => entry.step.id === id);
      while (row?.parentId) {
        chain.push(row.parentId);
        row = rowsData.value.rows.find((entry) => entry.step.id === row?.parentId);
      }
      const foldedChain = chain.filter((item) => closedList().includes(item));
      if (foldedChain.length > 0) {
        setClosed(closedList().filter((item) => !foldedChain.includes(item)));
      }
      focusId.value = id;
      setOpen(id);
      pendingFocus = id;
    };

    const onRowKeyDown = (event: KeyboardEvent, row: Row) => {
      if (event.target !== event.currentTarget) return;
      const list = visible.value;
      const index = list.indexOf(row);
      if (index < 0) return;
      const hasChildren = (row.step.children ?? []).length > 0;
      const isFolded = folded.value.has(row.step.id);
      const actions: Record<string, () => void> = {
        ArrowDown: () => moveTo(list[index + 1]?.step.id),
        ArrowUp: () => moveTo(list[index - 1]?.step.id),
        Home: () => moveTo(list[0]?.step.id),
        End: () => moveTo(list.at(-1)?.step.id),
        ArrowRight: () => {
          if (hasChildren && isFolded) toggleFold(row.step.id);
          else if (hasChildren) moveTo(list[index + 1]?.step.id);
        },
        ArrowLeft: () => {
          if (hasChildren && !isFolded) toggleFold(row.step.id);
          else moveTo(row.parentId);
        },
        Enter: () => toggleOpen(row.step.id),
        " ": () => toggleOpen(row.step.id),
        Escape: () => {
          if (open() !== null) setOpen(null);
        },
      };
      const action = actions[event.key];
      if (!action) return;
      event.preventDefault();
      action();
    };

    const closeDetails = (id: string) => {
      setOpen(null);
      nodes.get(id)?.focus();
    };

    const labelOf = (row: Row): string => {
      const stepValue = row.step;
      const [into, out] = tokensOf(stepValue);
      const cost = knowsCost(stepValue) ? costOf(stepValue) : undefined;
      const duration = finite(stepValue.duration);
      return [
        stepValue.name,
        KIND_WORD[stepValue.kind],
        STATUS_WORD[stepValue.status],
        cost === undefined ? "" : props.renderCost(cost),
        into + out > 0 ? `${countUp(into + out)} tokens` : "",
        duration === undefined ? "" : clockLabel(duration),
        marksBest.value && expensive.value?.id === stepValue.id ? "most expensive" : "",
      ]
        .filter(Boolean)
        .join(", ");
    };

    const axisLabel = (value: number): string => {
      if (value === 0) return metric() === "cost" ? props.renderCost(0) : "0";
      return metric() === "cost" ? props.renderCost(value) : countUp(value);
    };

    const detailsOf = (row: Row, closingFrame: boolean) => {
      const stepValue = row.step;
      const [inLabel, outLabel] = LABELS[stepValue.kind];
      const mono = stepValue.kind === "tool" ? "" : undefined;
      return h(
        "div",
        {
          class: "ui-cwfc__detail",
          "data-closing": closingFrame ? "" : undefined,
          role: "region",
          "aria-label": `${stepValue.name} details`,
          onKeydown: (event: KeyboardEvent) => {
            if (event.key !== "Escape") return;
            event.stopPropagation();
            closeDetails(stepValue.id);
          },
        },
        [
          h(
            "div",
            {
              class: "ui-cwfc__detail-in",
              style: { "--ui-cwfc-level": row.depth } as Style,
            },
            [
              row.depth > 0 ? h("span", { class: "ui-cwfc__guides", "aria-hidden": "true" }) : null,
              stepValue.error
                ? h("p", { class: "ui-cwfc__error" }, [
                    WarningGlyph(),
                    h("span", { dir: "auto" }, stepValue.error),
                  ])
                : null,
              h("div", { class: "ui-cwfc__io" }, [
                h("div", {}, [
                  h("span", {}, inLabel),
                  h(
                    "p",
                    {
                      dir: "auto",
                      "data-mono": mono,
                      ref: (node: unknown) => autosize(node as HTMLParagraphElement | null),
                    },
                    stepValue.input ?? "–",
                  ),
                ]),
                h("div", {}, [
                  h("span", {}, outLabel),
                  h(
                    "p",
                    {
                      dir: "auto",
                      "data-mono": mono,
                      "data-live": stepValue.status === "running" ? "" : undefined,
                      ref: (node: unknown) => autosize(node as HTMLParagraphElement | null),
                    },
                    stepValue.output ??
                      (stepValue.status === "running" ? RUNNING_HINT[stepValue.kind] : "–"),
                  ),
                ]),
              ]),
            ],
          ),
        ],
      );
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const currentMetric = metric();
      const runStateValue = runState.value;
      const totalsValue = totals.value;
      const currentRows = rowsData.value.rows;
      const maxHeightStyle = props.maxHeight ? { maxHeight: `${props.maxHeight}px` } : undefined;

      const headChildren: VNodeChild[] = [
        h("span", { class: "ui-cwfc__spark" }, [SparkIcon()]),
        h("span", { class: "ui-cwfc__heading" }, props.title),
        props.task
          ? h("span", { class: "ui-cwfc__task", dir: "auto", title: props.task }, props.task)
          : null,
        h(
          "span",
          { class: "ui-cwfc__switch", role: "group", "aria-label": "Measure by" },
          (["cost", "tokens"] as const).map((value) =>
            h(
              Button,
              {
                unstyled: true,
                key: value,
                type: "button",
                "aria-pressed": currentMetric === value,
                onClick: () => {
                  if (value === currentMetric) return;
                  setMetric(value);
                },
              },
              [value === "cost" ? "Cost" : "Tokens"],
            ),
          ),
        ),
        h("span", { class: "ui-cwfc__pill", "data-status": runStateValue, "aria-live": "polite" }, [
          runStateValue === "running"
            ? h("span", { class: "ui-cwfc__pulse", "aria-hidden": "true" })
            : null,
          runStateValue === "running" ? "Live" : STATUS_WORD[runStateValue],
        ]),
      ];

      const statsChildren: VNodeChild[] = [
        h("div", { class: "ui-cwfc__stat" }, [
          h("dt", {}, "Total cost"),
          h("dd", {}, [
            h(
              "span",
              {
                class: "ui-cwfc__amount",
                "data-live": anyRunning.value ? "" : undefined,
              },
              props.renderCost(totalsValue.totalCost),
            ),
          ]),
        ]),
        h("div", { class: "ui-cwfc__stat" }, [
          h("dt", {}, "Total tokens"),
          h("dd", {}, [
            h(
              "span",
              {
                class: "ui-cwfc__amount",
                "data-live": anyRunning.value ? "" : undefined,
              },
              countUp(totalsValue.tokensIn + totalsValue.tokensOut),
            ),
            h(
              "span",
              { class: "ui-cwfc__sub" },
              `${countUp(totalsValue.tokensIn)} in · ${countUp(totalsValue.tokensOut)} out`,
            ),
          ]),
        ]),
        h("div", { class: "ui-cwfc__stat" }, [
          h("dt", {}, "Most expensive"),
          h("dd", {}, [
            expensive.value
              ? h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-cwfc__top",
                    onClick: () => revealExpensive(expensive.value!.id),
                  },
                  [
                    h(
                      "span",
                      {
                        class: "ui-cwfc__top-name",
                        dir: "auto",
                        title: expensive.value.name,
                      },
                      expensive.value.name,
                    ),
                    h(
                      "span",
                      { class: "ui-cwfc__sub" },
                      props.renderCost(finite(expensive.value.cost) ?? 0),
                    ),
                  ],
                )
              : h("span", { class: "ui-cwfc__sub" }, "–"),
          ]),
        ]),
      ];

      const rowChildren: VNodeChild[] = currentRows.map((row) => {
        const item = row.step;
        const hasChildren = (item.children ?? []).length > 0;
        const isFolded = hasChildren && folded.value.has(item.id);
        const isOpen = open() === item.id;
        const closingFrame = closing.value === item.id && !isOpen;
        const [into, out] = tokensOf(item);
        const cost = knowsCost(item) ? costOf(item) : undefined;
        const duration = finite(item.duration);
        const running = item.status === "running";
        const subtreeRunning = hasRunning(item);
        const hiddenCount = isFolded ? descendantsOf(item).length : 0;
        const numeric = {
          "--s": row.start,
          "--d": row.size,
          "--split": row.split,
        };
        const nameChildren: VNodeChild[] = [];
        if (row.depth > 0) {
          nameChildren.push(
            h("span", {
              class: "ui-cwfc__guides",
              style: {
                width: `calc(min(${row.depth}, var(--ui-cwfc-depth)) * var(--ui-cwfc-indent))`,
              },
              "aria-hidden": "true",
            }),
          );
        }
        nameChildren.push(
          h(
            "span",
            {
              class: "ui-cwfc__chev",
              "data-leaf": hasChildren ? undefined : "",
              "aria-hidden": "true",
              onClick: (event: MouseEvent) => {
                if (!hasChildren) return;
                event.stopPropagation();
                focusId.value = item.id;
                toggleFold(item.id);
              },
            },
            [hasChildren ? ChevronGlyph() : null],
          ),
          h("span", { class: "ui-cwfc__icon" }, [
            item.icon ?? h("span", { class: "ui-cwfc__swatch" }),
          ]),
          h(
            "span",
            {
              class: "ui-cwfc__label",
              title: `${item.name}${
                (item.model ?? item.detail) ? ` · ${item.model ?? item.detail}` : ""
              }`,
            },
            [
              h("span", { class: "ui-cwfc__title", dir: "auto" }, item.name),
              (item.model ?? item.detail)
                ? h("span", { class: "ui-cwfc__model", dir: "auto" }, item.model ?? item.detail)
                : null,
            ],
          ),
          hiddenCount > 0 ? h("span", { class: "ui-cwfc__more" }, `+${hiddenCount}`) : null,
          marksBest.value && expensive.value?.id === item.id
            ? h("span", { class: "ui-cwfc__flag" }, "Top")
            : null,
          running && !hasChildren
            ? h("span", { class: "ui-cwfc__state", "data-status": "running" }, [SpinnerGlyph()])
            : null,
          item.status === "failed"
            ? h("span", { class: "ui-cwfc__state", "data-status": "failed" }, [WarningGlyph()])
            : null,
        );

        const cellsChildren: VNodeChild[] = [
          h("span", { class: "ui-cwfc__num", "data-col": "in" }, [
            h(
              "span",
              {
                class: "ui-cwfc__amount",
                "data-live": subtreeRunning && into > 0 ? "" : undefined,
              },
              into > 0 ? countUp(into) : "–",
            ),
          ]),
          h("span", { class: "ui-cwfc__num", "data-col": "out" }, [
            h(
              "span",
              {
                class: "ui-cwfc__amount",
                "data-live": subtreeRunning && out > 0 ? "" : undefined,
              },
              out > 0 ? countUp(out) : "–",
            ),
          ]),
          h("span", { class: "ui-cwfc__num", "data-col": "cost" }, [
            h(
              "span",
              {
                class: "ui-cwfc__amount",
                "data-live": subtreeRunning && cost !== undefined ? "" : undefined,
              },
              cost === undefined ? "–" : props.renderCost(cost),
            ),
          ]),
          h("span", { class: "ui-cwfc__num", "data-col": "tok" }, [
            h(
              "span",
              {
                class: "ui-cwfc__amount",
                "data-live": subtreeRunning && into + out > 0 ? "" : undefined,
              },
              into + out > 0 ? countUp(into + out) : "–",
            ),
          ]),
          h("span", { class: "ui-cwfc__num", "data-col": "time" }, [
            h(
              "span",
              {
                class: "ui-cwfc__amount",
                "data-live": subtreeRunning && duration !== undefined ? "" : undefined,
              },
              duration === undefined ? "–" : clockLabel(duration),
            ),
          ]),
        ];

        return h(
          "div",
          {
            key: item.id,
            class: "ui-cwfc__item",
            "data-hidden": row.hidden ? "" : undefined,
            style: {
              "--ui-cwfc-delay": `${delays.value.get(item.id) ?? 0}ms`,
            } as Style,
          },
          [
            h("div", { class: "ui-cwfc__clip" }, [
              h(
                "div",
                {
                  ref: (element: unknown) => {
                    const div = element as HTMLElement | null;
                    if (div) nodes.set(item.id, div);
                    else nodes.delete(item.id);
                  },
                  class: "ui-cwfc__row",
                  role: "treeitem",
                  "aria-level": row.depth + 1,
                  "aria-expanded": hasChildren ? !isFolded : undefined,
                  "aria-selected": isOpen,
                  "aria-hidden": row.hidden || undefined,
                  "aria-label": labelOf(row),
                  tabindex: !row.hidden && activeId.value === item.id ? 0 : -1,
                  "data-kind": item.kind,
                  "data-status": item.status,
                  "data-parent": hasChildren ? "" : undefined,
                  "data-folded": isFolded ? "" : undefined,
                  "data-open": isOpen ? "" : undefined,
                  style: numeric as Style,
                  onClick: () => {
                    focusId.value = item.id;
                    setOpen(isOpen ? null : item.id);
                  },
                  onFocus: (event: FocusEvent) => {
                    if (event.target === event.currentTarget) focusId.value = item.id;
                  },
                  onKeydown: (event: KeyboardEvent) => onRowKeyDown(event, row),
                },
                [
                  h("div", { class: "ui-cwfc__name" }, nameChildren),
                  h("div", { class: "ui-cwfc__track" }, [
                    h(
                      "span",
                      {
                        class: "ui-cwfc__bar",
                        "data-kind": item.kind,
                        "data-status": subtreeRunning ? "running" : item.status,
                        "data-credit": row.credit ? "" : undefined,
                      },
                      [h("span", { class: "ui-cwfc__out" })],
                    ),
                  ]),
                  ...cellsChildren,
                ],
              ),
              !row.hidden && (isOpen || closingFrame) ? detailsOf(row, closingFrame) : null,
            ]),
          ],
        );
      });

      return h(
        "div",
        {
          ref: rootRef,
          ...rest,
          class: cn("ui-cwfc", props.className, attrClass as string | undefined) || undefined,
          "data-mode": currentMetric,
          "data-switching": switching.value ? "" : undefined,
        },
        [
          h("header", { class: "ui-cwfc__head" }, headChildren),
          h("dl", { class: "ui-cwfc__stats" }, statsChildren),
          h("div", { class: "ui-cwfc__body" }, [
            h(
              "div",
              { ref: layerRef, class: "ui-cwfc__layer", "aria-hidden": "true" },
              ticks.value.map((value) =>
                h(
                  "span",
                  {
                    key: `${currentMetric}:${value}`,
                    class: "ui-cwfc__tick",
                    "data-zero": value === 0 ? "" : undefined,
                    style: { "--v": value } as Style,
                  },
                  [h("span", {}, axisLabel(value))],
                ),
              ),
            ),
            h("div", { class: "ui-cwfc__cols", "aria-hidden": "true" }, [
              h("span", {}, "Step"),
              h("span"),
              h("span", { "data-col": "in" }, "In"),
              h("span", { "data-col": "out" }, "Out"),
              h("span", { "data-col": "cost" }, "Cost"),
              h("span", { "data-col": "tok" }, "Tokens"),
              h("span", { "data-col": "time" }, "Time"),
            ]),
            currentRows.length === 0
              ? h(
                  "p",
                  { class: "ui-cwfc__empty" },
                  runStateValue === "running"
                    ? "Waiting for the first step…"
                    : "No steps in this run",
                )
              : null,
            h(
              "div",
              {
                class: "ui-cwfc__rows",
                role: "tree",
                "aria-label": props.title,
                hidden: currentRows.length === 0,
                "data-scroll": props.maxHeight ? "" : undefined,
                style: maxHeightStyle,
              },
              rowChildren,
            ),
          ]),
        ],
      );
    };
  },
});
