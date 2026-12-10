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
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/agent-router/agent-router.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type RouterStatus = "active" | "idle" | "waiting" | "done" | "failed" | "paused";
export type RouterRequestStatus = "new" | "routing" | "routed" | "escalated" | "done";
export type RouterChannel = "email" | "chat" | "ticket" | "call" | "slack";

export interface RouterTag {
  label: string;
  color?: string;
}

export interface RouterAgent {
  id: string;
  name: string;
  model?: string;
  status?: RouterStatus;
  activity?: string;
  load?: number;
  queue?: number;
  human?: boolean;
  color?: string;
  logo?: VNode | string | number | null;
}

export interface RouterRequest {
  id: string;
  title: string;
  from?: string;
  channel?: RouterChannel;
  icon?: VNode | string | number | null;
  preview?: string;
  status: RouterRequestStatus;
  to?: string;
  confidence?: number;
  scores?: Record<string, number>;
  reason?: string;
  working?: string;
  tags?: (string | RouterTag)[];
}

export interface AgentRouterProps {
  router: RouterAgent;
  agents: RouterAgent[];
  requests: RouterRequest[];
  layout?: "lanes" | "columns";
  modelLogo?: VNode | string | number | null;
  max?: number;
  onReroute?: (request: RouterRequest, agentId: string) => void;
  onSelect?: (request: RouterRequest) => void;
  title?: string;
  status?: RouterRequestStatus;
  channel?: RouterChannel;
  className?: string;
}

type CardKey = string;

interface Edge {
  key: string;
  d: string;
}

interface Geometry {
  width: number;
  height: number;
  edges: Edge[];
  dots: { x: number; y: number }[];
  human: { left: number; top: number } | null;
}

const WORD: Record<RouterStatus, string> = {
  active: "Active",
  idle: "Idle",
  waiting: "Waiting",
  done: "Done",
  failed: "Failed",
  paused: "Paused",
};

const REQUEST_WORD: Record<RouterRequestStatus, string> = {
  new: "New",
  routing: "Routing",
  routed: "Routed",
  escalated: "Needs a person",
  done: "Done",
};

const CHANNEL_WORD: Record<RouterChannel, string> = {
  email: "Email",
  chat: "Chat",
  ticket: "Ticket",
  call: "Call",
  slack: "Slack",
};

const MARK_COLORS = ["#0060e2", "#8a5cf6", "#14b3f0", "#f79009", "#e04cc4", "#5fc88a"];

function hashOf(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function pixelsOf(id: string): boolean[] {
  const hash = hashOf(id);
  return Array.from({ length: 9 }, (_, index) => ((hash >>> (index * 3)) & 7) > 2);
}

function bend(x1: number, y1: number, x2: number, y2: number): string {
  const radius = 8;
  const midX = x1 + (x2 - x1) / 2;
  const dy = y2 - y1;
  if (Math.abs(dy) < 0.5) return `M ${x1} ${y1}H ${x2}`;
  const dir = dy > 0 ? 1 : -1;
  return `M ${x1} ${y1}H ${midX - radius}Q ${midX} ${y1} ${midX} ${y1 + dir * radius}V ${y2 - dir * radius}Q ${midX} ${y2} ${midX + radius} ${y2}H ${x2}`;
}

function nodeState(status: RouterRequestStatus): string {
  if (status === "routing") return "active";
  if (status === "escalated") return "waiting";
  if (status === "routed" || status === "done") return "done";
  return "idle";
}

function PixelMark(id: string, busy?: boolean, person?: boolean): VNode {
  const cells = pixelsOf(id).map((on, index) => ({
    key: `${index}`,
    on,
    delay: ((index % 3) + Math.floor(index / 3)) * 120,
  }));
  return h(
    "span",
    {
      class: "ui-artrc__mark",
      "data-busy": busy ? "" : undefined,
      "data-person": person ? "" : undefined,
    },
    cells.map((cell) =>
      h("i", {
        key: cell.key,
        "data-on": cell.on ? "" : undefined,
        style: { animationDelay: `${cell.delay}ms` },
      }),
    ),
  );
}

function ArrowIcon(): VNode {
  return h(
    "svg",
    { width: "12", height: "12", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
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

function IdleIcon(): VNode {
  return h(
    "svg",
    { width: "12", height: "12", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("circle", {
        cx: "12",
        cy: "12",
        r: "8.5",
        stroke: "currentColor",
        "stroke-width": "2.2",
        "stroke-dasharray": "3.2 3.48",
        "stroke-linecap": "round",
        transform: "rotate(-12 12 12)",
      }),
    ],
  );
}

function SpinnerIcon(): VNode {
  return h(
    "svg",
    {
      class: "ui-artrc__spin",
      width: "12",
      height: "12",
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
        "stroke-width": "2.2",
      }),
      h("path", {
        d: "M12 3.5A8.5 8.5 0 0 1 20.5 12",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-width": "2.2",
      }),
    ],
  );
}

function ChannelIcon(channel?: RouterChannel): VNode {
  if (channel === "chat") {
    return h(
      "svg",
      { width: "13", height: "13", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
      [
        h("path", {
          d: "M8.5 14.5H15.5M8.5 9.5H12",
          stroke: "currentColor",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          "stroke-width": "1.6",
        }),
        h("path", {
          d: "M14.1706 20.8905C18.3536 20.6125 21.6856 17.2332 21.9598 12.9909C22.0134 12.1607 22.0134 11.3009 21.9598 10.4707C21.6856 6.22838 18.3536 2.84913 14.1706 2.57107C12.7435 2.47621 11.2536 2.47641 9.8294 2.57107C5.64639 2.84913 2.31441 6.22838 2.04024 10.4707C1.98659 11.3009 1.98659 12.1607 2.04024 12.9909C2.1401 14.536 2.82343 15.9666 3.62791 17.1746C4.09501 18.0203 3.78674 19.0758 3.30021 19.9978C2.94941 20.6626 2.77401 20.995 2.91484 21.2351C3.05568 21.4752 3.37026 21.4829 3.99943 21.4982C5.24367 21.5285 6.08268 21.1757 6.74868 20.6846C7.1264 20.4061 7.31527 20.2668 7.44544 20.2508C7.5756 20.2348 7.83177 20.3403 8.34401 20.5513C8.8044 20.7409 9.33896 20.8579 9.8294 20.8905C11.2536 20.9852 12.7435 20.9854 14.1706 20.8905Z",
          stroke: "currentColor",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          "stroke-width": "1.6",
        }),
      ],
    );
  }
  if (channel === "ticket") {
    return h(
      "svg",
      { width: "13", height: "13", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
      [
        h("path", {
          d: "M2.46433 9.34375C2.21579 9.34375 1.98899 9.14229 2.00041 8.87895C2.06733 7.33687 2.25481 6.33298 2.78008 5.53884C3.08228 5.08196 3.45765 4.68459 3.88923 4.36468C5.05575 3.5 6.70139 3.5 9.99266 3.5H14.0074C17.2986 3.5 18.9443 3.5 20.1108 4.36468C20.5424 4.68459 20.9177 5.08196 21.2199 5.53884C21.7452 6.33289 21.9327 7.33665 21.9996 8.87843C22.011 9.14208 21.7839 9.34375 21.5351 9.34375C20.1493 9.34375 19.0259 10.533 19.0259 12C19.0259 13.467 20.1493 14.6562 21.5351 14.6562C21.7839 14.6562 22.011 14.8579 21.9996 15.1216C21.9327 16.6634 21.7452 17.6671 21.2199 18.4612C20.9177 18.918 20.5424 19.3154 20.1108 19.6353C18.9443 20.5 17.2986 20.5 14.0074 20.5H9.99266C6.70139 20.5 5.05575 20.5 3.88923 19.6353C3.45765 19.3154 3.08228 18.918 2.78008 18.46C2.25481 17.6671 2.06733 16.6634 2.00041 15.1216C1.98899 14.8579 2.21579 14.6562 2.46433 14.6562C3.85013 14.6562 4.97408 13.467 4.97408 12C4.97408 10.533 3.85013 9.34375 2.46433 9.34375Z",
          stroke: "currentColor",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          "stroke-width": "1.6",
        }),
        h("path", {
          d: "M9 3.5L9 20.5",
          stroke: "currentColor",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          "stroke-width": "1.6",
        }),
      ],
    );
  }
  if (channel === "call") {
    return h(
      "svg",
      { width: "13", height: "13", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
      [
        h("path", {
          d: "M7.2 3.5H5.4A1.9 1.9 0 0 0 3.5 5.6C3.5 13.6 10.4 20.5 18.4 20.5A1.9 1.9 0 0 0 20.3 18.6V16.8L15.8 15.2L14 17.4C11.4 16.1 7.9 12.6 6.6 10L8.8 8.2Z",
          stroke: "currentColor",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          "stroke-width": "1.6",
        }),
      ],
    );
  }
  if (channel === "slack") {
    return h(
      "svg",
      { width: "13", height: "13", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
      [
        h("path", {
          d: "M9.5 3.5H6.5M9.5 3.5V13M9.5 3.5H12.5M3.5 9.5V6.5M3.5 9.5H13M3.5 9.5V12.5M20.5 9.5H11M20.5 9.5V6.5M20.5 9.5V12.5M14.5 20.5H11M14.5 20.5V11M14.5 20.5H17.5M9.5 14.5H13M9.5 14.5V17.5",
          stroke: "currentColor",
          "stroke-linecap": "round",
          "stroke-width": "1.6",
        }),
      ],
    );
  }
  return h(
    "svg",
    { width: "13", height: "13", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M2 6L8.91302 9.91697C11.4616 11.361 12.5384 11.361 15.087 9.91697L22 6",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "1.6",
      }),
      h("path", {
        d: "M2.01577 13.4756C2.08114 16.5412 2.11383 18.0739 3.24496 19.2094C4.37608 20.3448 5.95033 20.3843 9.09883 20.4634C11.0393 20.5122 12.9607 20.5122 14.9012 20.4634C18.0497 20.3843 19.6239 20.3448 20.755 19.2094C21.8862 18.0739 21.9189 16.5412 21.9842 13.4756C22.0053 12.4899 22.0053 11.5101 21.9842 10.5244C21.9189 7.45886 21.8862 5.92609 20.755 4.79066C19.6239 3.65523 18.0497 3.61568 14.9012 3.53657C12.9607 3.48781 11.0393 3.48781 9.09882 3.53656C5.95033 3.61566 4.37608 3.65521 3.24495 4.79065C2.11382 5.92608 2.08114 7.45885 2.01576 10.5244C1.99474 11.5101 1.99475 12.4899 2.01577 13.4756Z",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "1.6",
      }),
    ],
  );
}

function CloseIcon(): VNode {
  return h(
    "svg",
    { width: "10", height: "10", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M6 6L18 18M18 6L6 18",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-width": "2",
      }),
    ],
  );
}

function Floor(side: "top" | "left"): VNode {
  return h("span", { class: "ui-artrc__got", "data-side": side, "aria-hidden": "true" }, [
    h("span", { class: "ui-artrc__floor" }, [
      h("span", { class: "ui-artrc__floor-turn" }, [
        h("span", { class: "ui-artrc__floor-rise" }, [
          h("span", { class: "ui-artrc__gf ui-artrc__gf--color" }, [
            h("span", { class: "ui-artrc__gf-bleed" }, [
              h(
                "svg",
                { viewBox: "0 0 2864.5 931.5", preserveAspectRatio: "none", "aria-hidden": "true" },
                [
                  h("ellipse", {
                    cx: "1432",
                    cy: "900",
                    rx: "1480",
                    ry: "600",
                    fill: "var(--ui-artrc-floor-1)",
                  }),
                  h("ellipse", {
                    cx: "1432",
                    cy: "1010",
                    rx: "1080",
                    ry: "470",
                    fill: "var(--ui-artrc-floor-2)",
                  }),
                  h("ellipse", {
                    cx: "1432",
                    cy: "1120",
                    rx: "680",
                    ry: "350",
                    fill: "var(--ui-artrc-floor-3)",
                  }),
                ],
              ),
            ]),
          ]),
          h("span", { class: "ui-artrc__gf ui-artrc__gf--light" }, [
            h("span", { class: "ui-artrc__gf-bleed" }, [
              h(
                "svg",
                { viewBox: "0 0 2414 785", preserveAspectRatio: "none", "aria-hidden": "true" },
                [
                  h("ellipse", {
                    cx: "1207",
                    cy: "760",
                    rx: "980",
                    ry: "460",
                    fill: "var(--ui-artrc-light)",
                    opacity: "0.55",
                  }),
                ],
              ),
            ]),
          ]),
        ]),
      ]),
    ]),
  ]);
}

function onActivate(action: () => void): (event: KeyboardEvent) => void {
  return (event: KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    event.stopPropagation();
    action();
  };
}

function fromLine(request: RouterRequest): string {
  return [request.from, request.channel ? CHANNEL_WORD[request.channel] : null]
    .filter(Boolean)
    .join(" · ");
}

function agentLabel(agent: RouterAgent): string {
  const head = agent.model ? `${agent.name}, ${agent.model}` : agent.name;
  let tail = WORD[agent.status ?? "idle"];
  if (agent.activity) tail += `, ${agent.activity}`;
  return `${head}: ${tail}`;
}

function renderPixel(agent: RouterAgent, busy?: boolean): VNode {
  return h("span", { class: "ui-artrc__avatar", "aria-hidden": "true" }, [
    PixelMark(agent.id, busy, agent.human),
  ]);
}

function renderStatus(
  status: RouterRequestStatus | RouterStatus,
  word: string,
  iconOnly: boolean,
): VNode {
  const icon = status === "active" ? SpinnerIcon() : IdleIcon();
  if (iconOnly) {
    return h(
      "span",
      { class: "ui-artrc__status", "data-status": status, "data-icon": "", title: word },
      [icon],
    );
  }
  return h("span", { class: "ui-artrc__status", "data-status": status }, word);
}

export const AgentRouter = defineComponent({
  name: "AgentRouter",
  inheritAttrs: false,
  props: {
    router: { type: Object as PropType<RouterAgent>, required: true },
    agents: { type: Array as PropType<RouterAgent[]>, required: true },
    requests: { type: Array as PropType<RouterRequest[]>, required: true },
    layout: { type: String as PropType<"lanes" | "columns">, default: "lanes" },
    modelLogo: {
      type: [Object, String, Number] as PropType<VNode | string | number | null>,
      default: undefined,
    },
    max: { type: Number, default: 4 },
    onReroute: {
      type: Function as PropType<(request: RouterRequest, agentId: string) => void>,
      default: undefined,
    },
    onSelect: { type: Function as PropType<(request: RouterRequest) => void>, default: undefined },
    title: { type: String, default: undefined },
    status: { type: String as PropType<RouterRequestStatus>, default: undefined },
    channel: { type: String as PropType<RouterChannel>, default: undefined },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const uid = useId().replace(/[:]/g, "");
    const name = computed(() => props.title ?? "Agent router");
    const section = shallowRef<HTMLElement | null>(null);
    const map = shallowRef<HTMLDivElement | null>(null);
    const panelRef = shallowRef<HTMLDivElement | null>(null);
    const lightRef = shallowRef<SVGPathElement | null>(null);
    const nodes = new Map<string, HTMLElement>();
    let seen: string | null = null;
    const wide = shallowRef(false);
    const geo = shallowRef<Geometry | null>(null);
    const focusKey = shallowRef<CardKey | null>(null);
    const looked = shallowRef<string | null>(null);
    const panel = shallowRef<{ id: string; anchor: CardKey } | null>(null);
    const said = shallowRef("");
    const flash = shallowRef<{ edge: "in" | "out"; to?: string; n: number } | null>(null);

    const team = computed(() => props.agents.filter((agent) => !agent.human));
    const people = computed(() => props.agents.filter((agent) => agent.human));
    const top = computed(
      () =>
        props.requests.find(
          (request) => request.status === "new" || request.status === "routing",
        ) ??
        props.requests[0] ??
        null,
    );
    const shown = computed(() =>
      props.layout === "lanes"
        ? top.value
          ? [top.value]
          : []
        : props.requests.slice(0, Math.max(1, props.max)),
    );

    const nameIn = (id: string | undefined): string => {
      if (!id) return "";
      if (id === props.router.id || id === "router") return props.router.name;
      return props.agents.find((agent) => agent.id === id)?.name ?? id;
    };

    const colorOf = (agent: RouterAgent): string => {
      if (agent.color) return agent.color;
      if (agent.human) return "var(--ui-artrc-ink)";
      const index = team.value.indexOf(agent);
      return MARK_COLORS[(index < 0 ? 0 : index) % MARK_COLORS.length]!;
    };

    const queueOf = (agentId: string): RouterRequest[] =>
      props.requests.filter(
        (request) =>
          request.to === agentId &&
          (request.status === "routed" ||
            request.status === "escalated" ||
            request.status === "done"),
      );

    const order = computed(() => {
      const keys: CardKey[] = [];
      for (const request of shown.value) keys.push(`req:${request.id}`);
      keys.push("router");
      for (const agent of team.value) {
        keys.push(`agent:${agent.id}`);
        for (const item of queueOf(agent.id)) keys.push(`mail:${item.id}`);
      }
      return keys;
    });

    const activeKey = computed(() =>
      focusKey.value && order.value.includes(focusKey.value)
        ? focusKey.value
        : (order.value[0] ?? null),
    );
    const openRequest = computed(() =>
      panel.value
        ? (props.requests.find((request) => request.id === panel.value?.id) ?? null)
        : null,
    );

    const counts = computed(() => ({
      routing: props.requests.filter((request) => request.status === "routing").length,
      escalated: props.requests.filter((request) => request.status === "escalated").length,
      routed: props.requests.filter((request) => request.status === "routed").length,
    }));

    const setNode = (key: CardKey) => (element: unknown) => {
      if (element) nodes.set(key, element as HTMLElement);
      else nodes.delete(key);
    };

    /* ── layout measurement ──────────────────────────────────────────── */

    const signature = computed(
      () =>
        `${props.layout}|${wide.value ? 1 : 0}|${shown.value.map((item) => item.id).join(",")}|${team.value
          .map((item) => item.id)
          .join(",")}|${props.requests.map((item) => `${item.id}:${item.status}`).join(",")}`,
    );
    let measured = "";
    let measureCleanup: (() => void) | undefined;

    const setupMeasure = (): (() => void) | undefined => {
      const element = map.value;
      if (!element || typeof ResizeObserver === "undefined") return undefined;

      const measure = (): void => {
        const box = element.getBoundingClientRect();
        // Preview panes and library cards render a fixed layout scaled down by a
        // CSS transform. `getBoundingClientRect` reports the transformed box, so
        // divide by the scale: the SVG coordinates are layout pixels.
        const scale = element.offsetWidth ? box.width / element.offsetWidth : 1;
        const at = (key: string) => {
          const node = nodes.get(key);
          if (!node) return null;
          const rect = node.getBoundingClientRect();
          return {
            left: (rect.left - box.left) / scale,
            top: (rect.top - box.top) / scale,
            right: (rect.right - box.left) / scale,
            bottom: (rect.bottom - box.top) / scale,
            cx: (rect.left - box.left + rect.width / 2) / scale,
            cy: (rect.top - box.top + rect.height / 2) / scale,
          };
        };
        const next: Geometry = {
          width: Math.round(box.width / scale),
          height: Math.round(box.height / scale),
          edges: [],
          dots: [],
          human: null,
        };
        const dot = (x: number, y: number): void => {
          if (!next.dots.some((item) => Math.abs(item.x - x) < 0.5 && Math.abs(item.y - y) < 0.5))
            next.dots.push({ x, y });
        };
        const hub = at("router");
        if (props.layout === "lanes") {
          const first = shown.value[0] ? at(`req:${shown.value[0]!.id}`) : null;
          if (first && hub) {
            next.edges.push({ key: "in", d: `M ${first.cx} ${first.bottom}V ${hub.top}` });
            dot(first.cx, first.bottom);
          }
          if (hub) {
            for (const agent of team.value) {
              const lane = at(`agent:${agent.id}`);
              if (!lane) continue;
              const dx = lane.cx - hub.cx;
              const mid = hub.bottom + 20;
              const radius = 8;
              const d =
                Math.abs(dx) < 0.5
                  ? `M ${hub.cx} ${hub.bottom}V ${lane.top}`
                  : `M ${hub.cx} ${hub.bottom}V ${mid - radius}Q ${hub.cx} ${mid} ${hub.cx + (dx > 0 ? radius : -radius)} ${mid}H ${lane.cx - (dx > 0 ? radius : -radius)}Q ${lane.cx} ${mid} ${lane.cx} ${mid + radius}V ${lane.top}`;
              next.edges.push({ key: `out:${agent.id}`, d });
            }
            if (team.value.length) dot(hub.cx, hub.bottom);
            next.human = { left: hub.right + 44, top: hub.cy };
            dot(hub.right, hub.cy);
          }
        } else {
          for (const request of shown.value) {
            const node = at(`req:${request.id}`);
            if (!node || !hub) continue;
            next.edges.push({
              key: `in:${request.id}`,
              d: bend(node.right, node.cy, hub.left, hub.cy),
            });
            dot(node.right, node.cy);
          }
          if (hub) {
            for (const agent of team.value) {
              const lane = at(`agent:${agent.id}`);
              if (!lane) continue;
              next.edges.push({
                key: `out:${agent.id}`,
                d: bend(hub.right, hub.cy, lane.left, lane.cy),
              });
            }
            if (team.value.length) dot(hub.right, hub.cy);
            next.human = { left: hub.right + 44, top: hub.cy };
          }
        }
        const mark = JSON.stringify(next);
        if (mark !== measured) {
          measured = mark;
          geo.value = next;
        }
      };

      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      for (const node of nodes.values()) observer.observe(node);
      window.addEventListener("resize", measure);
      return () => {
        observer.disconnect();
        window.removeEventListener("resize", measure);
      };
    };

    onMounted(() => {
      measureCleanup = setupMeasure();
    });
    watch(
      signature,
      () => {
        measureCleanup?.();
        measureCleanup = setupMeasure();
      },
      { flush: "post" },
    );
    onScopeDispose(() => measureCleanup?.());

    onMounted(() => {
      const element = section.value;
      if (!element || typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (entry) wide.value = entry.contentRect.width >= 560;
      });
      observer.observe(element);
      onScopeDispose(() => observer.disconnect());
    });

    /* ── light ───────────────────────────────────────────────────────── */

    const flashSignature = computed(() =>
      props.requests
        .map((request) => `${request.id}:${request.status}:${request.to ?? ""}`)
        .join("|"),
    );
    seen = flashSignature.value;

    watch(
      flashSignature,
      (current) => {
        const previous = seen;
        seen = current;
        if (previous === null || previous === current) return undefined;
        const routing = props.requests.find((request) => request.status === "routing");
        const settled = props.requests.find(
          (request) =>
            (request.status === "routed" || request.status === "escalated") && request.to,
        );
        const next = routing
          ? { edge: "in" as const, n: Date.now() }
          : settled
            ? { edge: "out" as const, to: settled.to, n: Date.now() }
            : null;
        const timer = setTimeout(() => {
          flash.value = next;
        }, 0);
        return () => clearTimeout(timer);
      },
      { flush: "post" },
    );

    watch(
      flash,
      (value) => {
        if (!value) return undefined;
        const timer = setTimeout(() => {
          flash.value = null;
        }, 1100);
        return () => clearTimeout(timer);
      },
      { flush: "post" },
    );

    watch(
      flash,
      (value) => {
        if (!value) return undefined;
        let message: string | null = null;
        if (value.edge === "in") {
          const routing = props.requests.find((request) => request.status === "routing");
          if (routing) message = `${routing.title} is with ${props.router.name}.`;
        } else {
          const settled = props.requests.find(
            (request) =>
              request.to === value.to &&
              (request.status === "routed" || request.status === "escalated"),
          );
          if (settled) {
            const sure =
              typeof settled.confidence === "number"
                ? `, ${Math.round(settled.confidence * 100)}% sure`
                : "";
            message = `${settled.title} went to ${nameIn(settled.to)}${sure}.`;
          }
        }
        if (!message) return undefined;
        const text = message;
        const timer = setTimeout(() => {
          said.value = text;
        }, 0);
        return () => clearTimeout(timer);
      },
      { flush: "post" },
    );

    const lightEdge = computed(() =>
      flash.value ? (flash.value.edge === "in" ? "in" : `out:${flash.value.to}`) : null,
    );
    const lightPath = computed(() =>
      lightEdge.value
        ? (geo.value?.edges.find(
            (edge) =>
              edge.key === lightEdge.value ||
              (flash.value?.edge === "in" && edge.key.startsWith("in")),
          )?.d ?? null)
        : null,
    );

    watch(
      [flash, lightPath],
      () => {
        const path = lightRef.value;
        if (!path || !flash.value || !lightPath.value) return undefined;
        if (typeof path.getTotalLength !== "function" || typeof path.animate !== "function")
          return undefined;
        const total = path.getTotalLength();
        if (!total) return undefined;
        const animation = path.animate(
          [
            { strokeDasharray: `0 ${total}`, strokeDashoffset: 0, opacity: 0 },
            { opacity: 1, offset: 0.12 },
            {
              strokeDasharray: `${total * 0.24} ${total}`,
              strokeDashoffset: -total * 0.18,
              opacity: 1,
              offset: 0.8,
            },
            { strokeDasharray: `0 ${total}`, strokeDashoffset: -total * 0.42, opacity: 0 },
          ],
          { duration: 1000, easing: "cubic-bezier(0.32, 0.72, 0.24, 1)", fill: "forwards" },
        );
        return () => animation.cancel();
      },
      { flush: "post" },
    );

    /* ── panel ───────────────────────────────────────────────────────── */

    const closePanel = (): void => {
      const anchor = panel.value?.anchor;
      panel.value = null;
      if (anchor) nodes.get(anchor)?.focus();
    };

    const showPanel = (request: RouterRequest, anchor: CardKey): void => {
      const current = panel.value;
      panel.value = current?.id === request.id ? null : { id: request.id, anchor };
      if (current?.id !== request.id) props.onSelect?.(request);
    };

    watch(
      panel,
      (value) => {
        if (!value) return undefined;
        const element = panelRef.value;
        if (!element) return undefined;
        if (typeof element.showPopover === "function" && !element.matches(":popover-open")) {
          element.showPopover();
        }
        const anchor = nodes.get(value.anchor);
        const rect = anchor?.getBoundingClientRect();
        const width = element.offsetWidth;
        const height = element.offsetHeight || 160;
        const pad = 8;
        const gap = 6;
        if (!rect) return undefined;
        const spaceBelow = window.innerHeight - rect.bottom - pad;
        const spaceAbove = rect.top - pad;
        let side: "up" | "right" | "left" | undefined;
        let topPx: number;
        let left: number;
        if (height + gap > spaceBelow && height + gap > spaceAbove) {
          side = window.innerWidth - rect.right - pad >= width + gap ? "right" : "left";
          left = side === "right" ? rect.right + gap : Math.max(pad, rect.left - width - gap);
          topPx = Math.min(
            Math.max(pad, rect.top),
            Math.max(pad, window.innerHeight - height - pad),
          );
        } else if (spaceBelow >= height + gap) {
          topPx = rect.bottom + gap;
          left = rect.left + rect.width / 2 - width / 2;
        } else {
          side = "up";
          topPx = Math.max(pad, rect.top - height - gap);
          left = rect.left + rect.width / 2 - width / 2;
        }
        left = Math.min(Math.max(pad, left), Math.max(pad, window.innerWidth - width - pad));
        element.style.left = `${left}px`;
        element.style.top = `${topPx}px`;
        element.dataset.side = side ?? "down";
        element.focus();
        return undefined;
      },
      { flush: "post" },
    );

    watch(
      panel,
      (value) => {
        if (!value) return undefined;
        const onKey = (event: KeyboardEvent): void => {
          if (event.key === "Escape") {
            event.preventDefault();
            closePanel();
          }
        };
        const onPointer = (event: PointerEvent): void => {
          const target = event.target;
          const element = panelRef.value;
          if (!(target instanceof Node) || !element) return;
          if (element.contains(target)) return;
          if (panel.value && nodes.get(panel.value.anchor)?.contains(target)) return;
          closePanel();
        };
        document.addEventListener("keydown", onKey);
        document.addEventListener("pointerdown", onPointer);
        return () => {
          document.removeEventListener("keydown", onKey);
          document.removeEventListener("pointerdown", onPointer);
        };
      },
      { flush: "post" },
    );

    /* ── keyboard ────────────────────────────────────────────────────── */

    const move = (key: CardKey): void => {
      focusKey.value = key;
      nodes.get(key)?.focus();
    };

    const onMapKeyDown = (event: KeyboardEvent): void => {
      const current = order.value.findIndex((key) => nodes.get(key) === document.activeElement);
      const index = current >= 0 ? current : order.value.indexOf(activeKey.value ?? "");
      const previous = (offset: number): void => {
        move(order.value[(index + offset + order.value.length) % order.value.length]!);
      };
      switch (event.key) {
        case "ArrowLeft":
        case "ArrowUp":
          event.preventDefault();
          previous(-1);
          return;
        case "ArrowRight":
        case "ArrowDown":
          event.preventDefault();
          previous(1);
          return;
        case "Home":
          event.preventDefault();
          move(order.value[0]!);
          return;
        case "End":
          event.preventDefault();
          move(order.value[order.value.length - 1]!);
          return;
        case "Enter":
        case " ": {
          const key = order.value[index];
          if (!key) return;
          event.preventDefault();
          if (key === "router") return;
          if (key.startsWith("agent:")) {
            toggleLook(key.slice(6));
            return;
          }
          const id = key.slice(key.indexOf(":") + 1);
          const request = props.requests.find((item) => item.id === id);
          if (request) showPanel(request, key);
          return;
        }
        case "Escape":
          if (panel.value) closePanel();
          else if (looked.value) looked.value = null;
          return;
        default:
      }
    };

    const toggleLook = (agentId: string): void => {
      looked.value = looked.value === agentId ? null : agentId;
    };

    /* ── render pieces ───────────────────────────────────────────────── */

    const modelRow = (
      model: string | undefined,
      logo: VNode | string | number | null | undefined,
    ): VNode | null => {
      if (!model) return null;
      const mark = logo ?? props.modelLogo;
      return h("span", { class: "ui-artrc__model", title: model }, [
        mark ? h("span", { class: "ui-artrc__model-logo", "aria-hidden": "true" }, [mark]) : null,
        h("span", { dir: "auto" }, model),
      ]);
    };

    const requestLabel = (request: RouterRequest): string => {
      const head = request.from ? `${request.title}, from ${request.from}` : request.title;
      let tail = REQUEST_WORD[request.status];
      if (request.to) tail += `, to ${nameIn(request.to)}`;
      if (typeof request.confidence === "number")
        tail += `, ${Math.round(request.confidence * 100)}% sure`;
      return `${head}: ${tail}`;
    };

    const pickStyle = (color: string): Record<string, string> => ({ "--ui-artrc-c": color });

    const renderRequest = (request: RouterRequest, key: CardKey): VNode => {
      const open = panel.value?.id === request.id;
      const lit = flash.value?.edge === "in" && top.value?.id === request.id;
      return h(
        "div",
        {
          key: request.id,
          class: "ui-artrc__node",
          "data-kind": "request",
          "data-status": nodeState(request.status),
          "data-rest": request.status === "new" || request.status === "routing" ? undefined : "",
          "data-open": open ? "" : undefined,
          "aria-expanded": open,
          "aria-haspopup": "dialog",
          tabindex: activeKey.value === key ? 0 : -1,
          "aria-label": requestLabel(request),
          style: pickStyle("var(--ui-artrc-blue)"),
          ref: setNode(key),
          onFocus: () => {
            focusKey.value = key;
          },
          onClick: () => showPanel(request, key),
          onKeydown: onActivate(() => showPanel(request, key)),
        },
        [
          lit ? Floor("top") : null,
          h("div", { class: "ui-artrc__top" }, [
            h("span", { class: "ui-artrc__avatar", "aria-hidden": "true" }, [
              request.icon ?? ChannelIcon(request.channel),
            ]),
            h("span", { class: "ui-artrc__who" }, [
              h(
                "span",
                { class: "ui-artrc__name", dir: "auto", title: request.title },
                request.title,
              ),
              request.from
                ? h(
                    "span",
                    { class: "ui-artrc__model", dir: "auto", title: request.from },
                    request.from,
                  )
                : null,
            ]),
            renderStatus(request.status, REQUEST_WORD[request.status], false),
          ]),
          request.preview
            ? h(
                "p",
                { class: "ui-artrc__act", dir: "auto", title: request.preview },
                request.preview,
              )
            : null,
          h("div", { class: "ui-artrc__foot" }, [
            h("span", { class: "ui-artrc__last" }, [
              h("span", { dir: "auto" }, request.to ? nameIn(request.to) : "In the queue"),
            ]),
          ]),
        ],
      );
    };

    const renderMail = (request: RouterRequest, agent: RouterAgent): VNode => {
      const key: CardKey = `mail:${request.id}`;
      const open = panel.value?.id === request.id;
      const sure =
        typeof request.confidence === "number" ? Math.round(request.confidence * 100) : null;
      const tags = (request.tags ?? [])
        .slice(0, 3)
        .map((tag) => (typeof tag === "string" ? { label: tag } : tag));
      const label = `${request.title}${request.from ? `, from ${fromLine(request)}` : ""}, in ${agent.name}'s inbox${sure !== null ? `, ${sure}% sure` : ""}`;
      return h(
        "div",
        {
          key: request.id,
          class: "ui-artrc__mail",
          "data-status": request.status,
          "data-open": open ? "" : undefined,
          "aria-expanded": open,
          "aria-haspopup": "dialog",
          tabindex: activeKey.value === key ? 0 : -1,
          "aria-label": label,
          ref: setNode(key),
          onFocus: () => {
            focusKey.value = key;
          },
          onClick: () => showPanel(request, key),
          onKeydown: onActivate(() => showPanel(request, key)),
        },
        [
          h(
            "span",
            { class: "ui-artrc__mail-title", dir: "auto", title: request.title },
            request.title,
          ),
          h("span", { class: "ui-artrc__mail-meta" }, [
            h("span", { class: "ui-artrc__mail-icon", "aria-hidden": "true" }, [
              request.icon ?? ChannelIcon(request.channel),
            ]),
            h("span", { class: "ui-artrc__mail-from", dir: "auto", title: fromLine(request) }, [
              fromLine(request),
            ]),
            sure !== null ? h("b", { "data-warn": sure < 50 ? "" : undefined }, `${sure}%`) : null,
          ]),
          tags.length
            ? h("span", { class: "ui-artrc__mail-tags" }, [
                ...tags.map((tag) =>
                  h(
                    "span",
                    {
                      key: tag.label,
                      class: "ui-artrc__mail-tag",
                      "data-color": tag.color ? "" : undefined,
                      dir: "auto",
                      title: tag.label,
                      style: tag.color ? { "--ui-artrc-t": tag.color } : undefined,
                    },
                    tag.label,
                  ),
                ),
              ])
            : null,
        ],
      );
    };

    const renderAgent = (agent: RouterAgent): VNode => {
      const key: CardKey = `agent:${agent.id}`;
      const open = looked.value === agent.id;
      const lit = flash.value?.edge === "out" && flash.value.to === agent.id;
      const queue = queueOf(agent.id);
      const count = agent.queue ?? queue.length;
      const dim = looked.value !== null && !open;
      return h("div", { class: "ui-artrc__lane", role: "listitem", key: agent.id }, [
        h(
          "div",
          {
            class: "ui-artrc__node",
            "data-kind": "agent",
            "data-status": agent.status ?? "idle",
            "data-rest": lit ? undefined : "",
            "data-dim": dim ? "" : undefined,
            "data-open": open ? "" : undefined,
            "aria-pressed": open,
            tabindex: activeKey.value === key ? 0 : -1,
            "aria-label": agentLabel(agent),
            style: pickStyle(colorOf(agent)),
            ref: setNode(key),
            onFocus: () => {
              focusKey.value = key;
            },
            onClick: () => toggleLook(agent.id),
            onKeydown: onActivate(() => toggleLook(agent.id)),
          },
          [
            lit ? Floor(props.layout === "lanes" ? "top" : "left") : null,
            h("div", { class: "ui-artrc__top" }, [
              renderPixel(agent, agent.status === "active"),
              h("span", { class: "ui-artrc__who" }, [
                h("span", { class: "ui-artrc__name", dir: "auto", title: agent.name }, agent.name),
                modelRow(agent.model, agent.logo),
              ]),
              renderStatus(agent.status ?? "idle", WORD[agent.status ?? "idle"], true),
            ]),
            agent.activity
              ? h(
                  "p",
                  { class: "ui-artrc__act", dir: "auto", title: agent.activity },
                  agent.activity,
                )
              : null,
            h("div", { class: "ui-artrc__ctx" }, [
              h("span", { class: "ui-artrc__meter", "aria-hidden": "true" }, [
                h("i", {
                  style: {
                    width: `${Math.round(Math.min(1, Math.max(0, agent.load ?? 0)) * 100)}%`,
                  },
                }),
              ]),
              h("span", { class: "ui-artrc__num" }, `${count} in queue`),
            ]),
            h("div", { class: "ui-artrc__foot" }, [
              h("span", { class: "ui-artrc__last", title: queue[0]?.title }, [
                ArrowIcon(),
                h("span", { dir: "auto" }, queue[0]?.title ?? "Nothing yet"),
              ]),
            ]),
          ],
        ),
        h(
          "div",
          {
            class: "ui-artrc__inbox",
            "aria-label": `${agent.name}'s task queue`,
            "data-dim": dim ? "" : undefined,
          },
          [
            h("div", { class: "ui-artrc__inbox-head" }, [
              h("span", null, "Task queue"),
              h("span", { class: "ui-artrc__inbox-n" }, queue.length),
            ]),
            queue.length
              ? h("ul", { class: "ui-artrc__inbox-list" }, [
                  ...queue.map((request) =>
                    h("li", { key: request.id }, [renderMail(request, agent)]),
                  ),
                ])
              : h("p", { class: "ui-artrc__inbox-empty" }, "No tasks yet"),
          ],
        ),
      ]);
    };

    const renderRouter = (): VNode => {
      const lit = flash.value?.edge === "in";
      const status = props.router.status ?? "idle";
      const last = props.requests.find(
        (request) => request.to && request.status !== "new" && request.status !== "routing",
      );
      const reading = top.value && top.value.status === "routing" ? top.value : last;
      const sure =
        typeof reading?.confidence === "number" ? Math.round(reading.confidence * 100) : null;
      const label = `${props.router.model ? `${props.router.name}, ${props.router.model}` : props.router.name}: ${WORD[status]}${props.router.activity ? `, ${props.router.activity}` : ""}`;
      return h(
        "div",
        {
          class: "ui-artrc__node",
          "data-kind": "router",
          "data-status": status,
          "data-rest": lit ? undefined : "",
          tabindex: activeKey.value === "router" ? 0 : -1,
          "aria-label": label,
          style: pickStyle("var(--ui-artrc-blue)"),
          ref: setNode("router"),
          onFocus: () => {
            focusKey.value = "router";
          },
        },
        [
          lit ? Floor("top") : null,
          h("div", { class: "ui-artrc__top" }, [
            renderPixel(props.router, status === "active" || counts.value.routing > 0),
            h("span", { class: "ui-artrc__who" }, [
              h(
                "span",
                { class: "ui-artrc__name", dir: "auto", title: props.router.name },
                props.router.name,
              ),
              modelRow(props.router.model, props.router.logo),
            ]),
            renderStatus(status, WORD[status], false),
          ]),
          props.router.activity
            ? h(
                "p",
                {
                  class: "ui-artrc__act",
                  dir: "auto",
                  title: props.router.activity,
                  "data-live": status === "active" ? "" : undefined,
                },
                props.router.activity,
              )
            : null,
          h(
            "div",
            {
              class: "ui-artrc__ctx",
              "data-tone": sure !== null && sure < 50 ? "orange" : undefined,
            },
            [
              h("span", { class: "ui-artrc__meter", "aria-hidden": "true" }, [
                h("i", { style: { width: `${sure ?? 0}%` } }),
              ]),
              h(
                "span",
                { class: "ui-artrc__num" },
                sure !== null ? `${sure}% sure` : "No score yet",
              ),
            ],
          ),
          h("div", { class: "ui-artrc__foot" }, [
            h("span", { class: "ui-artrc__last", title: last?.title }, [
              ArrowIcon(),
              h("span", { dir: "auto" }, last?.title ?? "Nothing yet"),
            ]),
          ]),
        ],
      );
    };

    const human = computed(() => people.value[0]);
    const humanCount = computed(() =>
      human.value
        ? props.requests.filter(
            (request) => request.to === human.value!.id && request.status === "escalated",
          ).length
        : 0,
    );

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const currentGeo = geo.value;
      const dots = (currentGeo?.dots ?? []).map((dot) =>
        h("circle", {
          key: `${dot.x}:${dot.y}`,
          cx: dot.x,
          cy: dot.y,
          r: "3",
          class: "ui-artrc__dot",
          "data-rest": flash.value ? undefined : "",
        }),
      );

      return h(
        "section",
        {
          ...rest,
          class: cn("ui-artrc", props.className, attrClass as string | undefined),
          "data-wide": wide.value ? "" : undefined,
          "aria-label": name.value,
          ref: section,
        },
        [
          h("header", { class: "ui-artrc__bar" }, [
            h("span", { class: "ui-artrc__title", dir: "auto", title: name.value }, name.value),
            h("span", { class: "ui-artrc__sum" }, [
              counts.value.routing
                ? h("span", { class: "ui-artrc__sum-run" }, `${counts.value.routing} routing`)
                : null,
              counts.value.escalated
                ? h("span", { class: "ui-artrc__sum-wait" }, `${counts.value.escalated} need you`)
                : null,
              counts.value.routed ? h("span", null, `${counts.value.routed} routed`) : null,
            ]),
          ]),
          h(
            "div",
            {
              class: "ui-artrc__map",
              "data-layout": props.layout,
              role: "group",
              "aria-label": name.value,
              ref: map,
              onKeydown: onMapKeyDown,
            },
            [
              h(
                "svg",
                {
                  class: "ui-artrc__links",
                  width: currentGeo?.width ?? 0,
                  height: currentGeo?.height ?? 0,
                  "aria-hidden": "true",
                },
                [
                  currentGeo?.human
                    ? h(
                        "mask",
                        {
                          id: `${uid}-out`,
                          maskUnits: "userSpaceOnUse",
                          x: currentGeo.human.left - 48,
                          y: currentGeo.human.top - 8,
                          width: Math.max(0, currentGeo.width - currentGeo.human.left + 48),
                          height: "16",
                        },
                        [
                          h(
                            "linearGradient",
                            {
                              id: `${uid}-gone`,
                              gradientUnits: "userSpaceOnUse",
                              x1: currentGeo.human.left - 44,
                              x2: currentGeo.width,
                              y1: "0",
                              y2: "0",
                            },
                            [
                              h("stop", { offset: "0.25", "stop-color": "#fff" }),
                              h("stop", { offset: "1", "stop-color": "#fff", "stop-opacity": "0" }),
                            ],
                          ),
                          h("rect", {
                            x: currentGeo.human.left - 48,
                            y: currentGeo.human.top - 8,
                            width: Math.max(0, currentGeo.width - currentGeo.human.left + 48),
                            height: "16",
                            fill: `url(#${uid}-gone)`,
                          }),
                        ],
                      )
                    : null,
                  ...(currentGeo?.edges ?? []).map((edge) =>
                    h("path", { key: `ghost-${edge.key}`, d: edge.d, class: "ui-artrc__ghost" }),
                  ),
                  ...(currentGeo?.edges ?? []).map((edge) =>
                    h("path", {
                      key: edge.key,
                      d: edge.d,
                      pathLength: 1,
                      class: "ui-artrc__link",
                      "data-rest":
                        flash.value &&
                        (edge.key === lightEdge.value ||
                          (flash.value.edge === "in" && edge.key.startsWith("in")))
                          ? undefined
                          : "",
                    }),
                  ),
                  currentGeo?.human
                    ? h("path", {
                        d: `M ${currentGeo.human.left - 44} ${currentGeo.human.top}H ${currentGeo.width}`,
                        pathLength: 1,
                        class: "ui-artrc__link",
                        "data-rest": "",
                        mask: `url(#${uid}-out)`,
                      })
                    : null,
                ],
              ),
              h(
                "svg",
                {
                  class: "ui-artrc__links ui-artrc__dots",
                  width: currentGeo?.width ?? 0,
                  height: currentGeo?.height ?? 0,
                  "aria-hidden": "true",
                },
                dots,
              ),
              lightPath.value
                ? h(
                    "svg",
                    {
                      class: "ui-artrc__links ui-artrc__light",
                      width: currentGeo?.width ?? 0,
                      height: currentGeo?.height ?? 0,
                      "aria-hidden": "true",
                    },
                    [
                      h("path", {
                        ref: lightRef,
                        d: lightPath.value,
                        pathLength: 1,
                        "data-rest": undefined,
                      }),
                    ],
                  )
                : null,
              props.layout === "lanes"
                ? h("div", { class: "ui-artrc__slot" }, [
                    h("div", { role: "group", "aria-label": "Incoming" }, [
                      top.value
                        ? renderRequest(top.value, `req:${top.value.id}`)
                        : h("p", { class: "ui-artrc__slot-empty" }, "No requests yet"),
                    ]),
                  ])
                : h("div", { class: "ui-artrc__col", "data-col": "in" }, [
                    h("div", { role: "group", "aria-label": "Incoming" }, [
                      shown.value.length
                        ? shown.value.map((request) => renderRequest(request, `req:${request.id}`))
                        : h("p", { class: "ui-artrc__empty" }, "No requests yet"),
                    ]),
                  ]),
              h("div", { class: "ui-artrc__col", "data-col": "hub" }, [renderRouter()]),
              human.value
                ? h(
                    "span",
                    {
                      class: "ui-artrc__human",
                      title: human.value.name,
                      style: {
                        left: `${currentGeo?.human?.left ?? 0}px`,
                        top: `${currentGeo?.human?.top ?? 0}px`,
                      },
                    },
                    [
                      h("span", null, "Human"),
                      h("span", { class: "ui-artrc__human-more", "aria-hidden": "true" }, [
                        h("span", { class: "ui-artrc__human-n" }, [
                          h("span", null, humanCount.value),
                        ]),
                      ]),
                    ],
                  )
                : null,
              props.layout === "lanes"
                ? h(
                    "div",
                    {
                      class: "ui-artrc__row",
                      role: "list",
                      "aria-label": "Agents",
                      style: { "--ui-artrc-n": wide.value ? Math.max(1, team.value.length) : 1 },
                    },
                    team.value.map(renderAgent),
                  )
                : h("div", { class: "ui-artrc__col", "data-col": "out" }, [
                    h("div", { role: "list", "aria-label": "Agents" }, team.value.map(renderAgent)),
                  ]),
            ],
          ),
          h("div", { class: "ui-artrc__sr", "aria-live": "polite" }, said.value),
          openRequest.value
            ? h(
                "div",
                {
                  class: "ui-artrc__panel",
                  role: "dialog",
                  "aria-label": openRequest.value.title,
                  tabindex: -1,
                  ref: panelRef,
                  popover: "manual",
                },
                [
                  h("div", { class: "ui-artrc__panel-head" }, [
                    h(
                      "span",
                      {
                        class: "ui-artrc__panel-name",
                        dir: "auto",
                        title: openRequest.value.title,
                      },
                      openRequest.value.title,
                    ),
                    h(
                      Button,
                      {
                        unstyled: true,
                        type: "button",
                        className: "ui-artrc__panel-close",
                        "aria-label": "Close",
                        onClick: closePanel,
                      },
                      { default: () => [CloseIcon()] },
                    ),
                  ]),
                  openRequest.value.preview
                    ? h("p", { class: "ui-artrc__panel-task" }, openRequest.value.preview)
                    : null,
                  h(
                    "div",
                    { class: "ui-artrc__scores" },
                    props.agents
                      .map((agent) => ({
                        agent,
                        score: Math.min(1, Math.max(0, openRequest.value!.scores?.[agent.id] ?? 0)),
                      }))
                      .toSorted((left, right) => right.score - left.score)
                      .map(({ agent, score }) => {
                        const percent = Math.round(score * 100);
                        const chosen = openRequest.value!.to === agent.id;
                        const content = [
                          h("span", { class: "ui-artrc__score-mark", "aria-hidden": "true" }, [
                            PixelMark(agent.id, undefined, agent.human),
                          ]),
                          h("span", { class: "ui-artrc__score-name", dir: "auto" }, agent.name),
                          h("span", { class: "ui-artrc__score-bar", "aria-hidden": "true" }, [
                            h("i", { style: { width: `${percent}%` } }),
                          ]),
                          h("span", { class: "ui-artrc__score-num" }, `${percent}%`),
                        ];
                        return props.onReroute
                          ? h(
                              Button,
                              {
                                unstyled: true,
                                key: agent.id,
                                type: "button",
                                className: "ui-artrc__score",
                                "data-to": chosen ? "" : undefined,
                                style: pickStyle(colorOf(agent)),
                                "aria-label": `Send ${openRequest.value!.title} to ${agent.name}${chosen ? ", it went there" : ""}`,
                                onClick: () => {
                                  props.onReroute?.(openRequest.value!, agent.id);
                                  closePanel();
                                },
                              },
                              { default: () => content },
                            )
                          : h(
                              "div",
                              {
                                key: agent.id,
                                class: "ui-artrc__score",
                                "data-to": chosen ? "" : undefined,
                                style: pickStyle(colorOf(agent)),
                              },
                              content,
                            );
                      }),
                  ),
                  openRequest.value.reason
                    ? h("p", { class: "ui-artrc__reason" }, openRequest.value.reason)
                    : null,
                ],
              )
            : null,
        ],
      );
    };
  },
});
