import {
  computed,
  defineComponent,
  h,
  onMounted,
  onScopeDispose,
  shallowRef,
  useId,
  watch,
  type PropType,
  type VNodeChild,
} from "vue";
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

function Glyph(file: string) {
  const type = typeOf(file);
  const body = [];
  if (type === "folder") {
    body.push(
      h("path", {
        d: "M1.4 3.1c0-.72.58-1.3 1.3-1.3h1.72c.38 0 .73.19.94.5l.6.9h3.34c.72 0 1.3.58 1.3 1.3V6H1.4Z",
        fill: "currentColor",
      }),
      h("path", {
        d: "M1 6.95C.86 6.3 1.36 5.7 2.02 5.7h7.96c.66 0 1.16.6 1.02 1.25l-.5 2.4a1.3 1.3 0 0 1-1.27 1.05H2.77A1.3 1.3 0 0 1 1.5 9.35Z",
        fill: "currentColor",
        opacity: "0.45",
      }),
    );
  } else {
    body.push(
      h("path", {
        d: "M3.3 1h3.9L10 3.8v6.4c0 .72-.58 1.3-1.3 1.3H3.3c-.72 0-1.3-.58-1.3-1.3V2.3C2 1.58 2.58 1 3.3 1Z",
        fill: "currentColor",
        opacity: "0.45",
      }),
      h("path", { d: "M7.2 1v1.8c0 .55.45 1 1 1H10Z", fill: "currentColor" }),
    );
    if (type === "sheet") {
      body.push(
        h("rect", { x: 3.4, y: 5.6, width: 2.3, height: 1.6, rx: 0.4, fill: "currentColor" }),
        h("rect", { x: 6.3, y: 5.6, width: 2.3, height: 1.6, rx: 0.4, fill: "currentColor" }),
        h("rect", { x: 3.4, y: 7.8, width: 2.3, height: 1.6, rx: 0.4, fill: "currentColor" }),
        h("rect", { x: 6.3, y: 7.8, width: 2.3, height: 1.6, rx: 0.4, fill: "currentColor" }),
      );
    } else {
      body.push(
        h("path", {
          d: "M4 6.6h4M4 8.6h2.6",
          stroke: "currentColor",
          "stroke-width": 1.1,
          "stroke-linecap": "round",
        }),
      );
    }
  }
  return h(
    "svg",
    {
      class: "ui-dtlc__glyph",
      "data-type": type,
      width: 14,
      height: 14,
      viewBox: "0 0 12 12",
      fill: "none",
      "aria-hidden": "true",
    },
    body,
  );
}

export const DiffTimeline = defineComponent({
  name: "DiffTimeline",
  inheritAttrs: false,
  props: {
    agent: { type: Object as PropType<{ id: string; name: string }>, required: true },
    context: { type: String, default: undefined },
    edits: { type: Array as PropType<DiffEdit[]>, required: true },
    elapsed: { type: Number, default: undefined },
    live: { type: Boolean, default: false },
    duration: { type: Number, default: undefined },
    maxRows: { type: Number, default: 7 },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
    const chartRef = shallowRef<HTMLElement | null>(null);
    const scrollRef = shallowRef<HTMLElement | null>(null);
    const size = shallowRef({ w: 0, h: 0 });
    const hoverIndex = shallowRef<number | null>(null);
    const hoverFile = shallowRef<string | null>(null);

    const sorted = computed(() => props.edits.toSorted((left, right) => left.at - right.at));
    const lastAt = computed(() =>
      sorted.value.length > 0 ? sorted.value[sorted.value.length - 1]!.at : 0,
    );
    const cutoff = computed(() => props.elapsed ?? lastAt.value);
    const visible = computed(() => sorted.value.filter((edit) => edit.at <= cutoff.value));
    const span = computed(
      () => props.duration ?? Math.max(60, Math.ceil((lastAt.value * 1.04 + 1) / 60) * 60),
    );
    const ramp = computed(() => span.value * 0.03);

    const scale = computed(() => {
      let added = 0;
      let removed = 0;
      for (const edit of sorted.value) {
        added += edit.added;
        removed += edit.removed;
      }
      return scaleOf(Math.max(added, removed));
    });
    const top = computed(() => scale.value.step * scale.value.rows);
    const scaleValues = computed(() =>
      Array.from({ length: scale.value.rows + 1 }, (_, index) => scale.value.rows - index),
    );

    const fileOrder = computed(() => [...new Set(sorted.value.map((edit) => edit.file))]);
    const filePeak = computed(() => {
      const totals = new Map<string, number>();
      for (const edit of sorted.value) {
        totals.set(edit.file, (totals.get(edit.file) ?? 0) + edit.added + edit.removed);
      }
      return Math.max(1, ...totals.values());
    });

    const counts = computed(() => {
      const totals = new Map<string, [number, number]>();
      for (const edit of sorted.value) {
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

    const totals = computed(() => {
      let added = 0;
      let removed = 0;
      for (const edit of visible.value) {
        added += edit.added;
        removed += edit.removed;
      }
      return {
        added,
        removed,
        files: new Set(visible.value.map((edit) => edit.file)).size,
      };
    });

    const endTime = computed(() => clamp(cutoff.value, 0, span.value));
    const endX = computed(() =>
      size.value.w > 0 ? (endTime.value / span.value) * size.value.w : 0,
    );
    const paths = computed(() =>
      chartPaths({
        edits: visible.value,
        end: endTime.value,
        endX: endX.value,
        ramp: ramp.value,
        height: size.value.h,
        top: top.value,
      }),
    );
    const finalPoint = computed(() => accumulation(visible.value, endTime.value, ramp.value));

    const active = computed(() =>
      hoverIndex.value !== null && hoverIndex.value < visible.value.length
        ? hoverIndex.value
        : null,
    );
    const activeEdit = computed(() =>
      active.value === null ? null : (visible.value[active.value] ?? null),
    );
    const activeAt = computed(() =>
      activeEdit.value ? Math.min(activeEdit.value.at + ramp.value, endTime.value) : 0,
    );
    const activePoint = computed(() =>
      activeEdit.value ? accumulation(visible.value, activeAt.value, ramp.value) : null,
    );
    const activeX = computed(() =>
      activeEdit.value ? (activeAt.value / span.value) * size.value.w : 0,
    );
    const tipLeft = computed(() =>
      activeEdit.value
        ? clamp(
            activeX.value > size.value.w / 2 ? activeX.value - 14 - TIP_WIDTH : activeX.value + 14,
            -36,
            Math.max(-36, size.value.w - TIP_WIDTH),
          )
        : 0,
    );

    const liveEdit = computed(() =>
      props.live ? visible.value[visible.value.length - 1] : undefined,
    );
    const currentFile = computed(() =>
      liveEdit.value ? fileOrder.value.indexOf(liveEdit.value.file) : -1,
    );
    const currentPath = computed(() => (liveEdit.value ? splitPath(liveEdit.value.file) : null));

    const ticks = computed(() => {
      const step = tickStep(span.value);
      return Array.from({ length: Math.floor(span.value / step) + 1 }, (_, index) => index * step);
    });

    const net = computed(() => totals.value.added - totals.value.removed);
    const rows = computed(() => Math.max(1, Math.min(fileOrder.value.length, props.maxRows)));
    const more = computed(() => fileOrder.value.length > props.maxRows);
    const mark = computed(() => markBits(props.agent.id));

    onMounted(() => {
      const node = chartRef.value;
      if (!node) return;
      const measure = () => {
        size.value = { w: node.clientWidth, h: node.clientHeight };
      };
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(node);
      onScopeDispose(() => observer.disconnect());
    });

    watch(
      currentFile,
      () => {
        const node = scrollRef.value;
        if (!node || currentFile.value < 0 || node.scrollHeight <= node.clientHeight) return;
        const rowHeight = node.querySelector("li")?.offsetHeight ?? 30;
        const rowTop = currentFile.value * rowHeight;
        if (rowTop < node.scrollTop || rowTop + rowHeight > node.scrollTop + node.clientHeight) {
          const reduced = globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches;
          node.scrollTo({
            top: rowTop - node.clientHeight / 2 + rowHeight / 2,
            behavior: reduced ? "auto" : "smooth",
          });
        }
      },
      { flush: "post" },
    );

    const nearest = (clientX: number, rect: DOMRect): number | null => {
      if (visible.value.length === 0) return null;
      const time = ((clientX - rect.left) / rect.width) * span.value;
      let best = 0;
      let distance = Number.POSITIVE_INFINITY;
      visible.value.forEach((edit, index) => {
        const gap = Math.abs(edit.at - time);
        if (gap < distance) {
          distance = gap;
          best = index;
        }
      });
      return best;
    };

    const point = (event: PointerEvent) => {
      const rect = chartRef.value?.getBoundingClientRect();
      if (rect) hoverIndex.value = nearest(event.clientX, rect);
    };

    const key = (event: KeyboardEvent) => {
      if (visible.value.length === 0 && event.key !== "Escape") return;
      const total = visible.value.length;
      const from = active.value ?? total;
      const next =
        event.key === "ArrowRight"
          ? Math.min(total - 1, active.value === null ? total - 1 : from + 1)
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
        hoverIndex.value = next;
      }
    };

    const focus = (event: FocusEvent) => {
      if (
        (event.currentTarget as HTMLElement).matches(":focus-visible") &&
        visible.value.length > 0
      ) {
        hoverIndex.value = visible.value.length - 1;
      }
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const currentVisible = visible.value;
      const currentActive = activeEdit.value;
      const currentActivePoint = activePoint.value;
      const totalsValue = totals.value;
      const scaleValue = scale.value;
      const sizeValue = size.value;
      const spanValue = span.value;
      const activeXValue = activeX.value;

      const statusChildren = currentPath.value
        ? [
            h("span", { class: "ui-dtlc__editing" }, "Editing"),
            h("span", { class: "ui-dtlc__dir" }, currentPath.value.dir),
            h("span", { class: "ui-dtlc__file" }, currentPath.value.name),
          ]
        : currentVisible.length > 0
          ? `Done · ${currentVisible.length} ${currentVisible.length === 1 ? "edit" : "edits"} in ${clock(cutoff.value)}`
          : props.live
            ? "Waiting for the first edit…"
            : "No edits";

      const chartChildren: VNodeChild[] = [
        h(
          "svg",
          { class: "ui-dtlc__svg", width: sizeValue.w, height: sizeValue.h, "aria-hidden": "true" },
          [
            h("defs", {}, [
              h("linearGradient", { id: `${uid}-add`, x1: "0", y1: "0", x2: "0", y2: "1" }, [
                h("stop", { offset: "0", class: "ui-dtlc__stop-add" }),
                h("stop", { offset: "1", class: "ui-dtlc__stop-add", stopOpacity: "0" }),
              ]),
              h("linearGradient", { id: `${uid}-del`, x1: "0", y1: "0", x2: "0", y2: "1" }, [
                h("stop", { offset: "0", class: "ui-dtlc__stop-del" }),
                h("stop", { offset: "1", class: "ui-dtlc__stop-del", stopOpacity: "0" }),
              ]),
            ]),
            ...scaleValues.value
              .filter((value) => value > 0)
              .map((value) => {
                const y = Math.round(valueY(value * scaleValue.step, sizeValue.h, top.value)) + 0.5;
                return h("line", {
                  key: value,
                  class: "ui-dtlc__grid",
                  x1: 0,
                  x2: sizeValue.w,
                  y1: y,
                  y2: y,
                });
              }),
            h("line", {
              class: "ui-dtlc__base",
              x1: 0,
              x2: sizeValue.w,
              y1: sizeValue.h - 0.5,
              y2: sizeValue.h - 0.5,
            }),
            h("path", {
              d: areaPath(paths.value.add, endX.value, sizeValue.h),
              fill: `url(#${uid}-add)`,
            }),
            h("path", {
              d: areaPath(paths.value.del, endX.value, sizeValue.h),
              fill: `url(#${uid}-del)`,
            }),
            h("path", { class: "ui-dtlc__line", "data-kind": "net", d: paths.value.net }),
            h("path", { class: "ui-dtlc__line", "data-kind": "del", d: paths.value.del }),
            h("path", { class: "ui-dtlc__line", "data-kind": "add", d: paths.value.add }),
            props.live && currentVisible.length > 0
              ? h("line", {
                  class: "ui-dtlc__now",
                  x1: endX.value,
                  x2: endX.value,
                  y1: 0,
                  y2: sizeValue.h,
                })
              : null,
          ],
        ),
      ];

      if (currentVisible.length > 0 && sizeValue.w > 0 && !currentActive) {
        chartChildren.push(
          h("span", {
            class: "ui-dtlc__dot",
            "data-kind": "net",
            style: {
              left: `${endX.value}px`,
              top: `${valueY(finalPoint.value.a - finalPoint.value.r, sizeValue.h, top.value)}px`,
            },
            "aria-hidden": "true",
          }),
          h("span", {
            class: "ui-dtlc__dot",
            "data-kind": "del",
            "data-glow": props.live ? "" : undefined,
            style: {
              left: `${endX.value}px`,
              top: `${valueY(finalPoint.value.r, sizeValue.h, top.value)}px`,
            },
            "aria-hidden": "true",
          }),
          h("span", {
            class: "ui-dtlc__dot",
            "data-kind": "add",
            "data-glow": props.live ? "" : undefined,
            style: {
              left: `${endX.value}px`,
              top: `${valueY(finalPoint.value.a, sizeValue.h, top.value)}px`,
            },
            "aria-hidden": "true",
          }),
        );
      }
      if (currentVisible.length === 0 && props.live) {
        chartChildren.push(
          h("span", {
            class: "ui-dtlc__dot",
            "data-kind": "wait",
            "data-glow": "",
            style: { left: "0px", top: `${sizeValue.h}px` },
            "aria-hidden": "true",
          }),
        );
      }
      if (hoverFile.value) {
        chartChildren.push(
          ...currentVisible
            .filter((edit) => edit.file === hoverFile.value)
            .map((edit) =>
              h("span", {
                key: `${edit.file}-${edit.at}`,
                class: "ui-dtlc__pin",
                "data-kind": pieceKind(edit),
                style: { left: `${(edit.at / spanValue) * sizeValue.w}px` },
                "aria-hidden": "true",
              }),
            ),
        );
      }
      if (currentActive && currentActivePoint) {
        chartChildren.push(
          h("span", {
            class: "ui-dtlc__dot",
            "data-kind": "del",
            style: {
              left: `${activeXValue}px`,
              top: `${valueY(currentActivePoint.r, sizeValue.h, top.value)}px`,
            },
            "aria-hidden": "true",
          }),
          h("span", {
            class: "ui-dtlc__dot",
            "data-kind": "add",
            style: {
              left: `${activeXValue}px`,
              top: `${valueY(currentActivePoint.a, sizeValue.h, top.value)}px`,
            },
            "aria-hidden": "true",
          }),
        );
      }

      const tipChildren: VNodeChild[] = [];
      if (currentActive && currentActivePoint) {
        const activePath = splitPath(currentActive.file);
        tipChildren.push(
          h("p", { class: "ui-dtlc__tip-head" }, [
            h("span", { class: "ui-dtlc__tip-path" }, [
              h("span", { class: "ui-dtlc__dir" }, activePath.dir),
              h("span", { class: "ui-dtlc__file" }, activePath.name),
            ]),
            h("span", { class: "ui-dtlc__tip-time" }, clock(currentActive.at)),
          ]),
          h("dl", { class: "ui-dtlc__tip-rows" }, [
            h("div", { "data-kind": "add" }, [
              h("dt", {}, "Added"),
              h("dd", {}, [
                h("b", {}, Math.round(currentActivePoint.a).toLocaleString("en-US")),
                h("span", {}, fullCount(currentActive.added, "+")),
              ]),
            ]),
            h("div", { "data-kind": "del" }, [
              h("dt", {}, "Removed"),
              h("dd", {}, [
                h("b", {}, Math.round(currentActivePoint.r).toLocaleString("en-US")),
                h("span", {}, fullCount(currentActive.removed, "−")),
              ]),
            ]),
          ]),
        );
        if (currentActive.added + currentActive.removed === 0) {
          tipChildren.push(h("p", { class: "ui-dtlc__tip-note" }, "Binary file changed"));
        } else if (currentActive.diff && currentActive.diff.length > 0) {
          tipChildren.push(
            h(
              "pre",
              { class: "ui-dtlc__diff", "aria-label": "Changed lines" },
              currentActive.diff
                .slice(0, 4)
                .map((line, index) =>
                  h("code", { key: index, "data-kind": line.kind }, [
                    h(
                      "span",
                      { "aria-hidden": "true" },
                      line.kind === "add" ? "+" : line.kind === "del" ? "−" : " ",
                    ),
                    line.text,
                  ]),
                ),
            ),
          );
        }
      }

      const fileRows: VNodeChild[] = [];
      for (const file of fileOrder.value) {
        const own = currentVisible.filter((edit) => edit.file === file);
        if (own.length === 0) {
          fileRows.push(h("li", { key: file, class: "ui-dtlc__row", "aria-hidden": "true" }));
          continue;
        }
        let added = 0;
        let removed = 0;
        for (const edit of own) {
          added += edit.added;
          removed += edit.removed;
        }
        const { dir, name } = splitPath(file);
        const on = (currentActive && currentActive.file === file) || hoverFile.value === file;
        const barChildren = own.map((edit) => {
          const hit = currentActive === edit ? "" : undefined;
          if (edit.added + edit.removed === 0) {
            return h("i", {
              key: `${edit.file}-${edit.at}`,
              class: "ui-dtlc__piece",
              "data-kind": "bin",
              "data-on": hit,
              style: { flexGrow: 0 },
            });
          }
          return h(
            "span",
            {
              key: `${edit.file}-${edit.at}`,
              class: "ui-dtlc__edit",
              "data-on": hit,
              style: { flexGrow: edit.added + edit.removed },
            },
            [
              edit.added > 0
                ? h("i", {
                    class: "ui-dtlc__piece",
                    "data-kind": "add",
                    style: { flexGrow: edit.added },
                  })
                : null,
              edit.removed > 0
                ? h("i", {
                    class: "ui-dtlc__piece",
                    "data-kind": "del",
                    style: { flexGrow: edit.removed },
                  })
                : null,
            ],
          );
        });
        const countChildren =
          added + removed === 0
            ? [h("span", { class: "ui-dtlc__bin" }, "binary")]
            : [
                h("span", { "data-kind": "add", "data-zero": added ? undefined : "" }, [
                  h("span", { class: "ui-dtlc__full" }, fullCount(added, "+")),
                  h("span", { class: "ui-dtlc__brief" }, briefCount(added, "+")),
                ]),
                h("span", { "data-kind": "del", "data-zero": removed ? undefined : "" }, [
                  h("span", { class: "ui-dtlc__full" }, fullCount(removed, "−")),
                  h("span", { class: "ui-dtlc__brief" }, briefCount(removed, "−")),
                ]),
              ];
        fileRows.push(
          h(
            "li",
            {
              key: file,
              class: "ui-dtlc__row",
              "data-in": "",
              "data-on": on ? "" : undefined,
              "data-now": liveEdit.value?.file === file ? "" : undefined,
              onPointerenter: () => {
                hoverFile.value = file;
              },
              onPointerleave: () => {
                hoverFile.value = null;
              },
            },
            [
              Glyph(file),
              h("span", { class: "ui-dtlc__path", title: file }, [
                h("span", { class: "ui-dtlc__dir" }, dir),
                h("span", { class: "ui-dtlc__file" }, name),
              ]),
              h("span", { class: "ui-dtlc__track", "aria-hidden": "true" }, [
                h(
                  "span",
                  {
                    class: "ui-dtlc__bar",
                    style: {
                      width: `${(Math.max(added + removed, 1) / filePeak.value) * 100}%`,
                    },
                  },
                  barChildren,
                ),
              ]),
              h("span", { class: "ui-dtlc__count" }, countChildren),
            ],
          ),
        );
      }

      return h(
        "section",
        {
          ...rest,
          class: cn("ui-dtlc", props.className, attrClass as string | undefined) || undefined,
          "data-live": props.live ? "" : undefined,
        },
        [
          h("header", { class: "ui-dtlc__head" }, [
            h("span", { class: "ui-dtlc__tile" }, [
              h(
                "span",
                {
                  class: "ui-dtlc__mark",
                  "data-busy": props.live ? "" : undefined,
                  "aria-hidden": "true",
                },
                mark.value.map((on, cell) =>
                  h("i", {
                    key: `${cell % 3}-${Math.floor(cell / 3)}`,
                    "data-on": on ? "" : undefined,
                    style: { animationDelay: `${MARK_DELAYS[cell]}ms` },
                  }),
                ),
              ),
            ]),
            h("div", { class: "ui-dtlc__heading" }, [
              h(
                "h3",
                {
                  class: "ui-dtlc__title",
                  title: props.context
                    ? `${props.agent.name} · ${props.context}`
                    : props.agent.name,
                },
                [
                  h("span", { class: "ui-dtlc__name" }, props.agent.name),
                  props.context
                    ? h("span", { class: "ui-dtlc__context" }, ` · ${props.context}`)
                    : null,
                ],
              ),
              h("p", { class: "ui-dtlc__status", "aria-live": "polite" }, statusChildren),
            ]),
            h("p", { class: "ui-dtlc__totals" }, [
              h("span", { class: "ui-dtlc__add" }, fullCount(totalsValue.added, "+")),
              h("span", { class: "ui-dtlc__del" }, fullCount(totalsValue.removed, "−")),
              h(
                "span",
                { class: "ui-dtlc__across" },
                `across ${totalsValue.files} ${totalsValue.files === 1 ? "file" : "files"}`,
              ),
            ]),
          ]),
          h("div", { class: "ui-dtlc__body" }, [
            h(
              "div",
              { class: "ui-dtlc__scale", "aria-hidden": "true" },
              scaleValues.value.map((value) =>
                h(
                  "span",
                  {
                    key: value,
                    style: { top: `${((scaleValue.rows - value) / scaleValue.rows) * 100}%` },
                  },
                  top.value >= 10_000
                    ? axisCount(value * scaleValue.step, true)
                    : axisCount(value * scaleValue.step, false),
                ),
              ),
            ),
            h(
              "div",
              {
                class: "ui-dtlc__main",
                tabindex: 0,
                role: "group",
                "aria-label": `${props.agent.name} – lines added and removed over time; use the arrow keys to step through the edits`,
                "aria-describedby": `${uid}-tip`,
                "data-hover": currentActive ? "" : undefined,
                onPointermove: point,
                onPointerdown: point,
                onPointerleave: () => {
                  hoverIndex.value = null;
                },
                onFocus: focus,
                onBlur: () => {
                  hoverIndex.value = null;
                },
                onKeydown: key,
              },
              [
                h("div", { class: "ui-dtlc__chart", ref: chartRef }, chartChildren),
                h(
                  "div",
                  { class: "ui-dtlc__axis", "aria-hidden": "true" },
                  ticks.value.map((tick) =>
                    h(
                      "span",
                      {
                        key: tick,
                        style: {
                          left: `${(clamp(tick, 0, spanValue) / spanValue) * 100}%`,
                        },
                        "data-edge": tick === 0 ? "start" : tick >= spanValue ? "end" : undefined,
                      },
                      clock(tick),
                    ),
                  ),
                ),
                currentActive
                  ? h("span", {
                      class: "ui-dtlc__guide",
                      style: { left: `${activeXValue}px` },
                      "aria-hidden": "true",
                    })
                  : null,
                h(
                  "div",
                  {
                    id: `${uid}-tip`,
                    class: "ui-dtlc__tip",
                    "data-open": currentActive ? "" : undefined,
                    style: { left: `${tipLeft.value}px` },
                    role: "status",
                    "aria-live": "polite",
                  },
                  tipChildren,
                ),
              ],
            ),
          ]),
          h(
            "div",
            {
              class: "ui-dtlc__files",
              "data-hover": currentActive || hoverFile.value ? "" : undefined,
              style: withVars({
                "--ui-dtlc-rows": String(rows.value),
                "--ui-dtlc-count": `${counts.value.full}ch`,
                "--ui-dtlc-count-brief": `${counts.value.brief}ch`,
              }),
            },
            [
              h(
                "div",
                {
                  class: "ui-dtlc__scroll",
                  ref: scrollRef,
                  "data-more": more.value ? "" : undefined,
                  tabindex: more.value ? 0 : undefined,
                  role: more.value ? "region" : undefined,
                  "aria-label": more.value ? `Files, ${fileOrder.value.length}` : undefined,
                },
                [
                  currentFile.value >= 0
                    ? h("span", {
                        class: "ui-dtlc__current",
                        style: { transform: `translateY(${currentFile.value * 100}%)` },
                        "aria-hidden": "true",
                      })
                    : null,
                  fileOrder.value.length === 0
                    ? h(
                        "p",
                        { class: "ui-dtlc__none" },
                        props.live
                          ? "Files show up here as the agent edits them"
                          : "No files changed",
                      )
                    : null,
                  h("ul", { "aria-label": "Files" }, fileRows),
                ],
              ),
            ],
          ),
          h("footer", { class: "ui-dtlc__foot" }, [
            h("span", { class: "ui-dtlc__key", "data-kind": "add" }, "Added"),
            h("span", { class: "ui-dtlc__key", "data-kind": "del" }, "Removed"),
            h("span", { class: "ui-dtlc__key", "data-kind": "net" }, [
              "Net ",
              h("b", {}, net.value >= 0 ? fullCount(net.value, "+") : fullCount(-net.value, "−")),
            ]),
          ]),
        ],
      );
    };
  },
});
