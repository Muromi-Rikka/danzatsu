import {
  computed,
  defineComponent,
  h,
  onMounted,
  onScopeDispose,
  onUpdated,
  shallowRef,
  useId,
  watch,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-crew/agent-crew.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Input } from "@danzatsu/agent-ui-vue/input";
import { Popover, PopoverContent } from "@danzatsu/agent-ui-vue/popover";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@danzatsu/agent-ui-vue/select";

export type TeamStatus = "active" | "idle" | "paused" | "waiting" | "done" | "failed";

export interface TeamTool {
  logo?: VNode | string | number | null;
  name: string;
}

export interface TeamRelay {
  id: string;
  from: string;
  to: string;
  label?: string;
}

export interface TeamAgent {
  id: string;
  name: string;
  status: TeamStatus;
  activity?: string;
  context?: number;
  contextLimit?: number;
  model?: string;
  modelLogo?: VNode | string | number | null;
  tools?: TeamTool[];
  last?: { from: string; text: string };
  task?: string;
  started?: number;
  ended?: number;
  cost?: number;
  logo?: VNode | string | number | null;
  children?: TeamAgent[];
}

export interface TeamProject {
  id: string;
  name: string;
  working?: number;
  attention?: number;
}

export type TeamSteerAction =
  | "message"
  | "pause"
  | "stop"
  | "resume"
  | "approve"
  | "decline"
  | "retry";

export interface AgentCrewProps {
  root: TeamAgent;
  relays?: TeamRelay[];
  title?: string;
  projects?: TeamProject[];
  project?: string;
  onProjectChange?: (id: string) => void;
  onSteer?: (agent: TeamAgent, action: TeamSteerAction, message?: string) => void;
  onSelect?: (agent: TeamAgent) => void;
  renderCost?: (amount: number) => string;
  className?: string;
}

const STATUS_LABEL: Record<TeamStatus, string> = {
  active: "Working",
  idle: "Idle",
  paused: "Paused",
  waiting: "Needs you",
  done: "Done",
  failed: "Failed",
};

const STEER_ANNOUNCE: Record<TeamSteerAction, string> = {
  message: "Sent to",
  pause: "Paused",
  resume: "Resumed",
  stop: "Stopped",
  retry: "Retrying",
  approve: "Approved for",
  decline: "Declined for",
};

const NO_RELAYS: TeamRelay[] = [];
const NO_PROJECTS: TeamProject[] = [];

const LEAD = "var(--ui-acrc-blue)";
const PALETTE = [
  "rgba(166, 81, 240, 0.85)",
  "rgba(20, 179, 240, 0.85)",
  "rgba(95, 200, 138, 0.9)",
  "rgba(238, 62, 158, 0.8)",
  "rgba(94, 106, 210, 0.85)",
] as const;
const MARK_DELAY = [0, 120, 240, 120, 240, 360, 240, 360, 480];
const RAIL = 44;
const LAYERS = 8;
const GLIDE_SCALE = 520;
const FLOOR_MS = 950;

function formatMoney(amount: number): string {
  if (amount > 0 && amount < 0.005) return "<$0.01";
  return `$${amount < 10 ? amount.toFixed(2) : Math.round(amount).toLocaleString("en-US")}`;
}

function formatClock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  if (total < 60) return `${total}s`;
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes}m ${String(total % 60).padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? `${hours}h ${String(minutes % 60).padStart(2, "0")}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

function formatTokens(count: number): string {
  if (count >= 1_000_000) return `${Number((count / 1_000_000).toFixed(1))}M`;
  if (count >= 1000) return `${Math.round(count / 1000)}k`;
  return `${Math.round(count)}`;
}

function clampContext(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function usedTokens(agent: TeamAgent): number {
  return clampContext(agent.context) * (agent.contextLimit ?? 0);
}

function flatPct(context?: number): number {
  return Math.round(clampContext(context) * 100);
}

function resting(status: TeamStatus): boolean {
  return status === "idle" || status === "done" || status === "paused";
}

function flatten(agent: TeamAgent): TeamAgent[] {
  const out: TeamAgent[] = [agent];
  for (const child of agent.children ?? []) out.push(...flatten(child));
  return out;
}

function depthBelow(agent: TeamAgent): number {
  const children = agent.children ?? [];
  if (children.length === 0) return 0;
  return Math.max(...children.map((child) => depthBelow(child) + 1));
}

function requiredWidth(children: TeamAgent[], card: number, indent: number): number {
  return (
    children.reduce((sum, child) => sum + card + indent * Math.max(1, depthBelow(child)), 0) +
    Math.max(0, children.length - 1) * 8
  );
}

/** Pixel mark: a 3×3 grid whose lit cells twinkle while the agent works. */
function patternOf(id: string): boolean[] {
  let seed = 0;
  for (const char of id) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  for (let attempt = 0; attempt < 64; attempt += 1) {
    const bits = (seed >> (attempt % 26)) & 63;
    const row = [0, 1, 2].flatMap((cell) => {
      const bit = (bits >> (cell * 2)) & 1;
      const next = (bits >> (cell * 2 + 1)) & 1;
      return [bit, next, bit];
    });
    if (row.filter(Boolean).length >= 5) return row.map(Boolean);
    seed = (seed * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1].map(Boolean);
}

const Mark = defineComponent({
  name: "CrewMark",
  props: {
    id: { type: String, required: true },
    busy: { type: Boolean, default: false },
  },
  setup(props) {
    const cells = computed(() => patternOf(props.id));
    return () =>
      h("span", { class: "ui-acrc__mark", "data-busy": props.busy ? "" : undefined }, [
        cells.value.map((on, index) =>
          h("i", {
            key: index,
            "data-on": on ? "" : undefined,
            style: { animationDelay: `${MARK_DELAY[index]}ms` },
          }),
        ),
      ]);
  },
});

function StatusGlyph(props: { status: TeamStatus }): VNode {
  if (props.status === "active") {
    return h(
      "svg",
      {
        class: "ui-acrc__spin",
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
          "stroke-width": "2.5",
        }),
        h("path", {
          d: "M12 3.5A8.5 8.5 0 0 1 20.5 12",
          stroke: "currentColor",
          "stroke-linecap": "round",
          "stroke-width": "2.5",
        }),
      ],
    );
  }
  if (props.status === "done") {
    return h(
      "svg",
      { width: 12, height: 12, viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
      [
        h("path", {
          d: "M5 14L8.5 17.5L19 6.5",
          stroke: "currentColor",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          "stroke-width": "2.4",
        }),
      ],
    );
  }
  if (props.status === "failed") {
    return h(
      "svg",
      { width: 12, height: 12, viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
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
          "stroke-linejoin": "round",
          "stroke-width": "2.2",
        }),
        h("path", {
          d: "M12 16.8V17",
          stroke: "currentColor",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          "stroke-width": "2.6",
        }),
      ],
    );
  }
  if (props.status === "paused") {
    return h(
      "svg",
      { width: 12, height: 12, viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
      [
        h("path", {
          d: "M9 6.5V17.5M15 6.5V17.5",
          stroke: "currentColor",
          "stroke-linecap": "round",
          "stroke-width": "2.6",
        }),
      ],
    );
  }
  if (props.status === "waiting") {
    return h(
      "svg",
      { width: 12, height: 12, viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
      [
        h("path", {
          d: "M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12Z",
          stroke: "currentColor",
          "stroke-width": "2",
        }),
        h("path", {
          d: "M12 7.5V12L14.5 14.5",
          stroke: "currentColor",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          "stroke-width": "2",
        }),
      ],
    );
  }
  return h(
    "svg",
    { width: 12, height: 12, viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [h("circle", { cx: 12, cy: 12, r: 3.5, fill: "currentColor" })],
  );
}

function FolderIcon(): VNode {
  return h(
    "svg",
    { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M2.5 7.5C2.5 6.12 3.62 5 5 5H8.9C9.5 5 10.07 5.27 10.45 5.74L11.6 7.2C11.98 7.67 12.55 7.94 13.15 7.94H19C20.38 7.94 21.5 9.06 21.5 10.44V16.5C21.5 17.88 20.38 19 19 19H5C3.62 19 2.5 17.88 2.5 16.5V7.5Z",
        stroke: "currentColor",
        "stroke-width": "1.6",
        "stroke-linejoin": "round",
      }),
    ],
  );
}

function ChevronIcon(): VNode {
  return h(
    "svg",
    {
      class: "ui-acrc__chev",
      width: 12,
      height: 12,
      viewBox: "0 0 24 24",
      fill: "none",
      "aria-hidden": "true",
    },
    [
      h("path", {
        d: "M18 9C18 9 13.58 15 12 15C10.42 15 6 9 6 9",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "1.8",
      }),
    ],
  );
}

function CheckIcon(): VNode {
  return h(
    "svg",
    { width: 12, height: 12, viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M5 14L8.5 17.5L19 6.5",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "2.2",
      }),
    ],
  );
}

function CloseIcon(): VNode {
  return h(
    "svg",
    { width: 12, height: 12, viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M18 6L6 18M6 6L18 18",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-width": "2",
      }),
    ],
  );
}

function ArrowIcon(props: { size: number }): VNode {
  return h(
    "svg",
    {
      width: props.size,
      height: props.size,
      viewBox: "0 0 24 24",
      fill: "none",
      "aria-hidden": "true",
    },
    [
      h("path", {
        d: "M5 5V10.5C5 12.433 6.567 14 8.5 14H19M19 14L15 10M19 14L15 18",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "1.8",
      }),
    ],
  );
}

function SendIcon(): VNode {
  return h(
    "svg",
    { width: 12, height: 12, viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M12 19V5M12 5L6 11M12 5L18 11",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "2.2",
      }),
    ],
  );
}

interface FloorShape {
  k: number;
  v1: [number, number];
  c: [number, number];
  l: [number, number];
  bottom: number;
  r: [number, number];
  v4: [number, number];
  v3: [number, number];
  m2: [number, number];
  m1: [number, number];
  v2: [number, number];
}

const FLOOR_BIG: FloorShape = {
  k: 1,
  v1: [926.8, 565.8],
  c: [302.1, 297.3],
  l: [291.3, 291.3],
  bottom: 1222.8,
  r: [3155.8, 361.3],
  v4: [2493.8, 565.8],
  v3: [2189.3, 565.8],
  m2: [1898.8, 428.8],
  m1: [1510.8, 428.8],
  v2: [1230.8, 565.8],
};

const FLOOR_SMALL: FloorShape = {
  k: 0.8427,
  v1: [781.039, 476.815],
  c: [254.588, 250.543],
  l: [245.486, 245.486],
  bottom: 1030.49,
  r: [2659.48, 304.477],
  v4: [2101.59, 476.815],
  v3: [1844.98, 476.815],
  m2: [1600.17, 361.361],
  m1: [1273.19, 361.361],
  v2: [1037.23, 476.815],
};

function floorPath(shape: FloorShape, phase: number): string {
  const wave = {
    l: 110 * Math.sin(phase),
    m: -110 * Math.sin(phase + 0.5),
    r: 110 * Math.sin(phase + 1),
    vL: 80 * Math.sin(phase + Math.PI / 2 + 0.25),
    vR: 80 * Math.sin(phase - Math.PI / 2 + 0.75),
  };
  const at = (point: [number, number], offset: number) => (point[1] + offset * shape.k).toFixed(1);
  return `M${shape.v1[0]} ${at(shape.v1, wave.vL)}C${shape.v1[0]} ${at(shape.v1, wave.vL)} ${shape.c[0]} ${at(shape.c, wave.l)} ${shape.l[0]} ${at(shape.l, wave.l)}V${shape.bottom}H${shape.r[0]}V${at(shape.r, wave.r)}L${shape.v4[0]} ${at(shape.v4, wave.vR)}H${shape.v3[0]}V${at(shape.v3, wave.vR)}L${shape.m2[0]} ${at(shape.m2, wave.m)}H${shape.m1[0]}V${at(shape.m1, wave.m)}L${shape.v2[0]} ${at(shape.v2, wave.vL)}H${shape.v1[0]}V${at(shape.v1, wave.vL)}Z`;
}

/** Gradient Floor: the colour bloom that rises through a card when a handoff lands on it. */
const GradientFloor = defineComponent({
  name: "CrewGradientFloor",
  props: {
    side: { type: String as PropType<"top" | "left" | "bottom">, required: true },
  },
  setup(props) {
    const uid = useId().replace(/:/g, "");
    const colorRef = shallowRef<SVGPathElement | null>(null);
    const lightRef = shallowRef<SVGPathElement | null>(null);

    onMounted(() => {
      if (typeof requestAnimationFrame !== "function") return;
      const start = performance.now();
      let frame = 0;
      const step = (now: number) => {
        const phase = ((now - start) / 1100) * Math.PI * 2;
        colorRef.value?.setAttribute("d", floorPath(FLOOR_BIG, phase));
        lightRef.value?.setAttribute("d", floorPath(FLOOR_SMALL, phase));
        if (now - start < FLOOR_MS) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
      onScopeDispose(() => cancelAnimationFrame(frame));
    });

    return () =>
      h("span", { class: "ui-acrc__got", "data-side": props.side, "aria-hidden": "true" }, [
        h("span", { class: "ui-acrc__floor" }, [
          h("span", { class: "ui-acrc__floor-turn" }, [
            h("span", { class: "ui-acrc__floor-rise" }, [
              h("span", { class: "ui-acrc__gf ui-acrc__gf--color" }, [
                h("span", { class: "ui-acrc__gf-bleed" }, [
                  h("svg", { viewBox: "0 0 3447.1 1514.1", preserveAspectRatio: "none" }, [
                    h("defs", null, [
                      h(
                        "linearGradient",
                        {
                          id: `${uid}-fill`,
                          x1: 1723.8,
                          y1: 423.3,
                          x2: 1723.8,
                          y2: 894.3,
                          gradientUnits: "userSpaceOnUse",
                        },
                        [
                          h("stop", { style: { stopColor: "var(--ui-acrc-floor-1)" } }),
                          h("stop", {
                            offset: 0.302885,
                            style: { stopColor: "var(--ui-acrc-floor-2)" },
                          }),
                          h("stop", {
                            offset: 0.673077,
                            style: { stopColor: "var(--ui-acrc-floor-3)" },
                          }),
                        ],
                      ),
                    ]),
                    h("path", {
                      ref: (node: unknown) => {
                        colorRef.value = node as SVGPathElement | null;
                      },
                      d: floorPath(FLOOR_BIG, 0),
                      fill: `url(#${uid}-fill)`,
                    }),
                  ]),
                ]),
              ]),
              h("span", { class: "ui-acrc__gf ui-acrc__gf--light" }, [
                h("span", { class: "ui-acrc__gf-bleed" }, [
                  h("svg", { viewBox: "0 0 2904.96 1275.97", preserveAspectRatio: "none" }, [
                    h("path", {
                      ref: (node: unknown) => {
                        lightRef.value = node as SVGPathElement | null;
                      },
                      d: floorPath(FLOOR_SMALL, 0),
                      fill: "#fff",
                      "fill-opacity": "0.8",
                    }),
                  ]),
                ]),
              ]),
            ]),
          ]),
        ]),
      ]);
  },
});

interface NodeCardProps {
  agent: TeamAgent;
  depth: number;
  color: string;
  open: string | null;
  roving: boolean;
  landing?: { n: number; side: "top" | "left" | "bottom" };
  onToggle: (agent: TeamAgent) => void;
  onFocusNode: (id: string) => void;
  onKeyDown: (event: KeyboardEvent, agent: TeamAgent) => void;
  register: (id: string, el: HTMLElement | null) => void;
}

const NodeCard = defineComponent({
  name: "CrewNodeCard",
  props: {
    agent: { type: Object as PropType<TeamAgent>, required: true },
    depth: { type: Number, required: true },
    color: { type: String, required: true },
    open: { type: String as PropType<string | null>, default: null },
    roving: { type: Boolean, default: false },
    landing: {
      type: Object as PropType<{ n: number; side: "top" | "left" | "bottom" }>,
      default: undefined,
    },
    onToggle: { type: Function as PropType<(agent: TeamAgent) => void>, required: true },
    onFocusNode: { type: Function as PropType<(id: string) => void>, required: true },
    onKeyDown: {
      type: Function as PropType<(event: KeyboardEvent, agent: TeamAgent) => void>,
      required: true,
    },
    register: {
      type: Function as PropType<(id: string, el: HTMLElement | null) => void>,
      required: true,
    },
  },
  setup(props) {
    return () => {
      const agent = props.agent;
      const pct = flatPct(agent.context);
      const tone = pct >= 95 ? "red" : pct >= 80 ? "orange" : undefined;
      const small = props.depth >= 2;
      const isOpen = props.open === agent.id;
      const tools = agent.tools ?? [];
      const shown = tools.length > 4 ? tools.slice(0, 3) : tools;
      const more = tools.length - shown.length;

      const foot =
        !small && (tools.length > 0 || agent.last)
          ? h("div", { class: "ui-acrc__foot" }, [
              tools.length > 0
                ? h("span", { class: "ui-acrc__tools", "aria-hidden": "true" }, [
                    shown.map((tool, index) =>
                      h("span", { key: index, class: "ui-acrc__tool" }, [tool.logo]),
                    ),
                    more > 0
                      ? h("span", { class: "ui-acrc__tool ui-acrc__tool--more" }, `+${more}`)
                      : null,
                  ])
                : null,
              agent.last
                ? h(
                    "span",
                    {
                      class: "ui-acrc__last",
                      dir: "auto",
                      title: `${agent.last.from}: ${agent.last.text}`,
                    },
                    [
                      h(ArrowIcon, { size: 11 }),
                      h("b", null, agent.last.from),
                      h("span", null, agent.last.text),
                    ],
                  )
                : null,
            ])
          : null;

      return h(
        "div",
        {
          ref: (node: unknown) => props.register(agent.id, node as HTMLElement | null),
          class: "ui-acrc__node",
          "data-status": agent.status,
          "data-rest": resting(agent.status) ? "" : undefined,
          "data-small": small ? "" : undefined,
          "data-open": isOpen ? "" : undefined,
          "aria-expanded": String(isOpen),
          "aria-haspopup": "dialog",
          tabindex: props.roving ? 0 : -1,
          "aria-label": `${agent.name}: ${STATUS_LABEL[agent.status]}${
            agent.activity ? `, ${agent.activity}` : ""
          }${agent.context === undefined ? "" : `, context ${pct}%`}`,
          style: withVars({ "--ui-acrc-c": props.color }),
          onClick: () => props.onToggle(agent),
          onFocusin: (event: FocusEvent) => {
            if (event.target !== event.currentTarget) return;
            props.onFocusNode(agent.id);
          },
          onKeydown: (event: KeyboardEvent) => props.onKeyDown(event, agent),
        },
        [
          props.landing
            ? h(GradientFloor, { key: props.landing.n, side: props.landing.side })
            : null,
          h("div", { class: "ui-acrc__top" }, [
            h("span", { class: "ui-acrc__avatar", "aria-hidden": "true" }, [
              agent.logo ?? h(Mark, { id: agent.id, busy: agent.status === "active" }),
            ]),
            h("span", { class: "ui-acrc__who" }, [
              h("span", { class: "ui-acrc__name", dir: "auto", title: agent.name }, agent.name),
              agent.model && !small
                ? h("span", { class: "ui-acrc__model", title: agent.model }, agent.model)
                : null,
            ]),
            h(
              "span",
              {
                class: "ui-acrc__status",
                "data-status": agent.status,
                "data-icon": small ? "" : undefined,
                title: small ? STATUS_LABEL[agent.status] : undefined,
              },
              [h(StatusGlyph, { status: agent.status }), small ? null : STATUS_LABEL[agent.status]],
            ),
          ]),
          h(
            "p",
            {
              class: "ui-acrc__act",
              dir: "auto",
              "data-live": agent.status === "active" ? "" : undefined,
              title: agent.activity,
            },
            agent.activity ?? "\u00a0",
          ),
          agent.context === undefined
            ? null
            : h("div", { class: "ui-acrc__ctx", "data-tone": tone }, [
                h("span", { class: "ui-acrc__meter", "aria-hidden": "true" }, [
                  h("i", { style: { width: `${pct}%` } }),
                ]),
                h(
                  "span",
                  { class: "ui-acrc__num" },
                  agent.contextLimit
                    ? `${formatTokens(usedTokens(agent))} / ${formatTokens(agent.contextLimit)}`
                    : `${pct}%`,
                ),
              ]),
          foot,
        ],
      );
    };
  },
});

interface LinkGeometry {
  id: string;
  d: string;
  dot: [number, number];
  rest: boolean;
  color: string | undefined;
}

interface Geometry {
  w: number;
  h: number;
  links: LinkGeometry[];
  sig: string;
}

const EMPTY_GEOMETRY: Geometry = { w: 0, h: 0, links: [], sig: "" };

interface Hop {
  id: string;
  back: boolean;
}

interface Flight {
  key: string;
  hops: Hop[];
  to: string;
}

interface PathHop {
  d: string | undefined;
  back: boolean;
  color: string | undefined;
}

const RelayLight = defineComponent({
  name: "CrewRelayLight",
  props: {
    hops: { type: Array as PropType<PathHop[]>, required: true },
    onArrive: { type: Function as PropType<() => void>, required: true },
    onDone: { type: Function as PropType<() => void>, required: true },
  },
  setup(props) {
    const layers: (SVGPathElement | null)[][] = [];

    onMounted(() => {
      let elapsed = 0;
      const animations: Animation[] = [];
      let failed = false;
      props.hops.forEach((hop, hopIndex) => {
        const paths = (layers[hopIndex] ?? []).filter(
          (path): path is SVGPathElement => path !== null,
        );
        const first = paths[0];
        if (!first || !hop.d) return;
        let length = 0;
        try {
          length = first.getTotalLength();
        } catch {
          failed = true;
          return;
        }
        const duration = Math.max(380, Math.min(GLIDE_SCALE * 1.4, (length / 160) * GLIDE_SCALE));
        paths.forEach((path, layer) => {
          if (typeof path.animate !== "function") {
            failed = true;
            return;
          }
          const dash = (RAIL * (LAYERS - layer)) / LAYERS;
          path.style.strokeDasharray = `${dash} ${length + 88}`;
          const shift = (offset: number) => -(offset - dash / 2);
          const limit = length + RAIL / 2;
          animations.push(
            path.animate(
              [
                { strokeDashoffset: shift(hop.back ? limit : -22), opacity: 1 },
                { strokeDashoffset: shift(hop.back ? -22 : limit), opacity: 1 },
              ],
              { duration, delay: elapsed, easing: "cubic-bezier(0.45, 0, 0.3, 1)", fill: "both" },
            ),
          );
        });
        elapsed += duration - 80;
      });

      if (failed || animations.length === 0) {
        props.onArrive();
        props.onDone();
        return;
      }
      const last = animations[animations.length - 1];
      if (!last) {
        props.onArrive();
        props.onDone();
        return;
      }
      const timer = window.setTimeout(() => props.onArrive(), Math.max(0, elapsed + 80 - 120));
      last.onfinish = () => props.onDone();
      onScopeDispose(() => {
        window.clearTimeout(timer);
        for (const animation of animations) animation.cancel();
      });
    });

    return () =>
      h("g", { class: "ui-acrc__light" }, [
        props.hops.map((hop, hopIndex) =>
          hop.d
            ? Array.from({ length: LAYERS }, (_, layer) =>
                h("path", {
                  key: `${hopIndex}-${layer}`,
                  ref: (node: unknown) => {
                    const row = layers[hopIndex] ?? [];
                    row[layer] = node as SVGPathElement | null;
                    layers[hopIndex] = row;
                  },
                  d: hop.d,
                  style: withVars({ "--ui-acrc-lc": hop.color }),
                }),
              )
            : null,
        ),
      ]);
  },
});

interface PanelProps {
  agent: TeamAgent;
  color: string;
  anchor: string | null;
  resolveNode: (id: string) => HTMLElement | null;
  renderCost: (amount: number) => string;
  onClose: () => void;
  onSteer?: (action: TeamSteerAction, message?: string) => void;
}

const TeamPanel = defineComponent({
  name: "CrewTeamPanel",
  props: {
    agent: { type: Object as PropType<TeamAgent>, required: true },
    color: { type: String, required: true },
    anchor: { type: String as PropType<string | null>, default: null },
    resolveNode: { type: Function as PropType<(id: string) => HTMLElement | null>, required: true },
    renderCost: { type: Function as PropType<(amount: number) => string>, required: true },
    onClose: { type: Function as PropType<() => void>, required: true },
    onSteer: {
      type: Function as PropType<(action: TeamSteerAction, message?: string) => void>,
      default: undefined,
    },
  },
  setup(props) {
    const panelRef = shallowRef<{ $el?: HTMLElement } | null>(null);
    const at = shallowRef<{ x: number; y: number; w: number; up: boolean } | null>(null);
    const compose = shallowRef(false);
    const draft = shallowRef("");
    const tick = shallowRef(Date.now());
    const inputRef = shallowRef<{ $el?: HTMLElement } | null>(null);

    const agent = () => props.agent;
    const pct = computed(() => flatPct(props.agent.context));
    const running = computed(
      () =>
        props.agent.started !== undefined &&
        props.agent.ended === undefined &&
        !resting(props.agent.status),
    );
    const cost = computed(() => (Number.isFinite(props.agent.cost) ? props.agent.cost : undefined));
    const elapsed = computed(() =>
      props.agent.started === undefined
        ? undefined
        : formatClock(
            (props.agent.ended ?? (running.value ? tick.value : props.agent.started)) -
              props.agent.started,
          ),
    );

    watch(
      running,
      (live, _previous, onCleanup) => {
        if (!live) return;
        const id = window.setInterval(() => {
          tick.value = Date.now();
        }, 1000);
        onCleanup(() => window.clearInterval(id));
      },
      { immediate: true, flush: "post" },
    );

    watch(
      compose,
      (open) => {
        if (open) inputRef.value?.$el?.focus();
      },
      { flush: "post" },
    );

    const actions =
      agent().status === "waiting"
        ? [
            { action: "decline" as const, label: "Decline", primary: false },
            { action: "approve" as const, label: "Approve", primary: true },
          ]
        : agent().status === "active"
          ? [
              { action: "pause" as const, label: "Pause", primary: false },
              { action: "stop" as const, label: "Stop", primary: false },
            ]
          : agent().status === "paused"
            ? [
                { action: "stop" as const, label: "Stop", primary: false },
                { action: "resume" as const, label: "Resume", primary: true },
              ]
            : agent().status === "failed"
              ? [{ action: "retry" as const, label: "Retry", primary: true }]
              : [];

    const place = () => {
      const el = (panelRef.value?.$el ?? null) as HTMLElement | null;
      const node = props.anchor ? props.resolveNode(props.anchor) : null;
      if (!el || !node) return;
      if (typeof el.showPopover === "function") {
        try {
          if (!el.matches(":popover-open")) el.showPopover();
        } catch {
          // Already in the top layer.
        }
      } else {
        el.style.display = "grid";
      }
      const rect = node.getBoundingClientRect();
      const height = el.offsetHeight;
      const section = el.closest(".ui-acrc")?.getBoundingClientRect();
      const limitBottom = Math.min(window.innerHeight - 8, section ? section.bottom : Infinity);
      const limitTop = Math.max(8, section ? section.top : -Infinity);
      const fitsBelow = rect.bottom + 6 + height <= limitBottom;
      const fitsAbove = rect.top - 6 - height >= limitTop;
      const up = !fitsBelow && (fitsAbove || rect.bottom + 6 + height > window.innerHeight - 8);
      const next = {
        x: Math.round(rect.left),
        y: Math.round(up ? rect.top - 6 - height : rect.bottom + 6),
        w: Math.round(rect.width),
        up,
      };
      const current = at.value;
      if (
        current &&
        current.x === next.x &&
        current.y === next.y &&
        current.w === next.w &&
        current.up === next.up
      ) {
        return;
      }
      at.value = next;
    };

    onMounted(() => {
      place();
      const onPlace = () => place();
      window.addEventListener("resize", onPlace);
      window.addEventListener("scroll", onPlace, true);
      onScopeDispose(() => {
        window.removeEventListener("resize", onPlace);
        window.removeEventListener("scroll", onPlace, true);
      });
    });
    onUpdated(place);

    return () => {
      const current = agent();
      const panelStyle = withVars({
        left: `${at.value?.x ?? 0}px`,
        top: `${at.value?.y ?? 0}px`,
        width: at.value ? `${at.value.w}px` : undefined,
        visibility: at.value ? undefined : "hidden",
        "--ui-acrc-c": props.color,
      });

      const chips =
        current.tools && current.tools.length > 0
          ? h("div", { class: "ui-acrc__panel-tools" }, [
              current.tools.map((tool) =>
                h("span", { key: tool.name, class: "ui-acrc__chip" }, [
                  h("span", { class: "ui-acrc__chip-logo", "aria-hidden": "true" }, [tool.logo]),
                  h("span", { dir: "auto" }, tool.name),
                ]),
              ),
            ])
          : null;

      const actionsView = props.onSteer
        ? compose.value
          ? h(
              "form",
              {
                class: "ui-acrc__say",
                onSubmit: (event: Event) => {
                  event.preventDefault();
                  const text = draft.value.trim();
                  if (!text) return;
                  props.onSteer?.("message", text);
                  draft.value = "";
                  compose.value = false;
                },
              },
              [
                h(Input, {
                  unstyled: true,
                  ref: inputRef,
                  className: "ui-acrc__say-input",
                  value: draft.value,
                  placeholder: `Tell ${current.name}…`,
                  "aria-label": `Message to ${current.name}`,
                  onValueChange: (value: string) => {
                    draft.value = value;
                  },
                  onKeydown: (event: KeyboardEvent) => {
                    if (event.key !== "Escape") return;
                    event.stopPropagation();
                    compose.value = false;
                  },
                }),
                h(
                  Button,
                  {
                    unstyled: true,
                    type: "submit",
                    className: "ui-acrc__btn",
                    "data-primary": "",
                    "data-icon": "",
                    "aria-label": "Send",
                    disabled: !draft.value.trim(),
                  },
                  { default: () => h(SendIcon) },
                ),
              ],
            )
          : h("div", { class: "ui-acrc__acts" }, [
              h(
                Button,
                {
                  unstyled: true,
                  type: "button",
                  className: "ui-acrc__btn",
                  onClick: () => {
                    compose.value = true;
                  },
                },
                { default: () => "Message" },
              ),
              actions.map((action) =>
                h(
                  Button,
                  {
                    key: action.action,
                    unstyled: true,
                    type: "button",
                    className: "ui-acrc__btn",
                    "data-primary": action.primary ? "" : undefined,
                    onClick: () => props.onSteer?.(action.action),
                  },
                  { default: () => action.label },
                ),
              ),
            ])
        : null;

      return h(
        Popover,
        {
          open: true,
          onOpenChange: (next: boolean) => {
            if (!next) props.onClose();
          },
        },
        {
          default: () =>
            h(
              PopoverContent,
              {
                unstyled: true,
                inline: true,
                ref: panelRef,
                className: "ui-acrc__panel",
                role: "dialog",
                "aria-label": `${current.name} – details`,
                "data-up": at.value?.up ? "" : undefined,
                style: panelStyle,
              },
              {
                default: () => [
                  h("div", { class: "ui-acrc__panel-head" }, [
                    h("span", { class: "ui-acrc__panel-name", dir: "auto" }, current.name),
                    h(
                      Button,
                      {
                        unstyled: true,
                        type: "button",
                        className: "ui-acrc__panel-close",
                        "aria-label": "Close",
                        onClick: props.onClose,
                      },
                      { default: () => h(CloseIcon) },
                    ),
                  ]),
                  current.task
                    ? h(
                        "p",
                        { class: "ui-acrc__panel-task", dir: "auto", title: current.task },
                        current.task,
                      )
                    : null,
                  current.model
                    ? h("div", { class: "ui-acrc__panel-tools" }, [
                        h("span", { class: "ui-acrc__chip", title: current.model }, [
                          current.modelLogo
                            ? h("span", { class: "ui-acrc__chip-logo", "aria-hidden": "true" }, [
                                current.modelLogo,
                              ])
                            : null,
                          h("span", { dir: "auto" }, current.model),
                        ]),
                      ])
                    : null,
                  elapsed.value !== undefined ||
                  cost.value !== undefined ||
                  current.context !== undefined
                    ? h("dl", { class: "ui-acrc__usage" }, [
                        elapsed.value !== undefined
                          ? h("div", null, [
                              h("dt", null, running.value ? "Running" : "Time"),
                              h("dd", null, elapsed.value),
                            ])
                          : null,
                        cost.value !== undefined
                          ? h("div", null, [
                              h("dt", null, "Cost"),
                              h("dd", null, props.renderCost(cost.value)),
                            ])
                          : null,
                        current.context !== undefined
                          ? h("div", null, [
                              h("dt", null, "Tokens"),
                              h(
                                "dd",
                                null,
                                current.contextLimit
                                  ? formatTokens(usedTokens(current))
                                  : `${pct.value}%`,
                              ),
                            ])
                          : null,
                      ])
                    : null,
                  chips,
                  current.last
                    ? h("p", { class: "ui-acrc__panel-last", dir: "auto" }, [
                        h(ArrowIcon, { size: 11 }),
                        h("span", null, [h("b", null, current.last.from), " ", current.last.text]),
                      ])
                    : null,
                  actionsView,
                ],
              },
            ),
        },
      );
    };
  },
});

const ProjectPicker = defineComponent({
  name: "CrewProjectPicker",
  props: {
    projects: { type: Array as PropType<TeamProject[]>, required: true },
    value: { type: String, default: undefined },
    onChange: { type: Function as PropType<(id: string) => void>, default: undefined },
  },
  setup(props) {
    const selected = computed(
      () => props.projects.find((item) => item.id === props.value) ?? props.projects[0],
    );
    return () => {
      if (!selected.value) return null;
      return h("div", { class: "ui-acrc__proj" }, [
        h(
          Select,
          {
            value: selected.value.id,
            items: props.projects.map((item) => ({ value: item.id, label: item.name })),
            onValueChange: (id: string | null) => {
              if (id && id !== selected.value?.id) props.onChange?.(id);
            },
          },
          {
            default: () => [
              h(
                SelectTrigger,
                {
                  unstyled: true,
                  className: "ui-acrc__proj-btn",
                  "aria-label": `Project: ${selected.value?.name}`,
                },
                {
                  default: () => [
                    h(FolderIcon),
                    h("span", { class: "ui-acrc__proj-name", dir: "auto" }, selected.value?.name),
                    h(ChevronIcon),
                  ],
                },
              ),
              h(
                SelectContent,
                { unstyled: true, className: "ui-acrc__proj-menu", "aria-label": "Projects" },
                {
                  default: () =>
                    props.projects.map((item) =>
                      h(
                        SelectItem,
                        {
                          unstyled: true,
                          key: item.id,
                          value: item.id,
                          className: "ui-acrc__proj-item",
                        },
                        {
                          default: () => [
                            h(FolderIcon),
                            h(
                              "span",
                              { class: "ui-acrc__proj-label", dir: "auto", title: item.name },
                              item.name,
                            ),
                            item.attention
                              ? h(
                                  "span",
                                  { class: "ui-acrc__proj-meta", "data-wait": "" },
                                  `${item.attention} needs you`,
                                )
                              : item.working
                                ? h(
                                    "span",
                                    { class: "ui-acrc__proj-meta" },
                                    `${item.working} working`,
                                  )
                                : null,
                            h("span", { class: "ui-acrc__proj-check" }, [
                              item.id === selected.value?.id ? h(CheckIcon) : null,
                            ]),
                          ],
                        },
                      ),
                    ),
                },
              ),
            ],
          },
        ),
      ]);
    };
  },
});

export const AgentCrew = defineComponent({
  name: "AgentCrew",
  inheritAttrs: false,
  props: {
    root: { type: Object as PropType<TeamAgent>, required: true },
    relays: { type: Array as PropType<TeamRelay[]>, default: () => NO_RELAYS },
    title: { type: String, default: "Agents" },
    projects: { type: Array as PropType<TeamProject[]>, default: () => NO_PROJECTS },
    project: { type: String, default: undefined },
    onProjectChange: { type: Function as PropType<(id: string) => void>, default: undefined },
    onSteer: {
      type: Function as PropType<
        (agent: TeamAgent, action: TeamSteerAction, message?: string) => void
      >,
      default: undefined,
    },
    onSelect: { type: Function as PropType<(agent: TeamAgent) => void>, default: undefined },
    renderCost: {
      type: Function as PropType<(amount: number) => string>,
      default: formatMoney,
    },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const open = shallowRef<string | null>(null);
    const roving = shallowRef(props.root.id);
    const geometry = shallowRef<Geometry>(EMPTY_GEOMETRY);
    const metrics = shallowRef<{ w: number; card: number; indent: number } | null>(null);
    const flights = shallowRef<Flight[]>([]);
    const landings = shallowRef<Record<string, { n: number; side: "top" | "left" | "bottom" }>>({});
    const announcement = shallowRef("");
    const nodes = new Map<string, HTMLElement>();
    const treeRef = shallowRef<HTMLDivElement | null>(null);
    let seen: Set<string> | null = null;
    let seenProject: string | undefined = undefined;

    const info = computed(() => {
      const color = new Map<string, string>();
      const parent = new Map<string, string>();
      const name = new Map<string, string>();
      const byId = new Map<string, TeamAgent>();
      const assign = (agent: TeamAgent, hue: string, up: string | undefined) => {
        color.set(agent.id, hue);
        name.set(agent.id, agent.name);
        byId.set(agent.id, agent);
        if (up !== undefined) parent.set(agent.id, up);
        for (const child of agent.children ?? []) assign(child, hue, agent.id);
      };
      assign(props.root, LEAD, undefined);
      (props.root.children ?? []).forEach((child, index) => {
        assign(child, PALETTE[index % PALETTE.length] ?? LEAD, props.root.id);
      });
      return { color, parent, name, byId };
    });

    const flat = computed(() => flatten(props.root));
    const rovingId = computed(() =>
      flat.value.some((agent) => agent.id === roving.value) ? roving.value : props.root.id,
    );

    const counts = computed(() => {
      let working = 0;
      let needs = 0;
      for (const agent of flat.value) {
        if (agent.status === "active") working += 1;
        if (agent.status === "waiting") needs += 1;
      }
      return { working, needs, total: flat.value.length };
    });

    const wide = computed(() => {
      const m = metrics.value;
      return !m || m.w >= requiredWidth(props.root.children ?? [], m.card, m.indent);
    });

    const register = (id: string, el: HTMLElement | null) => {
      if (el) nodes.set(id, el);
      else nodes.delete(id);
    };

    const measure = () => {
      const tree = treeRef.value;
      if (!tree) return;
      const box = tree.getBoundingClientRect();
      const scale = tree.offsetWidth ? box.width / tree.offsetWidth : 1;
      const rectOf = (el: Element) => {
        const rect = el.getBoundingClientRect();
        return {
          x: (rect.left - box.left) / scale,
          y: (rect.top - box.top) / scale,
          w: rect.width / scale,
          h: rect.height / scale,
        };
      };
      const links: LinkGeometry[] = [];
      const level = tree.querySelector(":scope > .ui-acrc__level");
      const levelY = level ? rectOf(level).y : null;
      const walk = (agent: TeamAgent, depth: number) => {
        const parentEl = nodes.get(agent.id);
        for (const child of agent.children ?? []) {
          const childEl = nodes.get(child.id);
          if (parentEl && childEl) {
            const parentBox = rectOf(parentEl);
            const childBox = rectOf(childEl);
            if (wide.value && depth === 0) {
              const center = parentBox.x + parentBox.w / 2;
              const bottom = parentBox.y + parentBox.h;
              const targetX = childBox.x + childBox.w / 2;
              const targetY = childBox.y;
              const mid = Math.round(bottom + ((levelY ?? targetY) - bottom) / 2);
              const delta = targetX - center;
              const direction = Math.sign(delta);
              const radiusIn = Math.max(0, Math.min(8, Math.abs(delta) / 2, (targetY - mid) / 2));
              const radiusOut = Math.max(
                0,
                Math.min(8, Math.abs(delta) / 2 - radiusIn, (mid - bottom) / 2),
              );
              const d =
                Math.abs(delta) < 12
                  ? `M${center} ${bottom}V${targetY}`
                  : `M${center} ${bottom}V${mid - radiusOut}Q${center} ${mid} ${center + direction * radiusOut} ${mid}H${targetX - direction * radiusIn}Q${targetX} ${mid} ${targetX} ${mid + radiusIn}V${targetY}`;
              links.push({
                id: `${agent.id}>${child.id}`,
                d,
                dot: [center, bottom],
                rest: resting(child.status),
                color: info.value.color.get(agent.id),
              });
            } else {
              const sourceX = parentBox.x + 21;
              const sourceY = parentBox.y + parentBox.h;
              const targetX = childBox.x;
              const targetY = childBox.y + 21;
              const radius = Math.max(
                0,
                Math.min(8, (targetX - sourceX) / 2, (targetY - sourceY) / 2),
              );
              const d =
                targetX - sourceX < 2
                  ? `M${sourceX} ${sourceY}V${childBox.y}`
                  : `M${sourceX} ${sourceY}V${targetY - radius}Q${sourceX} ${targetY} ${sourceX + radius} ${targetY}H${targetX}`;
              links.push({
                id: `${agent.id}>${child.id}`,
                d,
                dot: [sourceX, sourceY],
                rest: resting(child.status),
                color: info.value.color.get(agent.id),
              });
            }
          }
          walk(child, depth + 1);
        }
      };
      walk(props.root, 0);

      const boxes = [...nodes.values()].map(rectOf);
      const w = Math.ceil(Math.max(tree.clientWidth, ...boxes.map((entry) => entry.x + entry.w)));
      const h = Math.ceil(Math.max(tree.clientHeight, ...boxes.map((entry) => entry.y + entry.h)));
      const sig = JSON.stringify([links, w, h]);
      if (geometry.value.sig === sig) return;
      geometry.value = { w, h, links, sig };
    };

    onMounted(() => {
      measure();
      const tree = treeRef.value;
      if (!tree || typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(() => {
        const style = getComputedStyle(tree);
        const next = {
          w: tree.offsetWidth,
          card: parseFloat(style.getPropertyValue("--ui-acrc-card-w")) || 208,
          indent: parseFloat(style.getPropertyValue("--ui-acrc-indent")) || 28,
        };
        const current = metrics.value;
        if (
          !current ||
          current.w !== next.w ||
          current.card !== next.card ||
          current.indent !== next.indent
        ) {
          metrics.value = next;
        }
        measure();
      });
      observer.observe(tree);
      void document.fonts?.ready.then(() => measure());
      onScopeDispose(() => observer.disconnect());
    });
    onUpdated(measure);

    watch(
      () => props.project,
      () => {
        open.value = null;
      },
    );

    const closePanel = () => {
      const current = open.value;
      if (current) nodes.get(current)?.focus();
      open.value = null;
    };

    const toggle = (agent: TeamAgent) => {
      props.onSelect?.(agent);
      open.value = open.value === agent.id ? null : agent.id;
    };

    const focusIndex = (index: number) => {
      const length = flat.value.length;
      if (length === 0) return;
      const target = flat.value[((index % length) + length) % length];
      if (!target) return;
      roving.value = target.id;
      nodes.get(target.id)?.focus();
    };

    const onNodeKeyDown = (event: KeyboardEvent, agent: TeamAgent) => {
      if (event.target !== event.currentTarget) return;
      const index = flat.value.findIndex((item) => item.id === agent.id);
      if (event.key === "ArrowRight" || event.key === "ArrowDown") focusIndex(index + 1);
      else if (event.key === "ArrowLeft" || event.key === "ArrowUp") focusIndex(index - 1);
      else if (event.key === "Home") focusIndex(0);
      else if (event.key === "End") focusIndex(flat.value.length - 1);
      else if (event.key === "Enter" || event.key === " ") toggle(agent);
      else if (event.key === "Escape" && open.value) closePanel();
      else return;
      event.preventDefault();
    };

    const resolveNode = (id: string) => nodes.get(id) ?? null;

    watch(
      [() => props.relays, () => props.project, info, () => props.root.id],
      () => {
        const reduce =
          typeof window === "undefined"
            ? false
            : window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (!seen || seenProject !== props.project) {
          seenProject = props.project;
          seen = new Set(props.relays.map((relay) => relay.id));
          flights.value = [];
          landings.value = {};
          return;
        }
        const fresh = props.relays.filter((relay) => !seen?.has(relay.id));
        if (fresh.length === 0) return;
        for (const relay of fresh) seen.add(relay.id);

        const chainOf = (id: string) => {
          const path = [id];
          let cursor = info.value.parent.get(id);
          while (cursor) {
            path.push(cursor);
            cursor = info.value.parent.get(cursor);
          }
          return path;
        };

        const next: Flight[] = [];
        for (const relay of fresh) {
          if (!info.value.byId.has(relay.from) || !info.value.byId.has(relay.to)) continue;
          const fromChain = chainOf(relay.from);
          const toChain = chainOf(relay.to);
          const common = fromChain.find((id) => toChain.includes(id)) ?? props.root.id;
          const hops: Hop[] = [];
          for (let index = 0; fromChain[index] !== common; index += 1) {
            hops.push({ id: `${fromChain[index + 1]}>${fromChain[index]}`, back: true });
          }
          const forward = toChain.slice(0, toChain.indexOf(common)).toReversed();
          let cursor = common;
          for (const id of forward) {
            hops.push({ id: `${cursor}>${id}`, back: false });
            cursor = id;
          }
          next.push({ key: relay.id, hops, to: relay.to });
        }
        if (next.length === 0) return;

        const last = fresh[fresh.length - 1];
        if (!last) return;
        announcement.value = `${info.value.name.get(last.from) ?? last.from} handed to ${
          info.value.name.get(last.to) ?? last.to
        }${last.label ? `: ${last.label}` : ""}`;

        if (reduce) {
          const lands = { ...landings.value };
          for (const flight of next) {
            const previous = lands[flight.to];
            lands[flight.to] = { n: (previous?.n ?? 0) + 1, side: "bottom" };
          }
          landings.value = lands;
          return;
        }
        flights.value = [...flights.value, ...next];
      },
      { immediate: true, flush: "post" },
    );

    const sideOf = (flight: Flight): "top" | "left" | "bottom" => {
      const last = flight.hops[flight.hops.length - 1];
      if (!last || last.back) return "bottom";
      const source = last.id.split(">")[0];
      return wide.value && source === props.root.id ? "top" : "left";
    };

    const arrive = (flight: Flight) => {
      const side = sideOf(flight);
      const previous = landings.value[flight.to];
      landings.value = {
        ...landings.value,
        [flight.to]: { n: (previous?.n ?? 0) + 1, side },
      };
    };

    const finish = (flight: Flight) => {
      flights.value = flights.value.filter((item) => item.key !== flight.key);
    };

    const renderNode = (agent: TeamAgent, depth: number) =>
      h(NodeCard, {
        agent,
        depth,
        color: info.value.color.get(agent.id) ?? LEAD,
        open: open.value,
        roving: rovingId.value === agent.id,
        landing: landings.value[agent.id],
        onToggle: toggle,
        onFocusNode: (id: string) => {
          roving.value = id;
        },
        onKeyDown: onNodeKeyDown,
        register,
      });

    const renderHang = (agent: TeamAgent, depth: number): VNode =>
      h(
        "div",
        {
          key: agent.id,
          class: "ui-acrc__hang",
          role: "treeitem",
          "aria-label": agent.name,
          style:
            depth === 1 ? withVars({ "--ui-acrc-col": Math.max(1, depthBelow(agent)) }) : undefined,
        },
        [
          renderNode(agent, depth),
          (agent.children ?? []).length > 0
            ? h(
                "div",
                { class: "ui-acrc__below", role: "group" },
                (agent.children ?? []).map((child) => renderHang(child, depth + 1)),
              )
            : null,
        ],
      );

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const heading = props.title || "Agents";
      const openAgent = open.value ? info.value.byId.get(open.value) : undefined;
      const linksById = new Map(geometry.value.links.map((link) => [link.id, link]));

      const dots = new Map<
        string,
        { at: [number, number]; rest: boolean; color: string | undefined }
      >();
      for (const link of geometry.value.links) {
        const key = link.dot.join(",");
        const previous = dots.get(key);
        dots.set(key, {
          at: link.dot,
          rest: previous ? previous.rest && link.rest : link.rest,
          color: link.color,
        });
      }

      const steer =
        props.onSteer && openAgent
          ? (action: TeamSteerAction, message?: string) => {
              props.onSteer?.(openAgent, action, message);
              announcement.value = `${STEER_ANNOUNCE[action]} ${openAgent.name}${message ? `: ${message}` : ""}`;
            }
          : undefined;

      const projectKey = props.project ?? "";

      return h(
        "section",
        {
          ...rest,
          class: cn("ui-acrc", props.className, attrClass as string | undefined),
          "data-wide": wide.value ? "" : undefined,
          "aria-label": heading,
        },
        [
          h("header", { class: "ui-acrc__bar" }, [
            props.projects.length > 0
              ? h(ProjectPicker, {
                  projects: props.projects,
                  value: props.project ?? props.projects[0]?.id,
                  onChange: props.onProjectChange,
                })
              : h("span", { class: "ui-acrc__title", dir: "auto", title: heading }, heading),
            h("span", { class: "ui-acrc__sum" }, [
              counts.value.working > 0
                ? h("span", { class: "ui-acrc__sum-run" }, `${counts.value.working} working`)
                : null,
              counts.value.needs > 0
                ? h("span", { class: "ui-acrc__sum-wait" }, `${counts.value.needs} needs you`)
                : null,
              h(
                "span",
                null,
                counts.value.total === 1 ? "1 agent" : `${counts.value.total} agents`,
              ),
            ]),
          ]),
          h(
            "div",
            {
              class: "ui-acrc__tree",
              role: "tree",
              "aria-label": heading,
              ref: (node: unknown) => {
                treeRef.value = node as HTMLDivElement | null;
              },
            },
            [
              h(
                "svg",
                {
                  class: "ui-acrc__links",
                  width: geometry.value.w,
                  height: geometry.value.h,
                  "aria-hidden": "true",
                },
                [
                  geometry.value.links.map((link) =>
                    h("path", {
                      key: `${projectKey}:${link.id}`,
                      d: link.d,
                      pathLength: 1,
                      class: "ui-acrc__link",
                      "data-rest": link.rest ? "" : undefined,
                      style: withVars({ "--ui-acrc-lc": link.color }),
                    }),
                  ),
                  flights.value.map((flight) =>
                    h(RelayLight, {
                      key: flight.key,
                      hops: flight.hops.map((hop) => ({
                        d: linksById.get(hop.id)?.d,
                        back: hop.back,
                        color: linksById.get(hop.id)?.color,
                      })),
                      onArrive: () => arrive(flight),
                      onDone: () => finish(flight),
                    }),
                  ),
                ],
              ),
              h(
                "svg",
                {
                  class: "ui-acrc__links ui-acrc__dots",
                  width: geometry.value.w,
                  height: geometry.value.h,
                  "aria-hidden": "true",
                },
                [
                  [...dots.values()].map((dot) =>
                    h("circle", {
                      key: dot.at.join(","),
                      cx: dot.at[0],
                      cy: dot.at[1],
                      r: 3,
                      class: "ui-acrc__dot",
                      "data-rest": dot.rest ? "" : undefined,
                      style: withVars({ "--ui-acrc-lc": dot.color }),
                    }),
                  ),
                ],
              ),
              h(
                "div",
                {
                  key: `root-${projectKey}`,
                  class: "ui-acrc__root",
                  role: "treeitem",
                  "aria-label": props.root.name,
                },
                [renderNode(props.root, 0)],
              ),
              (props.root.children ?? []).length > 0
                ? h(
                    "div",
                    { key: `level-${projectKey}`, class: "ui-acrc__level", role: "group" },
                    (props.root.children ?? []).map((child) => renderHang(child, 1)),
                  )
                : null,
              openAgent
                ? h(TeamPanel, {
                    key: openAgent.id,
                    agent: openAgent,
                    color: info.value.color.get(openAgent.id) ?? LEAD,
                    anchor: open.value,
                    resolveNode,
                    renderCost: props.renderCost,
                    onClose: closePanel,
                    onSteer: steer,
                  })
                : null,
            ],
          ),
          h("div", { class: "ui-acrc__sr", "aria-live": "polite" }, announcement.value),
        ],
      );
    };
  },
});
