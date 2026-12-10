import {
  computed,
  defineComponent,
  getCurrentInstance,
  h,
  onMounted,
  onScopeDispose,
  shallowRef,
  watch,
  type CSSProperties,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/root-cause-tree/root-cause-tree.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type CauseStatus = "open" | "checking" | "ruled-out" | "confirmed";
export type CauseGate = "or" | "and";
export type CauseAction = "fix" | "retry";

type NodeContent = VNode | string | number | null | undefined;

export interface CauseEvidence {
  kind: string;
  source?: string;
  content: string;
}

export interface Cause {
  id: string;
  title: string;
  detail?: string;
  icon?: NodeContent;
  files?: readonly string[];
  gate?: CauseGate;
  status?: CauseStatus;
  result?: string;
  evidence?: CauseEvidence;
  at?: number;
  children?: readonly Cause[];
}

export interface RootCauseTreeProps {
  failure: Cause & { detail?: string };
  onAction?: (cause: Cause, action: CauseAction) => void;
  renderTime?: (ms: number) => string;
  title?: string;
  className?: string;
}

const STATUS_WORD: Record<CauseStatus, string> = {
  open: "Not checked",
  checking: "Checking",
  "ruled-out": "Ruled out",
  confirmed: "Confirmed",
};

const CARD_HEIGHT = 84;
const COL_GAP = 12;
const ROW_GAP = 44;
const ROW_STEP = 128;
/** The horizontal run of an edge sits this far below the parent's bottom edge. */
const RUN_INSET = ROW_GAP * 0.62;
const ELBOW = 8;
const TEXT_MAX_ROOT = 300;
const TEXT_MAX_HYPOTHESIS = 232;
const WIDTH_MIN_ROOT = 204;
const WIDTH_MIN_HYPOTHESIS = 150;
const WIDTH_GROW = 184;
const ICON_CHROME = 47;
const PLAIN_CHROME = 22;

const FALLBACK_FONT =
  'Inter, InterVariable, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

const textWidths = new Map<string, number>();
let measuring: CanvasRenderingContext2D | null | undefined;

function textWidth(text: string, root: boolean): number {
  const key = `${+root}${text}`;
  const hit = textWidths.get(key);
  if (hit !== undefined) return hit;
  if (measuring === undefined) {
    measuring =
      typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  }
  let width = text.length * 7.4;
  if (measuring) {
    measuring.font = `500 13px ${FALLBACK_FONT}`;
    width = measuring.measureText(text).width;
  }
  textWidths.set(key, width);
  return width;
}

function statusOf(cause: Cause): CauseStatus {
  return cause.status ?? "open";
}

function kidsOf(cause: Cause): readonly Cause[] {
  return cause.children ?? [];
}

function isRootCause(cause: Cause): boolean {
  return statusOf(cause) === "confirmed" && kidsOf(cause).length === 0;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

const defaultRenderTime = (ms: number) => {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds >= 3600) {
    return `${Math.floor(seconds / 3600)}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
  }
  return `${Math.floor(seconds / 60)}:${pad(seconds % 60)}`;
};

function tally(count: number): string {
  return `${count} ${count === 1 ? "hypothesis" : "hypotheses"}`;
}

function summarize(hypotheses: number, ruledOut: number, narrow: boolean): string {
  if (hypotheses === 0) return "No hypotheses yet";
  if (narrow) return `${ruledOut}/${hypotheses} ruled out`;
  return `${tally(hypotheses)} · ${ruledOut} ruled out`;
}

interface PlacedNode {
  id: string;
  cause: Cause;
  depth: number;
  parent?: PlacedNode;
  kids: PlacedNode[];
  siblings: PlacedNode[];
  index: number;
  cx: number;
  y: number;
  width: number;
  span: number;
  path: boolean;
}

interface Layout {
  nodes: PlacedNode[];
  width: number;
  height: number;
  depth: number;
}

function countLeaves(cause: Cause): number {
  const kids = kidsOf(cause);
  if (kids.length === 0) return 1;
  return kids.reduce((total, kid) => total + countLeaves(kid), 0);
}

function buildLayout(failure: Cause, containerWidth: number): Layout {
  const depthWidths: number[] = [];
  const measure = (cause: Cause, depth: number) => {
    const chrome = cause.icon ? ICON_CHROME : PLAIN_CHROME;
    const width = Math.min(
      depth === 0 ? TEXT_MAX_ROOT : TEXT_MAX_HYPOTHESIS,
      Math.ceil(textWidth(cause.title, depth === 0) + chrome),
    );
    depthWidths[depth] = Math.max(
      depthWidths[depth] ?? 0,
      width,
      depth === 0 ? WIDTH_MIN_ROOT : WIDTH_MIN_HYPOTHESIS,
    );
    for (const kid of kidsOf(cause)) measure(kid, depth + 1);
  };
  measure(failure, 0);

  const widest = depthWidths.length > 1 ? Math.max(...depthWidths.slice(1)) : 0;
  let hypothesisWidth = widest;
  if (containerWidth > 0 && widest > 0) {
    const leaves = Math.max(1, countLeaves(failure));
    const budget = Math.floor((containerWidth - (leaves - 1) * COL_GAP) / leaves);
    hypothesisWidth = Math.max(
      WIDTH_MIN_HYPOTHESIS,
      Math.min(budget, Math.max(WIDTH_GROW, widest)),
    );
  }
  for (let depth = 1; depth < depthWidths.length; depth++) {
    depthWidths[depth] = hypothesisWidth;
  }

  const spans = new Map<Cause, number>();
  const spanOf = (cause: Cause, depth: number): number => {
    const kids = kidsOf(cause);
    let children = 0;
    kids.forEach((kid, index) => {
      children += spanOf(kid, depth + 1) + (index > 0 ? COL_GAP : 0);
    });
    const span = Math.max(depthWidths[depth] ?? 0, children);
    spans.set(cause, span);
    return span;
  };
  spanOf(failure, 0);

  const nodes: PlacedNode[] = [];
  const place = (
    cause: Cause,
    depth: number,
    start: number,
    parent: PlacedNode | undefined,
    siblings: PlacedNode[],
    index: number,
  ): PlacedNode => {
    const span = spans.get(cause) ?? 0;
    const width = depthWidths[depth] ?? 0;
    const node: PlacedNode = {
      id: cause.id,
      cause,
      depth,
      parent,
      kids: [],
      siblings,
      index,
      cx: start + span / 2,
      y: depth * ROW_STEP,
      width,
      span,
      path: false,
    };
    nodes.push(node);
    const kids = kidsOf(cause);
    let kidsSpan = 0;
    kids.forEach((kid, i) => {
      kidsSpan += spans.get(kid) ?? 0;
      if (i > 0) kidsSpan += COL_GAP;
    });
    let x = start + (span - kidsSpan) / 2;
    node.kids = kids.map((kid, i) => {
      const child = place(kid, depth + 1, x, node, [], i);
      x += (spans.get(kid) ?? 0) + COL_GAP;
      return child;
    });
    for (const child of node.kids) child.siblings = node.kids;
    return node;
  };
  place(failure, 0, 0, undefined, [], 0);
  const rootNode = nodes[0];
  if (rootNode) rootNode.siblings = [rootNode];

  for (const node of nodes) {
    if (statusOf(node.cause) !== "confirmed" || node.depth === 0) continue;
    let track: PlacedNode | undefined = node;
    while (track) {
      track.path = true;
      track = track.parent;
    }
  }

  return {
    nodes,
    width: spans.get(failure) ?? 0,
    height: depthWidths.length * ROW_STEP - ROW_GAP,
    depth: depthWidths.length - 1,
  };
}

function edgePath(node: PlacedNode, parent: PlacedNode): string {
  const run = parent.y + CARD_HEIGHT + RUN_INSET;
  const bottom = parent.y + CARD_HEIGHT;
  if (Math.abs(node.cx - parent.cx) < 1) {
    return `M${round(node.cx)} ${round(node.y)}V${round(bottom)}`;
  }
  const direction = Math.sign(parent.cx - node.cx);
  const elbow = Math.min(ELBOW, Math.abs(parent.cx - node.cx) / 2, node.y - run, run - bottom);
  return [
    `M${round(node.cx)} ${round(node.y)}`,
    `V${round(run + elbow)}`,
    `Q${round(node.cx)} ${round(run)} ${round(node.cx + direction * elbow)} ${round(run)}`,
    `H${round(parent.cx - direction * elbow)}`,
    `Q${round(parent.cx)} ${round(run)} ${round(parent.cx)} ${round(run - elbow)}`,
    `V${round(bottom)}`,
  ].join("");
}

function gather(root: Cause): Cause[] {
  const out: Cause[] = [];
  const walk = (cause: Cause) => {
    out.push(cause);
    for (const kid of kidsOf(cause)) walk(kid);
  };
  walk(root);
  return out;
}

function fileName(path: string | undefined): string {
  if (path === undefined) return "";
  let name = path;
  for (const part of path.split("/")) {
    if (part) name = part;
  }
  return name;
}

function CauseGlyph(props: { status: CauseStatus | "failed" }): VNode {
  if (props.status === "failed") {
    return h(
      "svg",
      { width: "12", height: "12", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
      [
        h("path", {
          d: "M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z",
          stroke: "currentColor",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          "stroke-width": "2",
        }),
        h("path", {
          d: "M12 9V13",
          stroke: "currentColor",
          "stroke-linecap": "round",
          "stroke-width": "2.2",
        }),
        h("path", {
          d: "M12 16.8V17",
          stroke: "currentColor",
          "stroke-linecap": "round",
          "stroke-width": "2.6",
        }),
      ],
    );
  }
  if (props.status === "checking") {
    return h(
      "svg",
      {
        class: "ui-rctc__spin",
        width: "10",
        height: "10",
        viewBox: "0 0 24 24",
        fill: "none",
        "aria-hidden": "true",
      },
      [
        h("circle", {
          cx: "12",
          cy: "12",
          r: "8.5",
          stroke: "currentColor",
          "stroke-opacity": "0.25",
          "stroke-width": "3",
        }),
        h("path", {
          d: "M12 3.5A8.5 8.5 0 0 1 20.5 12",
          stroke: "currentColor",
          "stroke-linecap": "round",
          "stroke-width": "3",
        }),
      ],
    );
  }
  if (props.status === "ruled-out") {
    return h(
      "svg",
      { width: "10", height: "10", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
      [
        h("path", {
          d: "M18 6L6 18M6 6l12 12",
          stroke: "currentColor",
          "stroke-width": "2.6",
          "stroke-linecap": "round",
        }),
      ],
    );
  }
  if (props.status === "confirmed") {
    return h("svg", { width: "10", height: "10", viewBox: "0 0 24 24", "aria-hidden": "true" }, [
      h("circle", { cx: "12", cy: "12", r: "7", fill: "currentColor" }),
    ]);
  }
  return h(
    "svg",
    { width: "10", height: "10", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("circle", {
        cx: "12",
        cy: "12",
        r: "7",
        stroke: "currentColor",
        "stroke-width": "2.4",
      }),
    ],
  );
}

function FileIcon(): VNode {
  return h(
    "svg",
    { width: "11", height: "11", viewBox: "0 0 12 12", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M2.4 1.9c0-.55.45-1 1-1h3.4l2.8 2.8v6.4c0 .55-.45 1-1 1H3.4c-.55 0-1-.45-1-1Z",
        fill: "currentColor",
        opacity: "0.45",
      }),
      h("path", { d: "M6.8.9v1.9c0 .5.4.9.9.9h1.9Z", fill: "currentColor" }),
    ],
  );
}

function Gate(props: { node: PlacedNode; inline: boolean }): VNode {
  if (props.inline) {
    return h(
      "span",
      { class: "ui-rctc__gate ui-rctc__gate--inline" },
      (props.node.cause.gate ?? "or").toUpperCase(),
    );
  }
  return h(
    "span",
    {
      class: "ui-rctc__gate",
      "data-path": props.node.kids.some((kid) => kid.path) ? "" : undefined,
      style: {
        left: `${props.node.cx}px`,
        top: `${props.node.y + CARD_HEIGHT + ROW_GAP * 0.31}px`,
      },
      title:
        (props.node.cause.gate ?? "or") === "and" ? "All of these together" : "Any one of these",
    },
    (props.node.cause.gate ?? "or").toUpperCase(),
  );
}

export const RootCauseTree = defineComponent({
  name: "RootCauseTree",
  inheritAttrs: false,
  props: {
    failure: { type: Object as PropType<Cause & { detail?: string }>, required: true },
    onAction: {
      type: Function as PropType<(cause: Cause, action: CauseAction) => void>,
      default: undefined,
    },
    renderTime: {
      type: Function as PropType<(ms: number) => string>,
      default: undefined,
    },
    title: { type: String, default: "Root cause" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const treeRef = shallowRef<HTMLDivElement | null>(null);
    const panelRef = shallowRef<HTMLDivElement | null>(null);
    const cards = new Map<string, HTMLDivElement>();
    const width = shallowRef(0);
    const panelHeight = shallowRef<number | undefined>(undefined);
    const pickedId = shallowRef<string | null>(null);
    const focusId = shallowRef<string | null>(null);

    const layout = computed(() => buildLayout(props.failure, width.value));
    const narrow = computed(() => width.value > 0 && width.value < layout.value.width);

    const all = computed(() => gather(props.failure));
    const byId = computed(() => new Map(all.value.map((cause) => [cause.id, cause])));
    const hypotheses = computed(() => all.value.filter((cause) => cause.id !== props.failure.id));
    const selected = computed(
      () =>
        byId.value.get(pickedId.value ?? "") ??
        all.value.find((cause) => statusOf(cause) === "checking") ??
        hypotheses.value.find(isRootCause) ??
        props.failure,
    );
    const focused = computed(() => byId.value.get(focusId.value ?? "")?.id ?? props.failure.id);

    const ruledOut = computed(
      () => hypotheses.value.filter((cause) => statusOf(cause) === "ruled-out").length,
    );
    const checking = computed(() =>
      hypotheses.value.some((cause) => statusOf(cause) === "checking"),
    );
    const found = computed(() =>
      kidsOf(props.failure).some((cause) => statusOf(cause) === "confirmed"),
    );

    const selectedStatus = computed<CauseStatus | "failed">(() =>
      selected.value.id === props.failure.id ? "failed" : statusOf(selected.value),
    );
    const canAct = computed(() => props.onAction !== undefined && isRootCause(selected.value));

    const measurePanel = () => {
      const element = panelRef.value;
      if (!element) return;
      panelHeight.value = element.offsetHeight;
    };

    const instance = getCurrentInstance();
    onMounted(() => {
      const element = treeRef.value;
      if (!element) return;
      width.value = element.clientWidth;
      instance?.update();
      const observer = new ResizeObserver(() => {
        width.value = element.clientWidth;
      });
      observer.observe(element);
      onScopeDispose(() => observer.disconnect());
      measurePanel();
      const panel = panelRef.value;
      if (panel) {
        const panelObserver = new ResizeObserver(() => measurePanel());
        panelObserver.observe(panel);
        onScopeDispose(() => panelObserver.disconnect());
      }
    });

    watch(
      () => selected.value.id,
      () => {
        panelHeight.value = undefined;
        measurePanel();
      },
      { flush: "post" },
    );

    const focusedNode = computed(
      () => layout.value.nodes.find((node) => node.id === focused.value) ?? layout.value.nodes[0],
    );

    const focusCard = (id: string) => {
      focusId.value = id;
      cards.get(id)?.focus();
    };

    const move = (event: KeyboardEvent, target: PlacedNode | undefined) => {
      if (!target) return;
      event.preventDefault();
      focusCard(target.id);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const node = focusedNode.value;
      if (!node) return;
      const index = layout.value.nodes.indexOf(node);
      const siblings = node.siblings.slice().toSorted((a, b) => a.cx - b.cx);
      const sibling = siblings[siblings.indexOf(node)];
      const siblingIndex = sibling ? siblings.indexOf(sibling) : -1;
      const target = (() => {
        switch (event.key) {
          case "ArrowDown":
            return narrow.value ? layout.value.nodes[index + 1] : node.kids[0];
          case "ArrowUp":
            return narrow.value ? layout.value.nodes[index - 1] : node.parent;
          case "ArrowRight":
            return narrow.value ? node.kids[0] : siblings[siblingIndex + 1];
          case "ArrowLeft":
            return narrow.value ? node.parent : siblings[siblingIndex - 1];
          case "Home":
            return layout.value.nodes[0];
          case "End":
            return layout.value.nodes[layout.value.nodes.length - 1];
          case "Enter":
          case " ":
            event.preventDefault();
            pickedId.value = pickedId.value === node.id ? null : node.id;
            return undefined;
          case "Escape":
            if (pickedId.value !== null) {
              event.preventDefault();
              pickedId.value = null;
            }
            return undefined;
          default:
            return undefined;
        }
      })();
      move(event, target);
    };

    const select = (cause: Cause) => {
      pickedId.value = pickedId.value === cause.id ? null : cause.id;
    };

    const quiet = computed(() =>
      selected.value.id === props.failure.id
        ? found.value
          ? ""
          : hypotheses.value.length > 0
            ? `${tally(hypotheses.value.length)} to check.`
            : "No hypotheses yet."
        : statusOf(selected.value) === "checking"
          ? "Checking this now…"
          : "Not checked yet.",
    );

    const labelOf = (node: PlacedNode) => {
      const cause = node.cause;
      const status = statusOf(cause);
      if (node.depth === 0) {
        return `${cause.title}, failed${found.value ? ", root cause found" : checking.value ? ", investigating" : ""}`;
      }
      const said = isRootCause(cause) ? "root cause" : STATUS_WORD[status].toLowerCase();
      const kids = kidsOf(cause);
      const below =
        kids.length > 0 ? `, ${cause.gate === "and" ? "all" : "any"} of ${kids.length} below` : "";
      return `${cause.title}, ${said}${below}`;
    };

    const cardStyle = (node: PlacedNode): CSSProperties =>
      narrow.value
        ? withVars({ "--ui-rctc-depth": node.depth })
        : {
            left: `${node.cx - node.width / 2}px`,
            top: `${node.y}px`,
            width: `${node.width}px`,
          };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const renderTime = props.renderTime ?? defaultRenderTime;
      const offset = Math.max(0, ((width.value || layout.value.width) - layout.value.width) / 2);

      const cardNodes = layout.value.nodes.map((node) => {
        const cause = node.cause;
        const status = node.depth === 0 ? "failed" : statusOf(cause);
        const kids = kidsOf(cause);
        const dim = pickedId.value !== null && pickedId.value !== cause.id;
        const files = cause.files ?? [];
        return h(
          "div",
          {
            key: cause.id,
            ref: (element: unknown) => {
              const el = element as HTMLDivElement | null;
              if (el) cards.set(cause.id, el);
              else cards.delete(cause.id);
            },
            role: "treeitem",
            "aria-level": node.depth + 1,
            "aria-setsize": node.siblings.length,
            "aria-posinset": node.index + 1,
            "aria-selected": selected.value.id === cause.id,
            "aria-label": labelOf(node),
            tabindex: focused.value === cause.id ? 0 : -1,
            "data-id": cause.id,
            "data-status": status,
            "data-root": node.depth === 0 ? "" : undefined,
            "data-path": node.path ? "" : undefined,
            "data-dim": dim ? "" : undefined,
            class: "ui-rctc__card",
            style: cardStyle(node),
            onFocus: () => {
              focusId.value = cause.id;
            },
            onClick: () => select(cause),
          },
          [
            h("span", { class: "ui-rctc__card-top" }, [
              cause.icon ? h("span", { class: "ui-rctc__tile" }, [cause.icon]) : null,
              h("span", { class: "ui-rctc__name", dir: "auto", title: cause.title }, cause.title),
              narrow.value && kids.length > 0 ? Gate({ node, inline: true }) : null,
            ]),
            h("span", { class: "ui-rctc__files" }, [
              files.length > 0
                ? h("span", { class: "ui-rctc__file", title: files.join("\n") }, [
                    FileIcon(),
                    h("span", { class: "ui-rctc__file-name" }, fileName(files[0])),
                  ])
                : null,
              files.length > 1
                ? h("span", { class: "ui-rctc__file-more" }, `+${files.length - 1}`)
                : null,
            ]),
            h("span", { class: "ui-rctc__meta" }, [
              h("span", { class: "ui-rctc__glyph" }, [
                CauseGlyph({ status: status as CauseStatus | "failed" }),
              ]),
              node.depth === 0
                ? [
                    h("span", { class: "ui-rctc__badge", "data-kind": "failed" }, "Failed"),
                    h("span", { class: "ui-rctc__detail", dir: "auto" }, cause.detail),
                    found.value
                      ? h("span", { class: "ui-rctc__badge", "data-kind": "found" }, "Cause found")
                      : checking.value
                        ? h(
                            "span",
                            { class: "ui-rctc__state ui-rctc__state--live" },
                            "Investigating",
                          )
                        : null,
                  ]
                : isRootCause(cause)
                  ? h("span", { class: "ui-rctc__badge", "data-kind": "root" }, "Root cause")
                  : h(
                      "span",
                      {
                        class: cn(
                          "ui-rctc__state",
                          statusOf(cause) === "checking" && "ui-rctc__state--live",
                        ),
                        "data-status": statusOf(cause),
                      },
                      [
                        STATUS_WORD[statusOf(cause)],
                        statusOf(cause) !== "open" &&
                        statusOf(cause) !== "checking" &&
                        cause.at !== undefined
                          ? ` · ${renderTime(cause.at)}`
                          : null,
                      ],
                    ),
            ]),
          ],
        );
      });

      const evidence = selected.value.evidence;
      const panelFiles = selected.value.files ?? [];
      return h(
        "div",
        {
          class: cn("ui-rctc", props.className, attrClass as string | undefined),
          "data-narrow": narrow.value ? "" : undefined,
          ...rest,
        },
        [
          h("header", { class: "ui-rctc__head" }, [
            h("span", { class: "ui-rctc__mark" }, [
              h(
                "svg",
                {
                  width: "16",
                  height: "16",
                  viewBox: "0 0 16 16",
                  fill: "none",
                  "aria-hidden": "true",
                },
                [
                  h("path", {
                    d: "M8 5.2v2.3M4 10.5V8.6h8v1.9",
                    stroke: "currentColor",
                    "stroke-width": "1.5",
                    "stroke-linecap": "round",
                    "stroke-linejoin": "round",
                    opacity: "0.45",
                  }),
                  h("rect", {
                    x: "5.4",
                    y: "1.6",
                    width: "5.2",
                    height: "3.6",
                    rx: "1.2",
                    fill: "currentColor",
                  }),
                  h("circle", { cx: "4", cy: "12.4", r: "1.9", fill: "currentColor" }),
                  h("circle", { cx: "12", cy: "12.4", r: "1.9", fill: "currentColor" }),
                ],
              ),
            ]),
            h("span", { class: "ui-rctc__title", dir: "auto" }, props.title),
            h(
              "span",
              {
                class: "ui-rctc__live",
                "data-on": checking.value ? "" : undefined,
                "aria-hidden": !checking.value || undefined,
              },
              [CauseGlyph({ status: "checking" }), "Investigating"],
            ),
            h(
              "span",
              { class: "ui-rctc__sum", "aria-live": "polite" },
              summarize(hypotheses.value.length, ruledOut.value, narrow.value),
            ),
          ]),
          h(
            "div",
            {
              ref: treeRef,
              class: "ui-rctc__tree",
              role: "tree",
              "aria-label": `Why ${props.failure.title}`,
              style: narrow.value ? undefined : { height: `${layout.value.height}px` },
              onKeydown: onKeyDown,
            },
            [
              narrow.value
                ? null
                : [
                    h(
                      "svg",
                      {
                        class: "ui-rctc__lines",
                        width: width.value || layout.value.width,
                        height: layout.value.height,
                        "aria-hidden": "true",
                      },
                      [
                        layout.value.nodes
                          .filter((node) => node.depth > 0)
                          .map((node) =>
                            h("path", {
                              key: node.cause.id,
                              class: "ui-rctc__line",
                              "data-status": statusOf(node.cause),
                              d: edgePath(node, node.parent ?? node),
                              transform: `translate(${offset} 0)`,
                            }),
                          ),
                        layout.value.nodes
                          .filter((node) => node.depth > 0 && node.path)
                          .map((node) =>
                            h("path", {
                              key: `${node.cause.id}:path`,
                              class: "ui-rctc__line ui-rctc__line--path",
                              d: edgePath(node, node.parent ?? node),
                              pathLength: 1,
                              transform: `translate(${offset} 0)`,
                              style: withVars({
                                "--ui-rctc-step": layout.value.depth - node.depth,
                              }),
                            }),
                          ),
                      ],
                    ),
                    layout.value.nodes
                      .filter((node) => node.kids.length > 0)
                      .map((node) => Gate({ node, inline: false })),
                  ],
              cardNodes,
            ],
          ),
          h(
            "section",
            {
              class: "ui-rctc__panel",
              "aria-label": "Evidence",
              "aria-live": "polite",
              "data-status": selectedStatus.value,
              style:
                panelHeight.value === undefined ? undefined : { height: `${panelHeight.value}px` },
            },
            [
              h("div", { ref: panelRef, class: "ui-rctc__panel-in" }, [
                h("div", { class: "ui-rctc__panel-head" }, [
                  selected.value.icon
                    ? h("span", { class: "ui-rctc__tile" }, [selected.value.icon])
                    : h("span", { class: "ui-rctc__glyph" }, [
                        CauseGlyph({ status: selectedStatus.value }),
                      ]),
                  h("span", { class: "ui-rctc__panel-name", dir: "auto" }, selected.value.title),
                  selected.value.id !== props.failure.id
                    ? h("span", { class: "ui-rctc__panel-meta" }, [
                        isRootCause(selected.value)
                          ? "Root cause"
                          : STATUS_WORD[statusOf(selected.value)],
                        statusOf(selected.value) !== "open" &&
                        statusOf(selected.value) !== "checking" &&
                        selected.value.at !== undefined
                          ? ` · ${renderTime(selected.value.at)}`
                          : null,
                      ])
                    : null,
                ]),
                h(
                  "p",
                  {
                    class: cn(
                      "ui-rctc__verdict",
                      !selected.value.result && "ui-rctc__verdict--quiet",
                    ),
                  },
                  [selected.value.result || quiet.value],
                ),
                panelFiles.length
                  ? h(
                      "ul",
                      { class: "ui-rctc__panel-files", "aria-label": "Files" },
                      panelFiles.map((file, index) =>
                        h(
                          "li",
                          {
                            key: `${index}:${file}`,
                            class: "ui-rctc__file",
                            title: file,
                          },
                          [
                            FileIcon(),
                            h("span", { class: "ui-rctc__file-name", dir: "auto" }, file),
                          ],
                        ),
                      ),
                    )
                  : null,
                evidence
                  ? h("div", { class: "ui-rctc__evidence" }, [
                      h("span", { class: "ui-rctc__label" }, [
                        evidence.kind,
                        evidence.source
                          ? h("span", { class: "ui-rctc__source" }, evidence.source)
                          : null,
                      ]),
                      h(
                        "pre",
                        { class: "ui-rctc__code", tabindex: 0, "aria-label": evidence.kind },
                        evidence.content,
                      ),
                    ])
                  : null,
                canAct.value
                  ? h("div", { class: "ui-rctc__actions" }, [
                      h(
                        Button,
                        {
                          unstyled: true,
                          type: "button",
                          className: "ui-rctc__btn",
                          onClick: () => props.onAction?.(selected.value, "retry"),
                        },
                        () => "Retry from here",
                      ),
                      h(
                        Button,
                        {
                          unstyled: true,
                          type: "button",
                          className: "ui-rctc__btn ui-rctc__btn--primary",
                          onClick: () => props.onAction?.(selected.value, "fix"),
                        },
                        () => "Fix it",
                      ),
                    ])
                  : null,
              ]),
            ],
          ),
        ],
      );
    };
  },
});
