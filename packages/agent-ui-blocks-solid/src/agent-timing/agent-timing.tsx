import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { withVars } from "../lib/css";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/agent-timing/agent-timing.css";

export interface TimingParticipant {
  id: string;
  name: string;
  kind?: "person" | "agent";
  color?: string;
}

export interface TimingSegment {
  who: string;
  state: "thinking" | "tool" | "waiting";
  start: number;
  end?: number;
  label?: string;
  id?: string;
}

export interface TimingRelay {
  from: string;
  to: string;
  at: number;
  label?: string;
  id?: string;
}

export interface AgentTimingProps {
  participants: TimingParticipant[];
  segments: TimingSegment[];
  relays?: TimingRelay[];
  now?: number;
  duration?: number;
  title?: string;
  className?: string;
}

const NO_RELAYS: TimingRelay[] = [];

const PALETTE = [
  "rgba(166, 81, 240, 0.85)",
  "rgba(20, 179, 240, 0.85)",
  "rgba(95, 200, 138, 0.9)",
  "rgba(238, 62, 158, 0.8)",
  "rgba(94, 106, 210, 0.85)",
  "rgba(20, 160, 150, 0.85)",
];

const DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];

/** Row pitch and baseline of the signal lines, in px. */
const ROW = 64;
const BASE = 52;
/** The y of each state inside its row – thinking and waiting a low step, tool the high one. */
const LEVEL: Record<TimingSegment["state"], number> = { thinking: 30, tool: 13, waiting: 30 };
const CORNER = 5;
/** Seconds a step takes to glide to its level, and a hand-off to draw itself. */
const GLIDE = 0.9;
const DRAW = 0.6;

const TICK_STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14_400];

const STATE_WORD: Record<TimingSegment["state"], string> = {
  thinking: "Thinking",
  tool: "Tool call",
  waiting: "Waiting on you",
};

interface Segment {
  id: string;
  who: string;
  state: TimingSegment["state"];
  start: number;
  end: number | null;
  label: string;
}

interface Relay {
  id: string;
  from: string;
  to: string;
  at: number;
  label: string;
}

interface Geometry {
  x0: number;
  x1: number;
  y: number;
  base: number;
  from: number;
  to: number | null;
  rIn: number;
  rOut: number;
  open: boolean;
  drop: number;
}

type Item = { kind: "seg"; seg: Segment } | { kind: "hand"; hand: Relay };

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, value) : null;
}

function clock(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

function spell(seconds: number): string {
  if (seconds < 10) return `${Math.max(0, seconds).toFixed(1).replace(/\.0$/, "")}s`;
  if (seconds < 60) return `${Math.round(seconds)}s`;
  if (seconds < 3600)
    return `${Math.floor(seconds / 60)}m ${String(Math.round(seconds % 60)).padStart(2, "0")}s`;
  return `${Math.floor(seconds / 3600)}h ${String(Math.floor((seconds % 3600) / 60)).padStart(2, "0")}m`;
}

function tickStep(span: number, width: number): number {
  return TICK_STEPS.find((step) => (span / step) * 90 <= width) ?? 14_400;
}

function ease(progress: number): number {
  return 1 - (1 - Math.min(1, Math.max(0, progress))) ** 3;
}

/** A stable 3×3 pixel mark for an agent id – the same id always gets the same mark. */
function pixels(id: string): number[] {
  let seed = 0;
  for (const char of id) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  for (let attempt = 0; attempt < 64; attempt++) {
    const chunk = (seed >> (attempt % 26)) & 63;
    const bits = [0, 1, 2].flatMap((column) => {
      const bit = (chunk >> (column * 2)) & 1;
      return [bit, (chunk >> (column * 2 + 1)) & 1, bit];
    });
    if (bits.filter(Boolean).length >= 5) return bits;
    seed = (seed * 1_103_515_245 + 12_345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
}

function linePath(geometry: Geometry): string {
  const { x0, x1, y, base, from, to, rIn, rOut, open, drop } = geometry;
  const against = Math.sign(y - from);
  let path =
    from === y
      ? `M ${x0} ${y}`
      : `M ${x0 - rIn} ${from} Q ${x0} ${from} ${x0} ${from + against * rIn} L ${x0} ${y - against * rIn} Q ${x0} ${y} ${x0 + rIn} ${y}`;
  if (open) return `${path} L ${x1} ${y}`;
  if (to === null) {
    if (drop < 1) {
      return `${path} L ${x1 - rOut} ${y} Q ${x1} ${y} ${x1} ${y + rOut} L ${x1} ${Math.max(y + rOut, y + (base - y) * drop)}`;
    }
    return `${path} L ${x1 - rOut} ${y} Q ${x1} ${y} ${x1} ${y + rOut} L ${x1} ${base - rOut} Q ${x1} ${base} ${x1 + rOut} ${base}`;
  }
  return `${path} L ${x1 - (to === y ? 0 : rOut)} ${y}`;
}

function areaPath(geometry: Geometry): string {
  const { x0, x1, y, base, from, to, rIn, rOut, open } = geometry;
  const inward = from === y ? 0 : rIn;
  const outward = open || (to !== null && to <= y) ? 0 : rOut;
  return `M ${x0} ${base} L ${x0} ${y + inward} Q ${x0} ${y} ${x0 + inward} ${y} L ${x1 - outward} ${y} Q ${x1} ${y} ${x1} ${y + outward} L ${x1} ${base} Z`;
}

function Mark(props: { id: string; person: boolean; busy?: boolean }): JSX.Element {
  const bits = createMemo(() => (props.person ? [1, 1, 1, 1, 1, 1, 1, 1, 1] : pixels(props.id)));
  return (
    <span class="ui-atgc__mark" data-busy={props.busy ? "" : undefined} aria-hidden="true">
      <For each={bits()}>
        {(on, index) => (
          <i
            data-on={on ? "" : undefined}
            style={{ "animation-delay": `${DELAYS[index()] ?? 0}ms` }}
          />
        )}
      </For>
    </span>
  );
}

export function AgentTiming(props: AgentTimingProps): JSX.Element {
  const labelId = createUniqueId();
  const mask = labelId.replace(/[^a-zA-Z0-9]/g, "");

  const people = createMemo(() =>
    (Array.isArray(props.participants) ? props.participants : []).filter(
      (participant, index, all) =>
        Boolean(participant) &&
        typeof participant.id === "string" &&
        Boolean(participant.id) &&
        all.findIndex((other) => other?.id === participant.id) === index,
    ),
  );
  const rows = createMemo(
    () => new Map(people().map((participant, index) => [participant.id, index])),
  );

  const colors = createMemo(() => {
    const next = new Map<string, string>();
    let agents = 0;
    for (const participant of people()) {
      if (participant.kind === "person") {
        next.set(participant.id, "var(--ui-atgc-person)");
        continue;
      }
      if (participant.color != null) {
        next.set(participant.id, participant.color);
        continue;
      }
      // The first plain agent is blue, every later one walks the palette — the capture's order.
      next.set(
        participant.id,
        agents === 0 ? "var(--ui-atgc-blue)" : (PALETTE[agents - 1] ?? "var(--ui-atgc-blue)"),
      );
      agents += 1;
    }
    return next;
  });

  const nameOf = (id: string) =>
    (people().find((participant) => participant.id === id)?.name ?? "").trim() || "Agent";

  const nowValue = () => num(props.now);
  const heading = () => (props.title === undefined ? "Run" : props.title);

  const timeline = createMemo<Segment[]>(() => {
    const list: Segment[] = [];
    for (const raw of Array.isArray(props.segments) ? props.segments : []) {
      if (!raw || !rows().has(raw.who) || !(raw.state in LEVEL)) continue;
      const start = num(raw.start);
      if (start === null) continue;
      const end = num(raw.end);
      const stop = end === null ? null : Math.max(start, end);
      if (stop === null && nowValue() !== null && start > nowValue()!) continue;
      list.push({
        id: typeof raw.id === "string" && raw.id ? raw.id : `${raw.who}@${start}`,
        who: raw.who,
        state: raw.state,
        start,
        end: stop,
        label: typeof raw.label === "string" ? raw.label.trim() : "",
      });
    }
    list.sort((a, b) => a.start - b.start);
    return list;
  });

  const links = createMemo<Relay[]>(() => {
    const relays = Array.isArray(props.relays ?? NO_RELAYS) ? (props.relays ?? NO_RELAYS) : [];
    const list: Relay[] = [];
    for (const raw of relays) {
      const at = num(raw?.at);
      if (
        !raw ||
        at === null ||
        !rows().has(raw.from) ||
        !rows().has(raw.to) ||
        raw.from === raw.to
      )
        continue;
      if (nowValue() !== null && at > nowValue()!) continue;
      list.push({
        id: typeof raw.id === "string" && raw.id ? raw.id : `${raw.from}>${raw.to}@${at}`,
        from: raw.from,
        to: raw.to,
        at,
        label: typeof raw.label === "string" ? raw.label.trim() : "",
      });
    }
    list.sort((a, b) => a.at - b.at);
    return list;
  });

  const far = createMemo(() =>
    Math.max(
      nowValue() ?? 0,
      ...timeline().map((segment) => segment.end ?? nowValue() ?? segment.start),
      ...links().map((link) => link.at),
      1,
    ),
  );
  const span = createMemo(() => {
    const asked = num(props.duration);
    return Math.max(asked ?? 0, far() * (asked ? 1 : 1.08), 1);
  });

  const reach = (segment: Segment) => Math.min(span(), segment.end ?? nowValue() ?? segment.start);

  let plot: HTMLDivElement | undefined;
  const [width, setWidth] = createSignal(0);
  onSettled(() => {
    const element = plot;
    if (!element) return undefined;
    setWidth(() => element.clientWidth);
    const observer = new ResizeObserver(() => setWidth(() => element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  });

  const x = (seconds: number) => (Math.min(span(), Math.max(0, seconds)) / span()) * width();
  const step = createMemo(() => tickStep(span(), width() || 400));
  const ticks = createMemo(() => {
    const list: number[] = [];
    for (let second = 0; second <= span() + 1e-6 && list.length < 200; second += step()) {
      list.push(second);
    }
    return list;
  });

  const geometry = createMemo(() => {
    const epsilon = span() * 0.002;
    const map = new Map<string, Geometry>();
    for (const participant of people()) {
      const row = rows().get(participant.id) ?? 0;
      const base = row * ROW + BASE;
      const own = timeline().filter((segment) => segment.who === participant.id);
      const shaped = own.map((segment, index) => {
        const next = own[index + 1];
        const x0 = x(segment.start);
        return {
          x0,
          x1: Math.max(x0 + 1, x(next ? Math.min(reach(segment), next.start) : reach(segment))),
          y: row * ROW + LEVEL[segment.state],
          open: segment.end === null && nowValue() !== null && !next,
        };
      });
      shaped.forEach((item, index) => {
        if (nowValue() === null) return;
        const segment = own[index];
        const prior = index > 0 ? own[index - 1] : undefined;
        const priorShape = index > 0 ? shaped[index - 1] : undefined;
        if (!segment) return;
        const previous =
          prior && priorShape && reach(prior) >= segment.start - epsilon ? priorShape.y : base;
        item.y = previous + (item.y - previous) * ease((nowValue()! - segment.start) / GLIDE);
      });
      shaped.forEach((item, index) => {
        const segment = own[index];
        if (!segment) return;
        const prior = index > 0 ? own[index - 1] : undefined;
        const priorShape = index > 0 ? shaped[index - 1] : undefined;
        const nextSegment = index < own.length - 1 ? own[index + 1] : undefined;
        const nextShape = index < own.length - 1 ? shaped[index + 1] : undefined;
        const previous =
          prior && priorShape && reach(prior) >= segment.start - epsilon ? priorShape : null;
        const next =
          !item.open && nextSegment && nextShape && reach(segment) >= nextSegment.start - epsilon
            ? nextShape
            : null;
        const from = previous ? previous.y : base;
        map.set(segment.id, {
          x0: item.x0,
          x1: item.x1,
          y: item.y,
          base,
          from,
          to: next ? next.y : null,
          rIn: Math.min(
            CORNER,
            (item.x1 - item.x0) / 2,
            previous ? (previous.x1 - previous.x0) / 2 : CORNER,
            Math.abs(item.y - from) / 2,
          ),
          rOut: next
            ? Math.min(
                CORNER,
                (next.x1 - next.x0) / 2,
                (item.x1 - item.x0) / 2,
                Math.abs(next.y - item.y) / 2,
              )
            : Math.min(CORNER, (item.x1 - item.x0) / 2, (base - item.y) / 2),
          open: item.open,
          drop:
            nowValue() === null || segment.end === null
              ? 1
              : ease((nowValue()! - segment.end) / GLIDE),
        });
      });
    }
    return map;
  });

  const running = createMemo(
    () =>
      new Map(
        timeline()
          .filter((segment) => segment.end === null && nowValue() !== null)
          .map((segment) => [segment.who, segment] as const),
      ),
  );
  const waitingCount = createMemo(
    () => [...running().values()].filter((segment) => segment.state === "waiting").length,
  );
  const toolCount = createMemo(
    () => [...running().values()].filter((segment) => segment.state === "tool").length,
  );

  const busyTime = (who: string) =>
    timeline()
      .filter((segment) => segment.who === who && segment.state !== "waiting")
      .reduce((total, segment) => total + (reach(segment) - segment.start), 0);

  const statusOf = (participant: TimingParticipant): { text: string; tone?: string } => {
    if (participant.kind === "person") {
      return waitingCount() > 0 ? { text: "Your turn", tone: "wait" } : { text: "" };
    }
    const live = running().get(participant.id);
    if (live) {
      if (live.state === "waiting") return { text: "Waiting", tone: "wait" };
      if (live.state === "tool") return { text: live.label || "Tool call", tone: "tool" };
      return { text: live.label || "Thinking" };
    }
    if (nowValue() !== null) return { text: "Idle", tone: "idle" };
    const busy = busyTime(participant.id);
    return busy > 0 ? { text: `${spell(busy)} busy`, tone: "idle" } : { text: "" };
  };

  const items = createMemo<Item[]>(() => [
    ...timeline().map((segment) => ({ kind: "seg" as const, seg: segment })),
    ...links().map((relay) => ({ kind: "hand" as const, hand: relay })),
  ]);
  const keyOf = (item: Item) => (item.kind === "seg" ? `s:${item.seg.id}` : `h:${item.hand.id}`);
  const timeOf = (item: Item) => (item.kind === "seg" ? item.seg.start : item.hand.at);
  const rowOf = (item: Item) =>
    item.kind === "seg"
      ? (rows().get(item.seg.who) ?? 0)
      : Math.min(rows().get(item.hand.from) ?? 0, rows().get(item.hand.to) ?? 0);

  const [hovered, setHovered] = createSignal<string | null>(null);
  const [focused, setFocused] = createSignal<string | null>(null);
  const active = () => hovered() ?? focused();
  const activeItem = createMemo(() => {
    const key = active();
    return key ? items().find((item) => keyOf(item) === key) : undefined;
  });

  const nodes = new Map<string, HTMLElement>();
  const [roving, setRoving] = createSignal<string | null>(null);
  const first = createMemo(() => {
    const firstItem = [...items()].toSorted((a, b) => timeOf(a) - timeOf(b))[0];
    return firstItem ? keyOf(firstItem) : null;
  });
  const tabStop = () => {
    const current = roving();
    return current && items().some((item) => keyOf(item) === current) ? current : first();
  };

  let tip: HTMLDivElement | undefined;

  const moveTo = (item: Item | undefined) => {
    if (!item) return;
    const key = keyOf(item);
    setRoving(() => key);
    nodes.get(key)?.focus();
  };

  const onKeyDown = (event: KeyboardEvent & { currentTarget: HTMLElement }, item: Item) => {
    const row = rowOf(item);
    const inRow = (index: number) =>
      items()
        .filter((other) => rowOf(other) === index)
        .toSorted((a, b) => timeOf(a) - timeOf(b));
    const line = inRow(row);
    const at = line.findIndex((other) => keyOf(other) === keyOf(item));
    const nearest = (index: number) =>
      inRow(index).toSorted(
        (a, b) => Math.abs(timeOf(a) - timeOf(item)) - Math.abs(timeOf(b) - timeOf(item)),
      )[0];
    const rowsUsed = [...new Set(items().map(rowOf))].toSorted((a, b) => a - b);
    const position = rowsUsed.indexOf(row);

    if (event.key === "ArrowRight") moveTo(line[at + 1]);
    else if (event.key === "ArrowLeft") moveTo(line[at - 1]);
    else if (event.key === "ArrowDown") {
      const below = rowsUsed[position + 1];
      moveTo(below === undefined ? undefined : nearest(below));
    } else if (event.key === "ArrowUp") {
      const above = rowsUsed[position - 1];
      moveTo(above === undefined ? undefined : nearest(above));
    } else if (event.key === "Home") moveTo(line[0]);
    else if (event.key === "End") moveTo(line[line.length - 1]);
    else if (event.key === "Escape" && focused()) setFocused(() => null);
    else return;
    event.preventDefault();
  };

  // The step card is placed after the plot has settled: jsdom and the browser agree on these boxes.
  createEffect(
    () => [activeItem(), geometry(), width(), people(), rows(), span()] as const,
    ([item, shapes, trackWidth, participants, rowMap, spanValue]) => {
      const tipEl = tip;
      const plotEl = plot;
      if (!tipEl || !plotEl || !item) return;
      const tipWidth = tipEl.offsetWidth;
      const tipHeight = tipEl.offsetHeight;
      let center: number;
      let above: number;
      let baseline: number;
      if (item.kind === "seg") {
        const shape = shapes.get(item.seg.id);
        center = shape ? (shape.x0 + shape.x1) / 2 : 0;
        above = (shape?.y ?? 0) - 4;
        baseline = shape?.base ?? 0;
      } else {
        center = (Math.min(spanValue, Math.max(0, item.hand.at)) / spanValue) * trackWidth;
        above = Math.min(rowMap.get(item.hand.from) ?? 0, rowMap.get(item.hand.to) ?? 0) * ROW + 20;
        baseline =
          Math.max(rowMap.get(item.hand.from) ?? 0, rowMap.get(item.hand.to) ?? 0) * ROW + BASE;
      }
      const plotHeight = participants.length * ROW;
      const top =
        baseline + 8 + tipHeight <= plotHeight + 30 ? baseline + 8 : above - tipHeight - 8;
      tipEl.style.left = `${Math.max(-plotEl.offsetLeft + 4, Math.min(center - tipWidth / 2, trackWidth - tipWidth))}px`;
      tipEl.style.top = `${top}px`;
    },
  );

  const describe = (item: Item): string => {
    if (item.kind === "hand") {
      const label = item.hand.label ? `“${item.hand.label}” ` : "work ";
      return `${nameOf(item.hand.from)} handed ${label}to ${nameOf(item.hand.to)} at ${clock(item.hand.at)}`;
    }
    const segment = item.seg;
    const live = segment.end === null;
    return `${nameOf(segment.who)}, ${STATE_WORD[segment.state].toLowerCase()}${segment.label ? `, ${segment.label}` : ""}, from ${clock(segment.start)}${live ? ", still running" : ` for ${spell(reach(segment) - segment.start)}`}`;
  };

  const tintOf = (segment: Segment) =>
    segment.state === "waiting"
      ? "var(--ui-atgc-amber)"
      : (colors().get(segment.who) ?? "var(--ui-atgc-blue)");

  const tints = createMemo(() => [...new Set([...colors().values(), "var(--ui-atgc-amber)"])]);
  const gradientId = (tint: string) => `${mask}f${tints().indexOf(tint)}`;

  return (
    <section
      class={cn("ui-atgc", props.className)}
      aria-labelledby={labelId}
      style={withVars({ "--ui-atgc-rows": people().length })}
    >
      <header class="ui-atgc__bar">
        <span class="ui-atgc__title" id={labelId} dir="auto" title={heading()}>
          {heading() || "Run"}
        </span>
        <span class="ui-atgc__sum">
          {waitingCount() > 0 ? (
            <span class="ui-atgc__sum-wait">
              {waitingCount() === 1 ? "Waiting on you" : `${waitingCount()} waiting on you`}
            </span>
          ) : null}
          {toolCount() > 0 ? (
            <span>
              <b>{toolCount()}</b> {toolCount() === 1 ? "tool call" : "tool calls"}
            </span>
          ) : null}
          <span class="ui-atgc__sum-time">{clock(nowValue() === null ? far() : nowValue()!)}</span>
        </span>
      </header>
      <div class="ui-atgc__grid">
        <ul class="ui-atgc__names" aria-label="Participants">
          <For each={people()} keyed={(participant) => participant.id}>
            {(participant) => (
              <li
                class="ui-atgc__who"
                title={participant().name}
                style={withVars({ "--ui-atgc-c": colors().get(participant().id) })}
              >
                <Mark
                  id={participant().id}
                  person={participant().kind === "person"}
                  busy={running().has(participant().id) && participant().kind !== "person"}
                />
                <span class="ui-atgc__name" dir="auto">
                  {nameOf(participant().id)}
                </span>
                <span class="ui-atgc__status" data-tone={statusOf(participant()).tone} dir="auto">
                  {statusOf(participant()).text}
                </span>
              </li>
            )}
          </For>
        </ul>
        <div
          ref={(element) => {
            plot = element;
          }}
          class="ui-atgc__plot"
          onMouseLeave={() => setHovered(() => null)}
        >
          <Show when={width() > 0}>
            <For each={ticks()}>
              {(second) =>
                second > 0 ? (
                  <span
                    class="ui-atgc__grid-line"
                    style={{ left: `${x(second)}px` }}
                    aria-hidden="true"
                  />
                ) : null
              }
            </For>
          </Show>
          <For each={people()} keyed={(participant) => participant.id}>
            {(participant) => (
              <span
                class="ui-atgc__base"
                style={{
                  top: `${(rows().get(participant().id) ?? 0) * ROW + BASE}px`,
                  width: `${width()}px`,
                }}
                aria-hidden="true"
              />
            )}
          </For>
          {people().length === 0 ? (
            <p class="ui-atgc__empty">No participants yet</p>
          ) : timeline().length === 0 && links().length === 0 ? (
            <p class="ui-atgc__empty">Nothing happened yet</p>
          ) : null}
          <Show when={width() > 0}>
            <svg
              class="ui-atgc__svg"
              width={width()}
              height={people().length * ROW}
              aria-hidden="true"
            >
              <defs>
                <For each={tints()}>
                  {(tint) => (
                    <linearGradient id={gradientId(tint)} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0" style={{ "stop-color": tint, "stop-opacity": 0.2 }} />
                      <stop offset="1" style={{ "stop-color": tint, "stop-opacity": 0.03 }} />
                    </linearGradient>
                  )}
                </For>
              </defs>
              <For each={timeline()} keyed={(segment) => segment.id}>
                {(segment) => {
                  const shape = createMemo(() => geometry().get(segment().id));
                  return (
                    <Show when={shape()}>
                      {(current) => (
                        <g
                          class="ui-atgc__seg"
                          data-state={segment().state}
                          data-dim={active() && active() !== `s:${segment().id}` ? "" : undefined}
                          style={withVars({ "--ui-atgc-c": tintOf(segment()) })}
                        >
                          <path
                            class="ui-atgc__area"
                            d={areaPath(current())}
                            fill={`url(#${gradientId(tintOf(segment()))})`}
                          />
                          <path class="ui-atgc__line" d={linePath(current())} />
                          {current().open ? (
                            <>
                              <circle
                                class="ui-atgc__pulse"
                                cx={current().x1}
                                cy={current().y}
                                r={3}
                              />
                              <circle
                                class="ui-atgc__dot"
                                cx={current().x1}
                                cy={current().y}
                                r={3}
                              />
                            </>
                          ) : null}
                        </g>
                      )}
                    </Show>
                  );
                }}
              </For>
            </svg>
          </Show>
          <Show when={width() > 0}>
            <ul class="ui-atgc__steps" aria-label={`${heading() || "Run"} – steps and hand-offs`}>
              <For each={timeline()} keyed={(segment) => segment.id}>
                {(segment) => {
                  const shape = createMemo(() => geometry().get(segment().id));
                  const item = createMemo<Item>(() => ({ kind: "seg", seg: segment() }));
                  const key = createMemo(() => keyOf(item()));
                  const length = createMemo(() => {
                    const current = shape();
                    return current ? current.x1 - current.x0 : 0;
                  });
                  const label = createMemo(
                    () =>
                      segment().label || (segment().state === "waiting" ? "Waiting on you" : ""),
                  );
                  onSettled(() => () => nodes.delete(key()));
                  return (
                    <Show when={shape()}>
                      {(current) => (
                        <li
                          ref={(element) => {
                            nodes.set(key(), element);
                          }}
                          class="ui-atgc__step"
                          data-state={segment().state}
                          aria-label={describe(item())}
                          tabindex={key() === tabStop() ? 0 : -1}
                          style={withVars({
                            "--ui-atgc-c": tintOf(segment()),
                            left: `${current().x0}px`,
                            width: `${Math.max(4, length())}px`,
                            top: `${current().y - 3}px`,
                            height: `${current().base - current().y + 3}px`,
                          })}
                          onMouseEnter={() => setHovered(() => key())}
                          onMouseLeave={() => setHovered((now) => (now === key() ? null : now))}
                          onFocusIn={(event) => {
                            setRoving(() => key());
                            if (event.currentTarget.matches(":focus-visible"))
                              setFocused(() => key());
                          }}
                          onFocusOut={() => setFocused(() => null)}
                          onKeyDown={(event) => onKeyDown(event, item())}
                        >
                          {label() && length() > 40 ? (
                            <span
                              class="ui-atgc__step-label"
                              dir="auto"
                              aria-hidden="true"
                              data-dim={active() && active() !== key() ? "" : undefined}
                            >
                              {label()}
                            </span>
                          ) : null}
                        </li>
                      )}
                    </Show>
                  );
                }}
              </For>
              <For each={links()} keyed={(relay) => relay.id}>
                {(relay, index) => {
                  const item = createMemo<Item>(() => ({ kind: "hand", hand: relay() }));
                  const key = createMemo(() => keyOf(item()));
                  const from = createMemo(() => rows().get(relay().from) ?? 0);
                  const to = createMemo(() => rows().get(relay().to) ?? 0);
                  const down = createMemo(() => to() > from());
                  const top = createMemo(() => from() * ROW + BASE);
                  const bottom = createMemo(() => to() * ROW + BASE);
                  const gap = createMemo(() => Math.abs(bottom() - top()));
                  const progress = createMemo(() =>
                    nowValue() === null
                      ? 1
                      : Math.min(1, Math.max(0, (nowValue()! - relay().at) / DRAW)),
                  );
                  const id = `${mask}h${index()}`;
                  const head = createMemo(() => (down() ? 4 : 4 + gap()));
                  const tail = createMemo(() => (down() ? 4 + gap() : 4));
                  const wire = createMemo(() => `M 5 ${head()} L 5 ${tail()}`);
                  onSettled(() => () => nodes.delete(key()));
                  return (
                    <li
                      ref={(element) => {
                        nodes.set(key(), element);
                      }}
                      class="ui-atgc__hand"
                      data-dim={active() && active() !== key() ? "" : undefined}
                      aria-label={describe(item())}
                      tabindex={key() === tabStop() ? 0 : -1}
                      style={withVars({
                        "--ui-atgc-c": colors().get(relay().from),
                        left: `${x(relay().at) - 5}px`,
                        top: `${Math.min(top(), bottom()) - 4}px`,
                        width: "10px",
                        height: `${gap() + 8}px`,
                      })}
                      onMouseEnter={() => setHovered(() => key())}
                      onMouseLeave={() => setHovered((now) => (now === key() ? null : now))}
                      onFocusIn={(event) => {
                        setRoving(() => key());
                        if (event.currentTarget.matches(":focus-visible")) setFocused(() => key());
                      }}
                      onFocusOut={() => setFocused(() => null)}
                      onKeyDown={(event) => onKeyDown(event, item())}
                    >
                      <svg
                        class="ui-atgc__hand-svg"
                        width={10}
                        height={gap() + 8}
                        aria-hidden="true"
                      >
                        <mask
                          id={id}
                          maskUnits="userSpaceOnUse"
                          x={0}
                          y={0}
                          width={10}
                          height={gap() + 8}
                        >
                          <path
                            d={wire()}
                            pathLength={1}
                            fill="none"
                            stroke="#fff"
                            stroke-width={4}
                            style={{ "stroke-dasharray": `${progress()} 1` }}
                          />
                        </mask>
                        <path class="ui-atgc__hand-wire" d={wire()} mask={`url(#${id})`} />
                        {progress() >= 1 ? (
                          <circle class="ui-atgc__hand-dot" cx={5} cy={tail()} r={2.5} />
                        ) : null}
                      </svg>
                    </li>
                  );
                }}
              </For>
            </ul>
          </Show>
          {nowValue() !== null && width() > 0 ? (
            <span class="ui-atgc__now" style={{ left: `${x(nowValue()!)}px` }} aria-hidden="true" />
          ) : null}
          <Show when={activeItem()}>
            {(item) => {
              const seg = () => {
                const value = item();
                return value.kind === "seg" ? value.seg : undefined;
              };
              const hand = () => {
                const value = item();
                return value.kind === "hand" ? value.hand : undefined;
              };
              return (
                <div
                  ref={(element) => {
                    tip = element;
                  }}
                  class="ui-atgc__tip"
                  role="tooltip"
                  style={withVars({
                    "--ui-atgc-c": seg() ? tintOf(seg()!) : colors().get(hand()!.from),
                  })}
                >
                  {seg() ? (
                    <>
                      <span
                        class="ui-atgc__tip-head"
                        style={withVars({ "--ui-atgc-c": colors().get(seg()!.who) })}
                      >
                        <Mark
                          id={seg()!.who}
                          person={people()[rows().get(seg()!.who) ?? 0]?.kind === "person"}
                        />
                        <bdi>{nameOf(seg()!.who)}</bdi>
                        <span class="ui-atgc__tip-state" data-state={seg()!.state}>
                          {STATE_WORD[seg()!.state]}
                        </span>
                      </span>
                      {seg()!.label ? (
                        <span class="ui-atgc__tip-label" dir="auto">
                          {seg()!.label}
                        </span>
                      ) : null}
                      <span class="ui-atgc__tip-meta">
                        {clock(seg()!.start)} –{" "}
                        {seg()!.end === null && nowValue() !== null ? "now" : clock(reach(seg()!))}
                        {" · "}
                        {seg()!.end === null && nowValue() !== null
                          ? `${spell(reach(seg()!) - seg()!.start)} so far`
                          : spell(reach(seg()!) - seg()!.start)}
                      </span>
                    </>
                  ) : (
                    <>
                      <span class="ui-atgc__tip-head">
                        <bdi>{nameOf(hand()!.from)}</bdi>
                        <span class="ui-atgc__tip-to" aria-hidden="true">
                          →
                        </span>
                        <bdi>{nameOf(hand()!.to)}</bdi>
                      </span>
                      {hand()!.label ? (
                        <span class="ui-atgc__tip-label" dir="auto">
                          {hand()!.label}
                        </span>
                      ) : null}
                      <span class="ui-atgc__tip-meta">Handed over at {clock(hand()!.at)}</span>
                    </>
                  )}
                </div>
              );
            }}
          </Show>
        </div>
        <div class="ui-atgc__gutter" aria-hidden="true" />
        <div class="ui-atgc__axis" aria-hidden="true">
          <Show when={width() > 0}>
            <For each={ticks()}>
              {(second) => (
                <span
                  class="ui-atgc__tick"
                  style={{ left: `${x(second)}px` }}
                  data-edge={second === 0 ? "start" : x(second) > width() - 24 ? "end" : undefined}
                  data-hide={
                    nowValue() !== null && Math.abs(x(second) - x(nowValue()!)) < 34
                      ? ""
                      : undefined
                  }
                >
                  {clock(second)}
                </span>
              )}
            </For>
          </Show>
          {nowValue() !== null && width() > 0 ? (
            <span class="ui-atgc__now-pill" style={{ left: `${x(nowValue()!)}px` }}>
              {clock(nowValue()!)}
            </span>
          ) : null}
        </div>
      </div>
    </section>
  );
}
