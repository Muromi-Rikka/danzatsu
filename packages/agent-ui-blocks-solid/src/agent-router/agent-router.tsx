import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
  type Accessor,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-router/agent-router.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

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
  logo?: JSX.Element;
}

export interface RouterRequest {
  id: string;
  title: string;
  from?: string;
  channel?: RouterChannel;
  icon?: JSX.Element;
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
  modelLogo?: JSX.Element;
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

function PixelMark(props: { id: string; busy?: boolean; person?: boolean }): JSX.Element {
  const cells = () =>
    pixelsOf(props.id).map((on, index) => ({
      key: `${index}`,
      on,
      delay: ((index % 3) + Math.floor(index / 3)) * 120,
    }));
  return (
    <span
      class="ui-artrc__mark"
      data-busy={props.busy ? "" : undefined}
      data-person={props.person ? "" : undefined}
    >
      <For each={cells()} keyed={(cell) => cell.key}>
        {(cell) => (
          <i
            data-on={cell().on ? "" : undefined}
            style={{ "animation-delay": `${cell().delay}ms` }}
          />
        )}
      </For>
    </span>
  );
}

function ArrowIcon(): JSX.Element {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 5V10.5C5 12.433 6.567 14 8.5 14H19M19 14L15 10M19 14L15 18"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="1.8"
      />
    </svg>
  );
}

function IdleIcon(): JSX.Element {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle
        cx="12"
        cy="12"
        r="8.5"
        stroke="currentColor"
        stroke-width="2.2"
        stroke-dasharray="3.2 3.48"
        stroke-linecap="round"
        transform="rotate(-12 12 12)"
      />
    </svg>
  );
}

function SpinnerIcon(): JSX.Element {
  return (
    <svg
      class="ui-artrc__spin"
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="8.5"
        stroke="currentColor"
        stroke-opacity="0.25"
        stroke-width="2.2"
      />
      <path
        d="M12 3.5A8.5 8.5 0 0 1 20.5 12"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-width="2.2"
      />
    </svg>
  );
}

function ChannelIcon(props: { channel?: RouterChannel }): JSX.Element {
  return (
    <Switch fallback={<MailGlyph />}>
      <Match when={props.channel === "chat"}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M8.5 14.5H15.5M8.5 9.5H12"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="1.6"
          />
          <path
            d="M14.1706 20.8905C18.3536 20.6125 21.6856 17.2332 21.9598 12.9909C22.0134 12.1607 22.0134 11.3009 21.9598 10.4707C21.6856 6.22838 18.3536 2.84913 14.1706 2.57107C12.7435 2.47621 11.2536 2.47641 9.8294 2.57107C5.64639 2.84913 2.31441 6.22838 2.04024 10.4707C1.98659 11.3009 1.98659 12.1607 2.04024 12.9909C2.1401 14.536 2.82343 15.9666 3.62791 17.1746C4.09501 18.0203 3.78674 19.0758 3.30021 19.9978C2.94941 20.6626 2.77401 20.995 2.91484 21.2351C3.05568 21.4752 3.37026 21.4829 3.99943 21.4982C5.24367 21.5285 6.08268 21.1757 6.74868 20.6846C7.1264 20.4061 7.31527 20.2668 7.44544 20.2508C7.5756 20.2348 7.83177 20.3403 8.34401 20.5513C8.8044 20.7409 9.33896 20.8579 9.8294 20.8905C11.2536 20.9852 12.7435 20.9854 14.1706 20.8905Z"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="1.6"
          />
        </svg>
      </Match>
      <Match when={props.channel === "ticket"}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M2.46433 9.34375C2.21579 9.34375 1.98899 9.14229 2.00041 8.87895C2.06733 7.33687 2.25481 6.33298 2.78008 5.53884C3.08228 5.08196 3.45765 4.68459 3.88923 4.36468C5.05575 3.5 6.70139 3.5 9.99266 3.5H14.0074C17.2986 3.5 18.9443 3.5 20.1108 4.36468C20.5424 4.68459 20.9177 5.08196 21.2199 5.53884C21.7452 6.33289 21.9327 7.33665 21.9996 8.87843C22.011 9.14208 21.7839 9.34375 21.5351 9.34375C20.1493 9.34375 19.0259 10.533 19.0259 12C19.0259 13.467 20.1493 14.6562 21.5351 14.6562C21.7839 14.6562 22.011 14.8579 21.9996 15.1216C21.9327 16.6634 21.7452 17.6671 21.2199 18.4612C20.9177 18.918 20.5424 19.3154 20.1108 19.6353C18.9443 20.5 17.2986 20.5 14.0074 20.5H9.99266C6.70139 20.5 5.05575 20.5 3.88923 19.6353C3.45765 19.3154 3.08228 18.918 2.78008 18.46C2.25481 17.6671 2.06733 16.6634 2.00041 15.1216C1.98899 14.8579 2.21579 14.6562 2.46433 14.6562C3.85013 14.6562 4.97408 13.467 4.97408 12C4.97408 10.533 3.85013 9.34375 2.46433 9.34375Z"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="1.6"
          />
          <path
            d="M9 3.5L9 20.5"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="1.6"
          />
        </svg>
      </Match>
      <Match when={props.channel === "call"}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M7.2 3.5H5.4A1.9 1.9 0 0 0 3.5 5.6C3.5 13.6 10.4 20.5 18.4 20.5A1.9 1.9 0 0 0 20.3 18.6V16.8L15.8 15.2L14 17.4C11.4 16.1 7.9 12.6 6.6 10L8.8 8.2Z"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="1.6"
          />
        </svg>
      </Match>
      <Match when={props.channel === "slack"}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M9.5 3.5H6.5M9.5 3.5V13M9.5 3.5H12.5M3.5 9.5V6.5M3.5 9.5H13M3.5 9.5V12.5M20.5 9.5H11M20.5 9.5V6.5M20.5 9.5V12.5M14.5 20.5H11M14.5 20.5V11M14.5 20.5H17.5M9.5 14.5H13M9.5 14.5V17.5"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-width="1.6"
          />
        </svg>
      </Match>
    </Switch>
  );
}

function MailGlyph(): JSX.Element {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M2 6L8.91302 9.91697C11.4616 11.361 12.5384 11.361 15.087 9.91697L22 6"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="1.6"
      />
      <path
        d="M2.01577 13.4756C2.08114 16.5412 2.11383 18.0739 3.24496 19.2094C4.37608 20.3448 5.95033 20.3843 9.09883 20.4634C11.0393 20.5122 12.9607 20.5122 14.9012 20.4634C18.0497 20.3843 19.6239 20.3448 20.755 19.2094C21.8862 18.0739 21.9189 16.5412 21.9842 13.4756C22.0053 12.4899 22.0053 11.5101 21.9842 10.5244C21.9189 7.45886 21.8862 5.92609 20.755 4.79066C19.6239 3.65523 18.0497 3.61568 14.9012 3.53657C12.9607 3.48781 11.0393 3.48781 9.09882 3.53656C5.95033 3.61566 4.37608 3.65521 3.24495 4.79065C2.11382 5.92608 2.08114 7.45885 2.01576 10.5244C1.99474 11.5101 1.99475 12.4899 2.01577 13.4756Z"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="1.6"
      />
    </svg>
  );
}

function CloseIcon(): JSX.Element {
  return (
    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M6 6L18 18M18 6L6 18"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-width="2"
      />
    </svg>
  );
}

function Floor(props: { side: "top" | "left" }): JSX.Element {
  return (
    <span class="ui-artrc__got" data-side={props.side} aria-hidden="true">
      <span class="ui-artrc__floor">
        <span class="ui-artrc__floor-turn">
          <span class="ui-artrc__floor-rise">
            <span class="ui-artrc__gf ui-artrc__gf--color">
              <span class="ui-artrc__gf-bleed">
                <svg viewBox="0 0 2864.5 931.5" preserveAspectRatio="none" aria-hidden="true">
                  <ellipse cx="1432" cy="900" rx="1480" ry="600" fill="var(--ui-artrc-floor-1)" />
                  <ellipse cx="1432" cy="1010" rx="1080" ry="470" fill="var(--ui-artrc-floor-2)" />
                  <ellipse cx="1432" cy="1120" rx="680" ry="350" fill="var(--ui-artrc-floor-3)" />
                </svg>
              </span>
            </span>
            <span class="ui-artrc__gf ui-artrc__gf--light">
              <span class="ui-artrc__gf-bleed">
                <svg viewBox="0 0 2414 785" preserveAspectRatio="none" aria-hidden="true">
                  <ellipse
                    cx="1207"
                    cy="760"
                    rx="980"
                    ry="460"
                    fill="var(--ui-artrc-light)"
                    opacity="0.55"
                  />
                </svg>
              </span>
            </span>
          </span>
        </span>
      </span>
    </span>
  );
}

function onActivate(action: () => void) {
  return (event: KeyboardEvent & { currentTarget: HTMLDivElement }) => {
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

/** The avatar stays mounted: only its `id`/`person`/`busy` inputs move. */
function PixelAvatar(props: { id: string; person?: boolean; busy?: boolean }): JSX.Element {
  return (
    <span class="ui-artrc__avatar" aria-hidden="true">
      <PixelMark id={props.id} person={props.person} busy={props.busy} />
    </span>
  );
}

/** A status badge that updates its word or icon in place instead of remounting with its row. */
function StatusMark(props: {
  status: RouterRequestStatus | RouterStatus;
  word: string;
  iconOnly?: boolean;
}): JSX.Element {
  return (
    <span
      class="ui-artrc__status"
      data-status={props.status}
      data-icon={props.iconOnly ? "" : undefined}
      title={props.iconOnly ? props.word : undefined}
    >
      {props.iconOnly ? (
        <Show when={props.status === "active"} fallback={<IdleIcon />}>
          <SpinnerIcon />
        </Show>
      ) : (
        props.word
      )}
    </span>
  );
}

export function AgentRouter(props: AgentRouterProps): JSX.Element {
  const uid = createUniqueId().replace(/[:]/g, "");
  let sectionEl: HTMLElement | undefined;
  let mapEl: HTMLDivElement | undefined;
  let panelEl: HTMLDivElement | undefined;
  let lightEl: SVGPathElement | undefined;
  const nodes = new Map<string, HTMLElement>();
  let seen: string | null = null;
  let measured = "";

  const [wide, setWide] = createSignal(false);
  const [geo, setGeo] = createSignal<Geometry | null>(null);
  const [focusKey, setFocusKey] = createSignal<CardKey | null>(null);
  const [looked, setLooked] = createSignal<string | null>(null);
  const [panel, setPanel] = createSignal<{ id: string; anchor: CardKey } | null>(null);
  const [said, setSaid] = createSignal("");
  const [flash, setFlash] = createSignal<{ edge: "in" | "out"; to?: string; n: number } | null>(
    null,
  );

  const layout = (): "lanes" | "columns" => (props.layout === undefined ? "lanes" : props.layout);
  const name = (): string => (props.title === undefined ? "Agent router" : props.title);
  const max = (): number => (props.max === undefined ? 4 : props.max);

  const team = createMemo(() => props.agents.filter((agent) => !agent.human));
  const people = createMemo(() => props.agents.filter((agent) => agent.human));
  const top = createMemo(
    () =>
      props.requests.find((request) => request.status === "new" || request.status === "routing") ??
      props.requests[0] ??
      null,
  );
  const shown = createMemo(() =>
    layout() === "lanes" ? (top() ? [top()!] : []) : props.requests.slice(0, Math.max(1, max())),
  );

  const nameIn = (id: string | undefined): string => {
    if (!id) return "";
    if (id === props.router.id || id === "router") return props.router.name;
    return props.agents.find((agent) => agent.id === id)?.name ?? id;
  };

  const colorOf = (agent: RouterAgent): string => {
    if (agent.color) return agent.color;
    if (agent.human) return "var(--ui-artrc-ink)";
    const index = team().indexOf(agent);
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

  const order = createMemo(() => {
    const keys: CardKey[] = [];
    for (const request of shown()) keys.push(`req:${request.id}`);
    keys.push("router");
    for (const agent of team()) {
      keys.push(`agent:${agent.id}`);
      for (const item of queueOf(agent.id)) keys.push(`mail:${item.id}`);
    }
    return keys;
  });

  const activeKey = (): CardKey | null => {
    const focused = focusKey();
    const keys = order();
    return focused && keys.includes(focused) ? focused : (keys[0] ?? null);
  };

  const openRequest = (): RouterRequest | null => {
    const current = panel();
    return current ? (props.requests.find((request) => request.id === current.id) ?? null) : null;
  };

  const counts = createMemo(() => ({
    routing: props.requests.filter((request) => request.status === "routing").length,
    escalated: props.requests.filter((request) => request.status === "escalated").length,
    routed: props.requests.filter((request) => request.status === "routed").length,
  }));

  const setNode = (key: CardKey) => (element: HTMLDivElement) => {
    if (element) nodes.set(key, element);
    else nodes.delete(key);
  };

  /* ── layout measurement ──────────────────────────────────────────── */

  const signature = (): string =>
    `${layout()}|${wide() ? 1 : 0}|${shown()
      .map((item) => item.id)
      .join(",")}|${team()
      .map((item) => item.id)
      .join(",")}|${props.requests.map((item) => `${item.id}:${item.status}`).join(",")}`;

  createEffect(
    () => [signature(), layout(), shown(), team(), props.requests] as const,
    ([, layoutValue, shownList, teamList]) => {
      const element = mapEl;
      if (!element || typeof ResizeObserver === "undefined") return undefined;

      const measure = () => {
        const box = element.getBoundingClientRect();
        // Scaled preview panes report transformed rects; the SVG is drawn in
        // layout pixels, so divide by the transform scale.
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
        const dot = (x: number, y: number) => {
          if (!next.dots.some((item) => Math.abs(item.x - x) < 0.5 && Math.abs(item.y - y) < 0.5))
            next.dots.push({ x, y });
        };
        const hub = at("router");
        if (layoutValue === "lanes") {
          const first = shownList[0] ? at(`req:${shownList[0].id}`) : null;
          if (first && hub) {
            next.edges.push({ key: "in", d: `M ${first.cx} ${first.bottom}V ${hub.top}` });
            dot(first.cx, first.bottom);
          }
          if (hub) {
            for (const agent of teamList) {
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
            if (teamList.length) dot(hub.cx, hub.bottom);
            next.human = { left: hub.right + 44, top: hub.cy };
            dot(hub.right, hub.cy);
          }
        } else {
          for (const request of shownList) {
            const node = at(`req:${request.id}`);
            if (!node || !hub) continue;
            next.edges.push({
              key: `in:${request.id}`,
              d: bend(node.right, node.cy, hub.left, hub.cy),
            });
            dot(node.right, node.cy);
          }
          if (hub) {
            for (const agent of teamList) {
              const lane = at(`agent:${agent.id}`);
              if (!lane) continue;
              next.edges.push({
                key: `out:${agent.id}`,
                d: bend(hub.right, hub.cy, lane.left, lane.cy),
              });
            }
            if (teamList.length) dot(hub.right, hub.cy);
            next.human = { left: hub.right + 44, top: hub.cy };
          }
        }
        const mark = JSON.stringify(next);
        if (mark !== measured) {
          measured = mark;
          setGeo(next);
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
    },
  );

  onSettled(() => {
    const element = sectionEl;
    if (!element || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) setWide(() => entry.contentRect.width >= 560);
    });
    observer.observe(element);
    return () => observer.disconnect();
  });

  /* ── light ───────────────────────────────────────────────────────── */

  const flashSignature = (): string =>
    props.requests
      .map((request) => `${request.id}:${request.status}:${request.to ?? ""}`)
      .join("|");

  createEffect(
    () => [flashSignature(), props.requests] as const,
    ([signatureNow]) => {
      const previous = seen;
      seen = signatureNow;
      if (previous === null || previous === signatureNow) return undefined;
      const routing = props.requests.find((request) => request.status === "routing");
      const settled = props.requests.find(
        (request) => (request.status === "routed" || request.status === "escalated") && request.to,
      );
      const next: { edge: "in" | "out"; to?: string; n: number } | null = routing
        ? { edge: "in", n: Date.now() }
        : settled
          ? { edge: "out", to: settled.to, n: Date.now() }
          : null;
      const timer = window.setTimeout(() => setFlash(() => next), 0);
      return () => window.clearTimeout(timer);
    },
  );

  createEffect(
    () => [flash()] as const,
    ([current]) => {
      if (!current) return undefined;
      const timer = window.setTimeout(() => setFlash(() => null), 1100);
      return () => window.clearTimeout(timer);
    },
  );

  createEffect(
    () => [flash(), props.requests, props.router.id, props.router.name, props.agents] as const,
    ([current, requests, routerId, routerName, agents]) => {
      if (!current) return undefined;
      let message: string | null = null;
      const nameOfInEffect = (id: string | undefined): string => {
        if (!id) return "";
        if (id === routerId || id === "router") return routerName;
        return agents.find((agent) => agent.id === id)?.name ?? id;
      };
      if (current.edge === "in") {
        const routing = requests.find((request) => request.status === "routing");
        if (routing) message = `${routing.title} is with ${routerName}.`;
      } else {
        const settled = requests.find(
          (request) =>
            request.to === current.to &&
            (request.status === "routed" || request.status === "escalated"),
        );
        if (settled) {
          const sure =
            typeof settled.confidence === "number"
              ? `, ${Math.round(settled.confidence * 100)}% sure`
              : "";
          message = `${settled.title} went to ${nameOfInEffect(settled.to)}${sure}.`;
        }
      }
      if (!message) return undefined;
      const text = message;
      const timer = window.setTimeout(() => setSaid(() => text), 0);
      return () => window.clearTimeout(timer);
    },
  );

  const lightEdge = (): string | null => {
    const current = flash();
    return current ? (current.edge === "in" ? "in" : `out:${current.to}`) : null;
  };
  const lightPath = (): string | null => {
    const edge = lightEdge();
    if (!edge) return null;
    const geometry = geo();
    return (
      geometry?.edges.find(
        (item) => item.key === edge || (flash()?.edge === "in" && item.key.startsWith("in")),
      )?.d ?? null
    );
  };

  createEffect(
    () => [flash(), lightPath()] as const,
    ([current, path]) => {
      const element = lightEl;
      if (!element || !current || !path) return undefined;
      if (typeof element.getTotalLength !== "function" || typeof element.animate !== "function")
        return undefined;
      const total = element.getTotalLength();
      if (!total) return undefined;
      const animation = element.animate(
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
  );

  /* ── panel ───────────────────────────────────────────────────────── */

  const closePanel = () => {
    const current = panel();
    setPanel(() => null);
    if (current) nodes.get(current.anchor)?.focus();
  };

  const showPanel = (request: RouterRequest, anchor: CardKey) => {
    const current = panel();
    setPanel(() => (current?.id === request.id ? null : { id: request.id, anchor }));
    if (current?.id !== request.id) props.onSelect?.(request);
  };

  const toggleLook = (agentId: string) => {
    setLooked((current) => (current === agentId ? null : agentId));
  };

  createEffect(
    () => [panel()] as const,
    ([current]) => {
      if (!current) return undefined;
      const element = panelEl;
      if (!element) return undefined;
      if (typeof element.showPopover === "function" && !element.matches(":popover-open")) {
        element.showPopover();
      }
      const anchor = nodes.get(current.anchor);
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
        topPx = Math.min(Math.max(pad, rect.top), Math.max(pad, window.innerHeight - height - pad));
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
  );

  createEffect(
    () => [panel()] as const,
    ([current]) => {
      if (!current) return undefined;
      const onKey = (event: globalThis.KeyboardEvent) => {
        if (event.key === "Escape") {
          event.preventDefault();
          closePanel();
        }
      };
      const onPointer = (event: globalThis.PointerEvent) => {
        const target = event.target;
        const element = panelEl;
        if (!(target instanceof Node) || !element) return;
        if (element.contains(target)) return;
        if (current && nodes.get(current.anchor)?.contains(target)) return;
        closePanel();
      };
      document.addEventListener("keydown", onKey);
      document.addEventListener("pointerdown", onPointer);
      return () => {
        document.removeEventListener("keydown", onKey);
        document.removeEventListener("pointerdown", onPointer);
      };
    },
  );

  /* ── keyboard ────────────────────────────────────────────────────── */

  const move = (key: CardKey) => {
    setFocusKey(() => key);
    nodes.get(key)?.focus();
  };

  const onMapKeyDown = (event: KeyboardEvent & { currentTarget: HTMLDivElement }) => {
    const keys = order();
    const current = keys.findIndex((key) => nodes.get(key) === document.activeElement);
    const index = current >= 0 ? current : keys.indexOf(activeKey() ?? "");
    const previous = (offset: number) => move(keys[(index + offset + keys.length) % keys.length]!);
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
        move(keys[0]!);
        return;
      case "End":
        event.preventDefault();
        move(keys[keys.length - 1]!);
        return;
      case "Enter":
      case " ": {
        const key = keys[index];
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
        if (panel()) closePanel();
        else if (looked()) setLooked(() => null);
        return;
      default:
    }
  };

  /* ── render pieces ───────────────────────────────────────────────── */

  const ModelRow = (p: { model: string | undefined; logo: JSX.Element }) => (
    <Show when={p.model}>
      <span class="ui-artrc__model" title={p.model}>
        <Show when={p.logo ?? props.modelLogo}>
          {(mark) => (
            <span class="ui-artrc__model-logo" aria-hidden="true">
              {mark()}
            </span>
          )}
        </Show>
        <span dir="auto">{p.model}</span>
      </span>
    </Show>
  );

  const requestLabel = (request: RouterRequest): string => {
    const head = request.from ? `${request.title}, from ${request.from}` : request.title;
    let tail = REQUEST_WORD[request.status];
    if (request.to) tail += `, to ${nameIn(request.to)}`;
    if (typeof request.confidence === "number")
      tail += `, ${Math.round(request.confidence * 100)}% sure`;
    return `${head}: ${tail}`;
  };

  const pickStyle = (color: string) => withVars({ "--ui-artrc-c": color });
  const pickStyleTag = (color: string) => withVars({ "--ui-artrc-t": color });

  const renderRequest = (request: Accessor<RouterRequest>, key: CardKey): JSX.Element => {
    const lit = (): boolean => flash()?.edge === "in" && top()?.id === request().id;
    return (
      <div
        class="ui-artrc__node"
        data-kind="request"
        data-status={nodeState(request().status)}
        data-rest={request().status === "new" || request().status === "routing" ? undefined : ""}
        data-open={panel()?.id === request().id ? "" : undefined}
        aria-expanded={panel()?.id === request().id ? "true" : "false"}
        aria-haspopup="dialog"
        tabindex={activeKey() === key ? 0 : -1}
        aria-label={requestLabel(request())}
        style={pickStyle("var(--ui-artrc-blue)")}
        ref={setNode(key)}
        onFocusIn={() => setFocusKey(() => key)}
        onClick={() => showPanel(request(), key)}
        onKeyDown={onActivate(() => showPanel(request(), key))}
      >
        {lit() ? <Floor side="top" /> : null}
        <div class="ui-artrc__top">
          <span class="ui-artrc__avatar" aria-hidden="true">
            {request().icon ?? <ChannelIcon channel={request().channel} />}
          </span>
          <span class="ui-artrc__who">
            <span class="ui-artrc__name" dir="auto" title={request().title}>
              {request().title}
            </span>
            {request().from ? (
              <span class="ui-artrc__model" dir="auto" title={request().from}>
                {request().from}
              </span>
            ) : null}
          </span>
          <StatusMark status={request().status} word={REQUEST_WORD[request().status]} />
        </div>
        {request().preview ? (
          <p class="ui-artrc__act" dir="auto" title={request().preview}>
            {request().preview}
          </p>
        ) : null}
        <div class="ui-artrc__foot">
          <span class="ui-artrc__last">
            <span dir="auto">{request().to ? nameIn(request().to) : "In the queue"}</span>
          </span>
        </div>
      </div>
    );
  };

  const renderMail = (
    request: Accessor<RouterRequest>,
    key: CardKey,
    agentName: string,
  ): JSX.Element => {
    const tags = (): Array<{ label: string; color?: string }> =>
      (request().tags ?? [])
        .slice(0, 3)
        .map((tag) => (typeof tag === "string" ? { label: tag } : tag));
    const sure = (): number | null => {
      const confidence = request().confidence;
      return typeof confidence === "number" ? Math.round(confidence * 100) : null;
    };
    const label = (): string =>
      `${request().title}${request().from ? `, from ${fromLine(request())}` : ""}, in ${agentName}'s inbox${sure() !== null ? `, ${sure()}% sure` : ""}`;
    return (
      <div
        class="ui-artrc__mail"
        data-status={request().status}
        data-open={panel()?.id === request().id ? "" : undefined}
        aria-expanded={panel()?.id === request().id ? "true" : "false"}
        aria-haspopup="dialog"
        tabindex={activeKey() === key ? 0 : -1}
        aria-label={label()}
        ref={setNode(key)}
        onFocusIn={() => setFocusKey(() => key)}
        onClick={() => showPanel(request(), key)}
        onKeyDown={onActivate(() => showPanel(request(), key))}
      >
        <span class="ui-artrc__mail-title" dir="auto" title={request().title}>
          {request().title}
        </span>
        <span class="ui-artrc__mail-meta">
          <span class="ui-artrc__mail-icon" aria-hidden="true">
            {request().icon ?? <ChannelIcon channel={request().channel} />}
          </span>
          <span class="ui-artrc__mail-from" dir="auto" title={fromLine(request())}>
            {fromLine(request())}
          </span>
          {sure() !== null ? <b data-warn={sure()! < 50 ? "" : undefined}>{sure()}%</b> : null}
        </span>
        {tags().length ? (
          <span class="ui-artrc__mail-tags">
            <For each={tags()} keyed={(tag) => tag.label}>
              {(tag) => (
                <span
                  class="ui-artrc__mail-tag"
                  data-color={tag().color ? "" : undefined}
                  dir="auto"
                  title={tag().label}
                  style={tag().color ? pickStyleTag(tag().color!) : undefined}
                >
                  {tag().label}
                </span>
              )}
            </For>
          </span>
        ) : null}
      </div>
    );
  };

  const renderAgent = (agent: Accessor<RouterAgent>): JSX.Element => {
    const key: CardKey = `agent:${agent().id}`;
    const queue = (): RouterRequest[] => queueOf(agent().id);
    const open = (): boolean => looked() === agent().id;
    const lit = (): boolean => flash()?.edge === "out" && flash()!.to === agent().id;
    const dim = (): boolean => looked() !== null && looked() !== agent().id;
    const count = (): number => agent().queue ?? queue().length;
    return (
      <div class="ui-artrc__lane" role="listitem">
        <div
          class="ui-artrc__node"
          data-kind="agent"
          data-status={agent().status ?? "idle"}
          data-rest={lit() ? undefined : ""}
          data-dim={dim() ? "" : undefined}
          data-open={open() ? "" : undefined}
          aria-pressed={open() ? "true" : "false"}
          tabindex={activeKey() === key ? 0 : -1}
          aria-label={agentLabel(agent())}
          style={pickStyle(colorOf(agent()))}
          ref={setNode(key)}
          onFocusIn={() => setFocusKey(() => key)}
          onClick={() => toggleLook(agent().id)}
          onKeyDown={onActivate(() => toggleLook(agent().id))}
        >
          {lit() ? <Floor side={layout() === "lanes" ? "top" : "left"} /> : null}
          <div class="ui-artrc__top">
            <PixelAvatar
              id={agent().id}
              person={agent().human}
              busy={agent().status === "active"}
            />
            <span class="ui-artrc__who">
              <span class="ui-artrc__name" dir="auto" title={agent().name}>
                {agent().name}
              </span>
              <ModelRow model={agent().model} logo={agent().logo} />
            </span>
            <StatusMark
              status={agent().status ?? "idle"}
              word={WORD[agent().status ?? "idle"]}
              iconOnly
            />
          </div>
          {agent().activity ? (
            <p class="ui-artrc__act" dir="auto" title={agent().activity}>
              {agent().activity}
            </p>
          ) : null}
          <div class="ui-artrc__ctx">
            <span class="ui-artrc__meter" aria-hidden="true">
              <i
                style={{
                  width: `${Math.round(Math.min(1, Math.max(0, agent().load ?? 0)) * 100)}%`,
                }}
              />
            </span>
            <span class="ui-artrc__num">{`${count()} in queue`}</span>
          </div>
          <div class="ui-artrc__foot">
            <span class="ui-artrc__last" title={queue()[0]?.title}>
              <ArrowIcon />
              <span dir="auto">{queue()[0]?.title ?? "Nothing yet"}</span>
            </span>
          </div>
        </div>
        <div
          class="ui-artrc__inbox"
          aria-label={`${agent().name}'s task queue`}
          data-dim={dim() ? "" : undefined}
        >
          <div class="ui-artrc__inbox-head">
            <span>Task queue</span>
            <span class="ui-artrc__inbox-n">{queue().length}</span>
          </div>
          <Show
            when={queue().length > 0}
            fallback={<p class="ui-artrc__inbox-empty">No tasks yet</p>}
          >
            <ul class="ui-artrc__inbox-list">
              <For each={queue()} keyed={(request) => request.id}>
                {(request) => {
                  const key: CardKey = `mail:${request().id}`;
                  const agentName = agent().name;
                  return <li>{renderMail(request, key, agentName)}</li>;
                }}
              </For>
            </ul>
          </Show>
        </div>
      </div>
    );
  };

  const renderRouter = (): JSX.Element => {
    const lit = (): boolean => flash()?.edge === "in";
    const status = (): RouterStatus => props.router.status ?? "idle";
    const last = () =>
      props.requests.find(
        (request) => request.to && request.status !== "new" && request.status !== "routing",
      );
    const reading = () => {
      const newest = top();
      return newest && newest.status === "routing" ? newest : last();
    };
    const sure = (): number | null => {
      const item = reading();
      return typeof item?.confidence === "number" ? Math.round(item.confidence * 100) : null;
    };
    const label = (): string =>
      `${props.router.model ? `${props.router.name}, ${props.router.model}` : props.router.name}: ${WORD[status()]}${props.router.activity ? `, ${props.router.activity}` : ""}`;
    return (
      <div
        class="ui-artrc__node"
        data-kind="router"
        data-status={status()}
        data-rest={lit() ? undefined : ""}
        tabindex={activeKey() === "router" ? 0 : -1}
        aria-label={label()}
        style={pickStyle("var(--ui-artrc-blue)")}
        ref={setNode("router")}
        onFocusIn={() => setFocusKey(() => "router")}
      >
        {lit() ? <Floor side="top" /> : null}
        <div class="ui-artrc__top">
          <span class="ui-artrc__avatar" aria-hidden="true">
            <PixelMark
              id={props.router.id}
              person={props.router.human}
              busy={status() === "active" || counts().routing > 0}
            />
          </span>
          <span class="ui-artrc__who">
            <span class="ui-artrc__name" dir="auto" title={props.router.name}>
              {props.router.name}
            </span>
            <ModelRow model={props.router.model} logo={props.router.logo} />
          </span>
          <StatusMark status={status()} word={WORD[status()]} />
        </div>
        {props.router.activity ? (
          <p
            class="ui-artrc__act"
            dir="auto"
            title={props.router.activity}
            data-live={status() === "active" ? "" : undefined}
          >
            {props.router.activity}
          </p>
        ) : null}
        <div
          class="ui-artrc__ctx"
          data-tone={sure() !== null && sure()! < 50 ? "orange" : undefined}
        >
          <span class="ui-artrc__meter" aria-hidden="true">
            <i style={{ width: `${sure() ?? 0}%` }} />
          </span>
          <span class="ui-artrc__num">{sure() !== null ? `${sure()}% sure` : "No score yet"}</span>
        </div>
        <div class="ui-artrc__foot">
          <span class="ui-artrc__last" title={last()?.title}>
            <ArrowIcon />
            <span dir="auto">{last()?.title ?? "Nothing yet"}</span>
          </span>
        </div>
      </div>
    );
  };

  const human = (): RouterAgent | undefined => people()[0];
  const humanCount = (): number => {
    const first = human();
    return first
      ? props.requests.filter(
          (request) => request.to === first.id && request.status === "escalated",
        ).length
      : 0;
  };

  const scoresOf = () => {
    const request = openRequest();
    if (!request) return [];
    return props.agents
      .map((agent) => ({
        agent,
        score: Math.min(1, Math.max(0, request.scores?.[agent.id] ?? 0)),
      }))
      .toSorted((left, right) => right.score - left.score);
  };

  return (
    <section
      class={cn("ui-artrc", props.className)}
      data-wide={wide() ? "" : undefined}
      aria-label={name()}
      ref={(node) => {
        sectionEl = node;
      }}
    >
      <header class="ui-artrc__bar">
        <span class="ui-artrc__title" dir="auto" title={name()}>
          {name()}
        </span>
        <span class="ui-artrc__sum">
          {counts().routing ? (
            <span class="ui-artrc__sum-run">{`${counts().routing} routing`}</span>
          ) : null}
          {counts().escalated ? (
            <span class="ui-artrc__sum-wait">{`${counts().escalated} need you`}</span>
          ) : null}
          {counts().routed ? <span>{`${counts().routed} routed`}</span> : null}
        </span>
      </header>
      <div
        class="ui-artrc__map"
        data-layout={layout()}
        role="group"
        aria-label={name()}
        ref={(node) => {
          mapEl = node;
        }}
        onKeyDown={onMapKeyDown}
      >
        <svg
          class="ui-artrc__links"
          width={geo()?.width ?? 0}
          height={geo()?.height ?? 0}
          aria-hidden="true"
        >
          {geo()?.human ? (
            <mask
              id={`${uid}-out`}
              maskUnits="userSpaceOnUse"
              x={geo()!.human!.left - 48}
              y={geo()!.human!.top - 8}
              width={Math.max(0, geo()!.width - geo()!.human!.left + 48)}
              height="16"
            >
              <linearGradient
                id={`${uid}-gone`}
                gradientUnits="userSpaceOnUse"
                x1={geo()!.human!.left - 44}
                x2={geo()!.width}
                y1="0"
                y2="0"
              >
                <stop offset="0.25" stop-color="#fff" />
                <stop offset="1" stop-color="#fff" stop-opacity="0" />
              </linearGradient>
              <rect
                x={geo()!.human!.left - 48}
                y={geo()!.human!.top - 8}
                width={Math.max(0, geo()!.width - geo()!.human!.left + 48)}
                height="16"
                fill={`url(#${uid}-gone)`}
              />
            </mask>
          ) : null}
          <For each={geo()?.edges ?? []} keyed={(edge) => edge.key}>
            {(edge) => <path d={edge().d} class="ui-artrc__ghost" />}
          </For>
          <For each={geo()?.edges ?? []} keyed={(edge) => edge.key}>
            {(edge) => (
              <path
                d={edge().d}
                pathLength={1}
                class="ui-artrc__link"
                data-rest={
                  flash() &&
                  (edge().key === lightEdge() ||
                    (flash()!.edge === "in" && edge().key.startsWith("in")))
                    ? undefined
                    : ""
                }
              />
            )}
          </For>
          {geo()?.human ? (
            <path
              d={`M ${geo()!.human!.left - 44} ${geo()!.human!.top}H ${geo()!.width}`}
              pathLength={1}
              class="ui-artrc__link"
              data-rest=""
              mask={`url(#${uid}-out)`}
            />
          ) : null}
        </svg>
        <svg
          class="ui-artrc__links ui-artrc__dots"
          width={geo()?.width ?? 0}
          height={geo()?.height ?? 0}
          aria-hidden="true"
        >
          <For each={geo()?.dots ?? []} keyed={(dot) => `${dot.x}:${dot.y}`}>
            {(dot) => (
              <circle
                cx={dot().x}
                cy={dot().y}
                r="3"
                class="ui-artrc__dot"
                data-rest={flash() ? undefined : ""}
              />
            )}
          </For>
        </svg>
        {lightPath() ? (
          <svg
            class="ui-artrc__links ui-artrc__light"
            width={geo()?.width ?? 0}
            height={geo()?.height ?? 0}
            aria-hidden="true"
          >
            <path
              ref={(node) => {
                lightEl = node;
              }}
              d={lightPath()!}
              pathLength={1}
              data-rest={undefined}
            />
          </svg>
        ) : null}

        {layout() === "lanes" ? (
          <div class="ui-artrc__slot">
            <div role="group" aria-label="Incoming">
              <For
                each={top() ? [top()!] : []}
                keyed={(request) => request.id}
                fallback={<p class="ui-artrc__slot-empty">No requests yet</p>}
              >
                {(request) => renderRequest(request, `req:${request().id}`)}
              </For>
            </div>
          </div>
        ) : (
          <div class="ui-artrc__col" data-col="in">
            <div role="group" aria-label="Incoming">
              <Show
                when={shown().length > 0}
                fallback={<p class="ui-artrc__empty">No requests yet</p>}
              >
                <For each={shown()} keyed={(request) => request.id}>
                  {(request) => renderRequest(request, `req:${request().id}`)}
                </For>
              </Show>
            </div>
          </div>
        )}

        <div class="ui-artrc__col" data-col="hub">
          {renderRouter()}
        </div>

        {human() ? (
          <span
            class="ui-artrc__human"
            title={human()!.name}
            style={{
              left: `${geo()?.human?.left ?? 0}px`,
              top: `${geo()?.human?.top ?? 0}px`,
            }}
          >
            <span>Human</span>
            <span class="ui-artrc__human-more" aria-hidden="true">
              <span class="ui-artrc__human-n">
                <span>{humanCount()}</span>
              </span>
            </span>
          </span>
        ) : null}

        {layout() === "lanes" ? (
          <div
            class="ui-artrc__row"
            role="list"
            aria-label="Agents"
            style={withVars({ "--ui-artrc-n": wide() ? Math.max(1, team().length) : 1 })}
          >
            <For each={team()} keyed={(agent) => agent.id}>
              {(agent) => renderAgent(agent)}
            </For>
          </div>
        ) : (
          <div class="ui-artrc__col" data-col="out">
            <div role="list" aria-label="Agents">
              <For each={team()} keyed={(agent) => agent.id}>
                {(agent) => renderAgent(agent)}
              </For>
            </div>
          </div>
        )}
      </div>
      <div class="ui-artrc__sr" aria-live="polite">
        {said()}
      </div>
      <Show when={openRequest()}>
        {(request) => (
          <div
            class="ui-artrc__panel"
            role="dialog"
            aria-label={request().title}
            tabindex={-1}
            ref={(node) => {
              panelEl = node;
            }}
            popover="manual"
          >
            <div class="ui-artrc__panel-head">
              <span class="ui-artrc__panel-name" dir="auto" title={request().title}>
                {request().title}
              </span>
              <Button
                unstyled
                type="button"
                class="ui-artrc__panel-close"
                aria-label="Close"
                onClick={closePanel}
              >
                <CloseIcon />
              </Button>
            </div>
            {request().preview ? <p class="ui-artrc__panel-task">{request().preview}</p> : null}
            <div class="ui-artrc__scores">
              <For each={scoresOf()} keyed={(entry) => entry.agent.id}>
                {(entry) => {
                  const percent = (): number => Math.round(entry().score * 100);
                  const chosen = (): boolean => request().to === entry().agent.id;
                  const content = (): JSX.Element => (
                    <>
                      <span class="ui-artrc__score-mark" aria-hidden="true">
                        <PixelMark id={entry().agent.id} person={entry().agent.human} />
                      </span>
                      <span class="ui-artrc__score-name" dir="auto">
                        {entry().agent.name}
                      </span>
                      <span class="ui-artrc__score-bar" aria-hidden="true">
                        <i style={{ width: `${percent()}%` }} />
                      </span>
                      <span class="ui-artrc__score-num">{percent()}%</span>
                    </>
                  );
                  return props.onReroute ? (
                    <Button
                      unstyled
                      type="button"
                      class="ui-artrc__score"
                      data-to={chosen() ? "" : undefined}
                      style={pickStyle(colorOf(entry().agent))}
                      aria-label={`Send ${request().title} to ${entry().agent.name}${chosen() ? ", it went there" : ""}`}
                      onClick={() => {
                        props.onReroute?.(request(), entry().agent.id);
                        closePanel();
                      }}
                    >
                      {content()}
                    </Button>
                  ) : (
                    <div
                      class="ui-artrc__score"
                      data-to={chosen() ? "" : undefined}
                      style={pickStyle(colorOf(entry().agent))}
                    >
                      {content()}
                    </div>
                  );
                }}
              </For>
            </div>
            {request().reason ? <p class="ui-artrc__reason">{request().reason}</p> : null}
          </div>
        )}
      </Show>
    </section>
  );
}
