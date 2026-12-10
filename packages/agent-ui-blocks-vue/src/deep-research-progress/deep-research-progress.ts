import {
  computed,
  defineComponent,
  h,
  onMounted,
  onScopeDispose,
  ref,
  shallowRef,
  watch,
  type CSSProperties,
  type PropType,
  type VNode,
  type VNodeChild,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/deep-research-progress/deep-research-progress.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type ResearchSourceStatus = "queued" | "reading" | "read" | "failed" | "skipped";
export type ResearchSectionStatus = "queued" | "writing" | "done";

export interface ResearchSource {
  id: string;
  title: string;
  domain: string;
  logo?: VNodeChild;
  full?: string | boolean;
  color?: string;
  status: ResearchSourceStatus;
  quote?: string;
  mark?: string;
  sections?: string[];
}

export interface ResearchSection {
  id: string;
  title: string;
  status: ResearchSectionStatus;
  summary?: string;
  words?: number;
  cites?: string[];
  deeper?: boolean;
}

export interface DeepResearchProgressProps {
  question: string;
  sources: ResearchSource[];
  sections: ResearchSection[];
  agent?: { id: string; name: string; model?: string; logo?: VNodeChild };
  elapsed?: number;
  status?: "running" | "done" | "stopped";
  onStop?: () => void;
  onDeeper?: (sectionId: string) => void;
  onOpen?: () => void;
  rows?: number;
  className?: string;
}

function countOf(value: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;
}

function groupOf(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

function compactOf(value: number): string {
  return value >= 10000
    ? new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(
        value,
      )
    : groupOf(value);
}

/** How long the light running along the wire is, in pixels. */
const LIGHT = 26;
/** The rounded corners of the wire. */
const BEND = 12;
/** One source row is 36px tall; the list never shows fewer than `rows` of them. */
const ROW = 36;

function clockOf(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(whole / 60);
  return `${minutes}:${String(whole % 60).padStart(2, "0")}`;
}

function summaryOf(section: ResearchSection): string {
  if (section.summary) return section.summary;
  if (section.status === "queued") return "Waiting for sources";
  if (section.status === "writing") return "Writing…";
  return "";
}

function drawerFootOf(source: ResearchSource): string {
  if (source.status === "skipped") return "Skipped – not relevant";
  if (source.status === "reading") return "Reading now";
  return "Not cited yet";
}

/** The same 3×3 pixel glyph for an id, lit in a diagonal wave. */
function glyphOf(id: string): boolean[] {
  let hash = 0x811c9dc5;
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.codePointAt(index) ?? 0;
    hash = Math.imul(hash, 0x01000193);
  }
  hash >>>= 0;
  return Array.from({ length: 9 }, (_, cell) => ((hash >> cell) & 1) === 1);
}

const CELLS = Array.from({ length: 9 }, (_, cell) => ({
  id: `cell-${cell}`,
  delay: (Math.floor(cell / 3) + (cell % 3)) * 120,
}));

const Mark = defineComponent({
  name: "Mark",
  props: {
    id: { type: String, required: true },
    busy: { type: Boolean, default: false },
  },
  setup(props) {
    const bits = computed(() => glyphOf(props.id));
    return () =>
      h(
        "span",
        {
          class: "ui-rshc__mark",
          "data-busy": props.busy ? "" : undefined,
          "aria-hidden": "true",
        },
        CELLS.map((cell, index) =>
          h("i", {
            key: cell.id,
            "data-on": bits.value[index] ? "" : undefined,
            style: { animationDelay: `${cell.delay}ms` },
          }),
        ),
      );
  },
});

function Check({ size = 10 }: { size?: number } = {}): VNode {
  return h(
    "svg",
    {
      width: size,
      height: size,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "3",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [h("path", { d: "M5 13l4 4L19 7" })],
  );
}

const Tile = defineComponent({
  name: "Tile",
  props: {
    source: { type: Object as PropType<ResearchSource>, required: true },
    small: { type: Boolean, default: false },
  },
  setup(props) {
    return () => {
      const source = props.source;
      const tint = !source.logo && source.color ? source.color : "";
      return h(
        "span",
        {
          class: "ui-rshc__tile",
          "data-small": props.small ? "" : undefined,
          "data-full": source.full ? "" : undefined,
          "data-tint": tint ? "" : undefined,
          style: tint ? { background: tint } : undefined,
          "aria-hidden": "true",
        },
        [
          source.logo ??
            h("span", { class: "ui-rshc__letter" }, [source.domain.slice(0, 1).toUpperCase()]),
        ],
      );
    };
  },
});

function Quoted({ text, mark }: { text: string; mark?: string }): VNodeChild {
  const at = mark ? text.indexOf(mark) : -1;
  if (!mark || at < 0) return text;
  return [text.slice(0, at), h("mark", {}, [mark]), text.slice(at + mark.length)];
}

/** Straight across, up or down at the middle, with rounded corners. */
function wirePath(x0: number, y0: number, x1: number, y1: number): string {
  const across = Math.abs(x1 - x0);
  const down = y1 >= y0 ? 1 : -1;
  const radius = Math.min(BEND, across / 2, Math.abs(y1 - y0) || BEND);
  if (Math.abs(y1 - y0) < 1) return `M ${x0} ${y0} L ${x1} ${y1}`;
  const mid = (x0 + x1) / 2;
  return [
    `M ${x0} ${y0}`,
    `L ${mid - radius} ${y0}`,
    `Q ${mid} ${y0} ${mid} ${y0 + down * radius}`,
    `L ${mid} ${y1 - down * radius}`,
    `Q ${mid} ${y1} ${mid + radius} ${y1}`,
    `L ${x1} ${y1}`,
  ].join(" ");
}

interface Wires {
  d: string;
  length: number;
  width: number;
  height: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const NO_WIRES: Wires = { d: "", length: 0, width: 0, height: 0, x0: 0, y0: 0, x1: 0, y1: 0 };

function pathLength(d: string): number {
  const probe = document.createElementNS("http://www.w3.org/2000/svg", "path");
  probe.setAttribute("d", d);
  return typeof probe.getTotalLength === "function" ? probe.getTotalLength() : 0;
}

export const DeepResearchProgress = defineComponent({
  name: "DeepResearchProgress",
  inheritAttrs: false,
  props: {
    question: { type: String, required: true },
    sources: { type: Array as PropType<ResearchSource[]>, required: true },
    sections: { type: Array as PropType<ResearchSection[]>, required: true },
    agent: {
      type: Object as PropType<{ id: string; name: string; model?: string; logo?: VNodeChild }>,
      default: undefined,
    },
    elapsed: { type: Number, default: 0 },
    status: { type: String as PropType<"running" | "done" | "stopped">, default: "running" },
    onStop: { type: Function as PropType<() => void>, default: undefined },
    onDeeper: { type: Function as PropType<(sectionId: string) => void>, default: undefined },
    onOpen: { type: Function as PropType<() => void>, default: undefined },
    rows: { type: Number, default: 4 },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const active = ref(0);
    const open = shallowRef<string | null>(null);
    const hover = shallowRef<string | null>(null);
    const more = ref(false);
    const wires = shallowRef<Wires>(NO_WIRES);
    const bodyRef = shallowRef<HTMLDivElement | null>(null);
    const listRef = shallowRef<HTMLUListElement | null>(null);
    const lightRef = shallowRef<SVGPathElement | null>(null);

    const reading = computed(() => props.sources.find((entry) => entry.status === "reading"));
    const read = computed(() => props.sources.filter((entry) => entry.status === "read").length);
    const citations = computed(() =>
      props.sections.reduce((total, section) => total + (section.cites?.length ?? 0), 0),
    );
    const words = computed(() =>
      props.sections.reduce((total, section) => total + (section.words ?? 0), 0),
    );
    const written = computed(
      () => props.sections.filter((section) => section.status === "done").length,
    );
    const writing = computed(() => props.sections.find((section) => section.status === "writing"));
    const percent = computed(() =>
      props.sections.length ? Math.round((written.value / props.sections.length) * 100) : 0,
    );

    // The wire leaves the source the agent reads and lands on the first section it feeds.
    const measure = () => {
      const body = bodyRef.value;
      if (!body) return;
      const width = Math.ceil(body.clientWidth);
      const height = Math.ceil(body.clientHeight);
      const stacked = getComputedStyle(body).getPropertyValue("--ui-rshc-stacked").trim() === "1";
      const source =
        props.sources.find((entry) => entry.status === "reading") ??
        [...props.sources].toReversed().find((entry) => entry.status === "read");
      let next: Wires = { ...NO_WIRES, width, height };
      if (!stacked && source && width > 0) {
        const feeds =
          source.sections ??
          props.sections
            .filter((section) => section.cites?.includes(source.id))
            .map((section) => section.id);
        const target =
          props.sections.find(
            (section) => section.status !== "done" && feeds.includes(section.id),
          ) ?? props.sections.find((section) => section.status !== "done");
        const row = [...body.querySelectorAll<HTMLElement>(".ui-rshc__src")].find(
          (item) => item.dataset.id === source.id,
        );
        const section = target
          ? [...body.querySelectorAll<HTMLElement>(".ui-rshc__sec")].find(
              (item) => item.dataset.sec === target.id,
            )
          : undefined;
        if (row && section) {
          const box = body.getBoundingClientRect();
          const from = row.getBoundingClientRect();
          const to = section.getBoundingClientRect();
          const x0 = Number((from.right - box.left + 4).toFixed(2));
          const y0 = Number((from.top + from.height / 2 - box.top).toFixed(2));
          const x1 = Number((to.left - box.left - 6).toFixed(2));
          const y1 = Number((to.top + to.height / 2 - box.top).toFixed(2));
          if (x1 - x0 > 8 && from.height > 0) {
            const d = wirePath(x0, y0, x1, y1);
            next = { d, length: pathLength(d), width, height, x0, y0, x1, y1 };
          }
        }
      }
      const current = wires.value;
      if (
        current.d === next.d &&
        current.length === next.length &&
        current.width === next.width &&
        current.height === next.height
      ) {
        return;
      }
      wires.value = next;
    };

    onMounted(() => {
      const body = bodyRef.value;
      if (!body) return;
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(body);
      const frame = requestAnimationFrame(measure);
      onScopeDispose(() => {
        observer.disconnect();
        cancelAnimationFrame(frame);
      });
    });

    // Remeasure when the sources or sections change, as the other ports do.
    watch([() => props.sources, () => props.sections], measure, { flush: "post" });

    // The light runs along the wire while the agent works.
    watch(
      [wires, () => props.status],
      ([current, status], _previous, onCleanup) => {
        const path = lightRef.value;
        if (!path || !current.length || status !== "running") return;
        if (typeof path.animate !== "function") return;
        if (
          typeof matchMedia === "function" &&
          matchMedia("(prefers-reduced-motion: reduce)").matches
        ) {
          return;
        }
        const animation = path.animate(
          [{ strokeDashoffset: "0" }, { strokeDashoffset: `${-(current.length + LIGHT)}` }],
          {
            duration: Math.max(1200, (current.length + LIGHT) * 9),
            iterations: Infinity,
            easing: "linear",
          },
        );
        onCleanup(() => animation.cancel());
      },
      { flush: "post", immediate: true },
    );

    const reveal = () => {
      const list = listRef.value;
      const readingId = reading.value?.id;
      if (!list || !readingId) return;
      const row = [...list.querySelectorAll<HTMLElement>(".ui-rshc__src")].find(
        (item) => item.dataset.id === readingId,
      );
      row?.scrollIntoView?.({ block: "nearest" });
    };

    // Keep the source being read in view.
    watch(() => reading.value?.id, reveal, { flush: "post" });
    onMounted(reveal);

    // The list fades its foot out while there is more below it.
    onMounted(() => {
      const list = listRef.value;
      if (!list) return;
      const check = () => {
        more.value =
          list.scrollHeight - list.clientHeight - list.scrollTop > 1 && list.clientHeight > 0;
      };
      check();
      const observer = new ResizeObserver(check);
      observer.observe(list);
      list.addEventListener("scroll", check, { passive: true });
      onScopeDispose(() => {
        observer.disconnect();
        list.removeEventListener("scroll", check);
      });
    });

    const moveTo = (index: number) => {
      const count = props.sources.length;
      if (!count) return;
      const next = Math.min(count - 1, Math.max(0, index));
      active.value = next;
      listRef.value?.querySelectorAll<HTMLElement>(".ui-rshc__src")[next]?.focus();
    };

    const onListKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.key === "ArrowDown") {
        event.preventDefault();
        moveTo(active.value + 1);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        moveTo(active.value - 1);
      } else if (event.key === "Home") {
        event.preventDefault();
        moveTo(0);
      } else if (event.key === "End") {
        event.preventDefault();
        moveTo(props.sources.length - 1);
      } else if (event.key === "Escape") {
        open.value = null;
        hover.value = null;
      } else if (event.key === "Enter" || event.key === " ") {
        const entry = props.sources[active.value];
        if (!entry) return;
        event.preventDefault();
        open.value = open.value === entry.id ? null : entry.id;
      }
    };

    const announcement = computed(() =>
      props.status === "done"
        ? `Report ready – ${props.sections.length} sections, ${groupOf(words.value)} words, ${read.value} sources`
        : props.status === "stopped"
          ? "Research stopped"
          : writing.value
            ? `Writing ${writing.value.title}`
            : reading.value
              ? `Reading ${reading.value.title}`
              : "Searching",
    );

    const footStyle = computed<CSSProperties>(() => ({
      minHeight: `${props.rows * ROW + 4}px`,
    }));

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const currentWires = wires.value;

      return h(
        "section",
        {
          ...rest,
          class: cn("ui-rshc", props.className, attrClass as string | undefined),
          "aria-label": `Deep research: ${props.question}`,
          "data-status": props.status,
        },
        [
          h("header", { class: "ui-rshc__head" }, [
            props.agent
              ? h("span", { class: "ui-rshc__agent" }, [
                  h(Mark, { id: props.agent.id, busy: props.status === "running" }),
                  h("span", { class: "ui-rshc__agent-name", dir: "auto" }, [props.agent.name]),
                  props.agent.model
                    ? h("span", { class: "ui-rshc__model" }, [
                        props.agent.logo
                          ? h("span", { class: "ui-rshc__model-logo" }, [props.agent.logo])
                          : null,
                        h("span", { dir: "auto" }, [props.agent.model]),
                      ])
                    : null,
                ])
              : null,
            h("span", { class: "ui-rshc__state", "data-status": props.status }, [
              props.status === "done"
                ? "Ready"
                : props.status === "stopped"
                  ? "Stopped"
                  : clockOf(props.elapsed),
            ]),
            props.status === "running" && props.onStop
              ? h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-rshc__btn",
                    style: { colorScheme: "light" },
                    onClick: () => props.onStop?.(),
                  },
                  {
                    default: () => [
                      h(
                        "svg",
                        {
                          width: "12",
                          height: "12",
                          viewBox: "0 0 24 24",
                          fill: "currentColor",
                          "aria-hidden": "true",
                        },
                        [h("rect", { x: "5", y: "5", width: "14", height: "14", rx: "3.5" })],
                      ),
                      "Stop",
                    ],
                  },
                )
              : null,
          ]),
          h("div", { class: "ui-rshc__body", ref: bodyRef }, [
            h(
              "svg",
              {
                class: "ui-rshc__wires",
                width: currentWires.width,
                height: currentWires.height,
                viewBox: `0 0 ${currentWires.width} ${currentWires.height}`,
                "aria-hidden": "true",
              },
              currentWires.d
                ? [
                    h("path", { class: "ui-rshc__wire", d: currentWires.d }),
                    h("circle", {
                      class: "ui-rshc__port",
                      cx: currentWires.x0,
                      cy: currentWires.y0,
                      r: "3.25",
                    }),
                    h("circle", {
                      class: "ui-rshc__port",
                      cx: currentWires.x1,
                      cy: currentWires.y1,
                      r: "3.25",
                    }),
                    h("g", { class: "ui-rshc__light" }, [
                      h("path", {
                        ref: lightRef,
                        d: currentWires.d,
                        style: {
                          strokeDasharray: `${LIGHT} ${Math.max(1, currentWires.length)}`,
                        },
                      }),
                    ]),
                  ]
                : [],
            ),
            h("div", { class: "ui-rshc__col ui-rshc__col--src" }, [
              h("div", { class: "ui-rshc__col-head" }, [
                h("span", {}, ["Sources"]),
                reading.value
                  ? h("span", { class: "ui-rshc__now", "aria-hidden": "true" }, ["Reading"])
                  : null,
              ]),
              props.sources.length === 0
                ? h("div", { class: "ui-rshc__empty" }, [
                    props.status === "running" ? "Searching the web…" : "No sources",
                  ])
                : null,
              h(
                "ul",
                {
                  class: "ui-rshc__srcs",
                  role: "listbox",
                  "aria-label": "Sources",
                  "data-more": more.value ? "" : undefined,
                  style: footStyle.value,
                  ref: listRef,
                  onKeydown: onListKeyDown,
                },
                [
                  props.sources.map((entry, index) => {
                    const shown = hover.value === entry.id || open.value === entry.id;
                    const feeds =
                      entry.sections ??
                      props.sections
                        .filter((section) => section.cites?.includes(entry.id))
                        .map((section) => section.id);
                    return h(
                      "li",
                      {
                        key: entry.id,
                        "data-id": entry.id,
                        role: "option",
                        "aria-selected": open.value === entry.id,
                        "aria-label": `${entry.title}, ${entry.domain}, ${entry.status}`,
                        tabindex: index === active.value ? 0 : -1,
                        class: "ui-rshc__src",
                        "data-status": entry.status,
                        "data-open": shown ? "" : undefined,
                        onClick: () => {
                          open.value = open.value === entry.id ? null : entry.id;
                        },
                        onKeydown: (event: KeyboardEvent) => {
                          if (event.key !== "Enter" && event.key !== " ") return;
                          event.preventDefault();
                          open.value = open.value === entry.id ? null : entry.id;
                        },
                        onPointerenter: () => {
                          hover.value = entry.id;
                        },
                        onPointerleave: () => {
                          if (hover.value === entry.id) hover.value = null;
                        },
                        onFocus: () => {
                          active.value = index;
                          hover.value = entry.id;
                        },
                        onBlur: (event: FocusEvent) => {
                          const target = event.currentTarget as HTMLElement | null;
                          const related = event.relatedTarget;
                          if (!target || !(related instanceof Node) || !target.contains(related)) {
                            if (hover.value === entry.id) hover.value = null;
                          }
                        },
                      },
                      [
                        h(Tile, { source: entry }),
                        h("span", { class: "ui-rshc__src-text" }, [
                          h("span", { class: "ui-rshc__src-title", dir: "auto" }, [entry.title]),
                          h("span", { class: "ui-rshc__src-domain", dir: "auto" }, [entry.domain]),
                        ]),
                        h("span", { class: "ui-rshc__src-state", "aria-hidden": "true" }, [
                          entry.status === "read"
                            ? Check()
                            : entry.status === "reading" && props.status === "running"
                              ? h("span", { class: "ui-rshc__spin" })
                              : entry.status === "skipped"
                                ? "Skipped"
                                : null,
                        ]),
                        shown
                          ? h("span", { class: "ui-rshc__pop" }, [
                              h("span", { class: "ui-rshc__pop-head" }, [
                                h(Tile, { source: entry }),
                                h("span", { class: "ui-rshc__pop-who" }, [
                                  h("b", { dir: "auto" }, [entry.title]),
                                  h("span", { dir: "auto" }, [entry.domain]),
                                ]),
                              ]),
                              entry.quote
                                ? h("span", { class: "ui-rshc__quote" }, [
                                    Quoted({ text: entry.quote, mark: entry.mark }),
                                  ])
                                : null,
                              h("span", { class: "ui-rshc__pop-foot" }, [
                                feeds.length
                                  ? [
                                      h("span", {}, ["Cited in"]),
                                      feeds.map((id) => {
                                        const cited = props.sections.find(
                                          (section) => section.id === id,
                                        );
                                        if (!cited) return null;
                                        return h(
                                          "span",
                                          { class: "ui-rshc__chip", key: id, dir: "auto" },
                                          [cited.title],
                                        );
                                      }),
                                    ]
                                  : h("span", {}, [drawerFootOf(entry)]),
                              ]),
                            ])
                          : null,
                      ],
                    );
                  }),
                ],
              ),
            ]),
            h("div", { class: "ui-rshc__col ui-rshc__col--rep" }, [
              h("div", { class: "ui-rshc__col-head" }, [
                h("span", { class: "ui-rshc__doc" }, [
                  h(
                    "svg",
                    {
                      width: "14",
                      height: "14",
                      viewBox: "0 0 24 24",
                      fill: "none",
                      stroke: "currentColor",
                      "stroke-width": "1.7",
                      "stroke-linecap": "round",
                      "stroke-linejoin": "round",
                      "aria-hidden": "true",
                    },
                    [
                      h("path", {
                        d: "M3.5 10C3.5 6.22876 3.5 4.34315 4.7448 3.17157C5.98959 2 7.99306 2 12 2H12.7727C16.0339 2 17.6645 2 18.7969 2.79784C19.1214 3.02643 19.4094 3.29752 19.6523 3.60289C20.5 4.66867 20.5 6.20336 20.5 9.27273V11.8182C20.5 14.7814 20.5 16.2629 20.0311 17.4462C19.2772 19.3486 17.6829 20.8491 15.6616 21.5586C14.4044 22 12.8302 22 9.68182 22C7.88275 22 6.98322 22 6.26478 21.7478C5.10979 21.3424 4.19875 20.4849 3.76796 19.3979C3.5 18.7217 3.5 17.8751 3.5 16.1818V10Z",
                      }),
                      h("path", { d: "M8 7H16M8 11.5H16M8 16H12" }),
                    ],
                  ),
                  "Report",
                ]),
              ]),
              props.sections.length === 0
                ? h("p", { class: "ui-rshc__empty" }, [
                    props.status === "running"
                      ? "The outline comes once it has searched"
                      : "No sections",
                  ])
                : null,
              h("ol", { class: "ui-rshc__secs" }, [
                props.sections.map((section, index) =>
                  h(
                    "li",
                    {
                      key: section.id,
                      "data-sec": section.id,
                      class: "ui-rshc__sec",
                      "data-status": section.status,
                      "data-now": section.status === "writing" ? "" : undefined,
                    },
                    [
                      h("span", { class: "ui-rshc__sec-icon", "aria-hidden": "true" }, [
                        section.status === "done"
                          ? Check({ size: 16 })
                          : section.status === "writing"
                            ? h("span", { class: "ui-rshc__spin" })
                            : h("span", { class: "ui-rshc__dash" }),
                      ]),
                      h("span", { class: "ui-rshc__sec-text" }, [
                        h("span", { class: "ui-rshc__sec-title" }, [
                          h("span", { class: "ui-rshc__sec-n" }, [index + 1]),
                          h(
                            "span",
                            {
                              dir: "auto",
                              "data-shine": section.status === "writing" ? "" : undefined,
                            },
                            [section.title],
                          ),
                          section.deeper ? h("span", { class: "ui-rshc__tag" }, ["Deeper"]) : null,
                          h("span", { class: "ui-rshc__words" }, [
                            countOf(section.words ?? 0)
                              ? `${compactOf(countOf(section.words ?? 0))} words`
                              : "",
                          ]),
                          props.onDeeper &&
                          props.status === "running" &&
                          section.status !== "done" &&
                          !section.deeper
                            ? h(
                                Button,
                                {
                                  unstyled: true,
                                  type: "button",
                                  className: "ui-rshc__deeper",
                                  "aria-label": `Dig deeper into ${section.title}`,
                                  title: "Dig deeper",
                                  onClick: () => props.onDeeper?.(section.id),
                                },
                                {
                                  default: () => [
                                    h(
                                      "svg",
                                      {
                                        width: "13",
                                        height: "13",
                                        viewBox: "0 0 24 24",
                                        fill: "none",
                                        stroke: "currentColor",
                                        "stroke-width": "1.8",
                                        "stroke-linecap": "round",
                                        "stroke-linejoin": "round",
                                        "aria-hidden": "true",
                                      },
                                      [
                                        h("path", { d: "M17.5 17.5L22 22" }),
                                        h("path", {
                                          d: "M20 11C20 6.02944 15.9706 2 11 2C6.02944 2 2 6.02944 2 11C2 15.9706 6.02944 20 11 20C15.9706 20 20 15.9706 20 11Z",
                                        }),
                                        h("path", { d: "M11 7.5V14.5M7.5 11H14.5" }),
                                      ],
                                    ),
                                  ],
                                },
                              )
                            : null,
                        ]),
                        h("span", { class: "ui-rshc__sec-line" }, [
                          h("span", { class: "ui-rshc__sec-sum", dir: "auto" }, [
                            summaryOf(section),
                          ]),
                          section.cites?.length
                            ? h(
                                "span",
                                {
                                  class: "ui-rshc__cites",
                                  "aria-label": `${section.cites.length} citations`,
                                },
                                [
                                  section.cites.slice(0, 3).map((id) => {
                                    const cited = props.sources.find((source) => source.id === id);
                                    if (!cited) return null;
                                    return h("span", { class: "ui-rshc__cite", key: id }, [
                                      h(Tile, { source: cited, small: true }),
                                    ]);
                                  }),
                                  section.cites.length > 3
                                    ? h("span", { class: "ui-rshc__more" }, [
                                        `+${section.cites.length - 3}`,
                                      ])
                                    : null,
                                ],
                              )
                            : null,
                        ]),
                      ]),
                    ],
                  ),
                ),
              ]),
            ]),
          ]),
          h("footer", { class: "ui-rshc__foot" }, [
            h("div", { class: "ui-rshc__stats" }, [
              h("div", { class: "ui-rshc__stat" }, [
                h(
                  "svg",
                  {
                    width: "14",
                    height: "14",
                    viewBox: "0 0 24 24",
                    fill: "none",
                    stroke: "currentColor",
                    "stroke-width": "1.7",
                    "stroke-linecap": "round",
                    "stroke-linejoin": "round",
                    "aria-hidden": "true",
                    class: "ui-rshc__stat-icon",
                  },
                  [
                    h("circle", { cx: "12", cy: "12", r: "10" }),
                    h("path", {
                      d: "M8 12C8 18 12 22 12 22C12 22 16 18 16 12C16 6 12 2 12 2C12 2 8 6 8 12Z",
                    }),
                    h("path", { d: "M21 15H3" }),
                    h("path", { d: "M21 9H3" }),
                  ],
                ),
                h("span", {}, ["Sources"]),
                h("b", {}, [
                  read.value,
                  h("i", {}, [
                    ` / ${props.sources.filter((entry) => entry.status !== "skipped").length}`,
                  ]),
                ]),
              ]),
              h("div", { class: "ui-rshc__stat" }, [
                h(
                  "svg",
                  {
                    width: "14",
                    height: "14",
                    viewBox: "0 0 24 24",
                    fill: "none",
                    stroke: "currentColor",
                    "stroke-width": "1.7",
                    "stroke-linecap": "round",
                    "stroke-linejoin": "round",
                    "aria-hidden": "true",
                    class: "ui-rshc__stat-icon",
                  },
                  [
                    h("path", {
                      d: "M14 16C14 14.1144 14 13.1716 14.5858 12.5858C15.1716 12 16.1144 12 18 12C19.8856 12 20.8284 12 21.4142 12.5858C22 13.1716 22 14.1144 22 16C22 17.8856 22 18.8284 21.4142 19.4142C20.8284 20 19.8856 20 18 20C16.1144 20 15.1716 20 14.5858 19.4142C14 18.8284 14 17.8856 14 16Z",
                    }),
                    h("path", { d: "M14 16V11.8626C14 8.19569 16.5157 5.08584 20 4" }),
                    h("path", {
                      d: "M2 16C2 14.1144 2 13.1716 2.58579 12.5858C3.17157 12 4.11438 12 6 12C7.88562 12 8.82843 12 9.41421 12.5858C10 13.1716 10 14.1144 10 16C10 17.8856 10 18.8284 9.41421 19.4142C8.82843 20 7.88562 20 6 20C4.11438 20 3.17157 20 2.58579 19.4142C2 18.8284 2 17.8856 2 16Z",
                    }),
                    h("path", { d: "M2 16V11.8626C2 8.19569 4.51571 5.08584 8 4" }),
                  ],
                ),
                h("span", {}, ["Citations"]),
                h("b", {}, [groupOf(citations.value)]),
              ]),
              h("div", { class: "ui-rshc__stat" }, [
                h(
                  "svg",
                  {
                    width: "14",
                    height: "14",
                    viewBox: "0 0 24 24",
                    fill: "none",
                    stroke: "currentColor",
                    "stroke-width": "1.7",
                    "stroke-linecap": "round",
                    "stroke-linejoin": "round",
                    "aria-hidden": "true",
                    class: "ui-rshc__stat-icon",
                  },
                  [
                    h("path", { d: "M3 6H21" }),
                    h("path", { d: "M3 10H15" }),
                    h("path", { d: "M3 14H21" }),
                    h("path", { d: "M3 18H11" }),
                  ],
                ),
                h("span", {}, ["Words"]),
                h("b", {}, [compactOf(words.value)]),
              ]),
            ]),
            props.status === "done" && props.onOpen
              ? h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-rshc__btn ui-rshc__btn--primary",
                    style: { colorScheme: "light" },
                    onClick: () => props.onOpen?.(),
                  },
                  { default: () => ["Open report"] },
                )
              : h(
                  "div",
                  {
                    class: "ui-rshc__stat ui-rshc__stat--ring",
                    "aria-label": `${written.value} of ${props.sections.length} sections written`,
                  },
                  [
                    h(
                      "svg",
                      {
                        width: "16",
                        height: "16",
                        viewBox: "0 0 16 16",
                        "aria-hidden": "true",
                        class: "ui-rshc__ring",
                      },
                      [
                        h("circle", { cx: "8", cy: "8", r: "6" }),
                        h("circle", {
                          cx: "8",
                          cy: "8",
                          r: "6",
                          pathLength: 100,
                          "data-fill": "",
                          style: { strokeDasharray: `${percent.value}, 100` },
                        }),
                      ],
                    ),
                    h("b", {}, [`${written.value}/${props.sections.length}`]),
                    h("span", {}, ["sections"]),
                  ],
                ),
          ]),
          h("span", { class: "ui-rshc__sr", "aria-live": "polite" }, [announcement.value]),
        ],
      );
    };
  },
});
