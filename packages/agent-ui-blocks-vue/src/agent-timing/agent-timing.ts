import {
  computed,
  defineComponent,
  h,
  onMounted,
  onUnmounted,
  onUpdated,
  ref,
  shallowRef,
  useId,
  watch,
  type PropType,
} from "vue";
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

const Mark = defineComponent({
  name: "Mark",
  props: {
    id: { type: String, required: true },
    person: { type: Boolean, required: true },
    busy: { type: Boolean, default: false },
  },
  setup(props) {
    return () => {
      const bits = props.person ? [1, 1, 1, 1, 1, 1, 1, 1, 1] : pixels(props.id);
      return h(
        "span",
        {
          className: "ui-atgc__mark",
          "data-busy": props.busy ? "" : undefined,
          "aria-hidden": "true",
        },
        bits.map((on, index) =>
          h("i", {
            key: index,
            "data-on": on ? "" : undefined,
            style: { animationDelay: `${DELAYS[index] ?? 0}ms` },
          }),
        ),
      );
    };
  },
});

export const AgentTiming = defineComponent({
  name: "AgentTiming",
  inheritAttrs: false,
  props: {
    participants: { type: Array as PropType<TimingParticipant[]>, required: true },
    segments: { type: Array as PropType<TimingSegment[]>, required: true },
    relays: { type: Array as PropType<TimingRelay[]>, default: () => NO_RELAYS },
    now: { type: Number, default: undefined },
    duration: { type: Number, default: undefined },
    title: { type: String, default: "Run" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const labelId = useId();
    const mask = labelId.replace(/[^a-zA-Z0-9]/g, "");

    const people = computed(() =>
      (Array.isArray(props.participants) ? props.participants : []).filter(
        (participant, index, all) =>
          Boolean(participant) &&
          typeof participant.id === "string" &&
          Boolean(participant.id) &&
          all.findIndex((other) => other?.id === participant.id) === index,
      ),
    );
    const rows = computed(
      () => new Map(people.value.map((participant, index) => [participant.id, index])),
    );

    const colors = computed(() => {
      const map = new Map<string, string>();
      let agents = 0;
      for (const participant of people.value) {
        if (participant.kind === "person") {
          map.set(participant.id, "var(--ui-atgc-person)");
          continue;
        }
        if (participant.color != null) {
          map.set(participant.id, participant.color);
          continue;
        }
        map.set(
          participant.id,
          agents === 0 ? "var(--ui-atgc-blue)" : (PALETTE[agents - 1] ?? "var(--ui-atgc-blue)"),
        );
        agents += 1;
      }
      return map;
    });

    const nameOf = (id: string) =>
      (people.value.find((participant) => participant.id === id)?.name ?? "").trim() || "Agent";

    const nowValue = computed(() => num(props.now));

    const timeline = computed<Segment[]>(() => {
      const list: Segment[] = [];
      for (const raw of Array.isArray(props.segments) ? props.segments : []) {
        if (!raw || !rows.value.has(raw.who) || !(raw.state in LEVEL)) continue;
        const start = num(raw.start);
        if (start === null) continue;
        const end = num(raw.end);
        const stop = end === null ? null : Math.max(start, end);
        if (stop === null && nowValue.value !== null && start > nowValue.value) continue;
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

    const links = computed<Relay[]>(() => {
      const list: Relay[] = [];
      for (const raw of Array.isArray(props.relays) ? props.relays : []) {
        const at = num(raw?.at);
        if (
          !raw ||
          at === null ||
          !rows.value.has(raw.from) ||
          !rows.value.has(raw.to) ||
          raw.from === raw.to
        )
          continue;
        if (nowValue.value !== null && at > nowValue.value) continue;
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

    const far = computed(() =>
      Math.max(
        nowValue.value ?? 0,
        ...timeline.value.map((segment) => segment.end ?? nowValue.value ?? segment.start),
        ...links.value.map((link) => link.at),
        1,
      ),
    );
    const asked = computed(() => num(props.duration));
    const span = computed(() =>
      Math.max(asked.value ?? 0, far.value * (asked.value ? 1 : 1.08), 1),
    );

    const reach = (segment: Segment) =>
      Math.min(span.value, segment.end ?? nowValue.value ?? segment.start);

    const plotRef = ref<HTMLDivElement | null>(null);
    const width = shallowRef(0);
    let observer: ResizeObserver | undefined;
    onMounted(() => {
      const element = plotRef.value;
      if (!element) return;
      width.value = element.clientWidth;
      observer = new ResizeObserver(() => {
        width.value = element.clientWidth;
      });
      observer.observe(element);
    });
    onUnmounted(() => observer?.disconnect());

    const x = (seconds: number) =>
      (Math.min(span.value, Math.max(0, seconds)) / span.value) * width.value;
    const step = computed(() => tickStep(span.value, width.value || 400));
    const ticks = computed(() => {
      const list: number[] = [];
      for (let second = 0; second <= span.value + 1e-6 && list.length < 200; second += step.value) {
        list.push(second);
      }
      return list;
    });

    const geometry = computed(() => {
      const epsilon = span.value * 0.002;
      const map = new Map<string, Geometry>();
      for (const participant of people.value) {
        const row = rows.value.get(participant.id) ?? 0;
        const base = row * ROW + BASE;
        const own = timeline.value.filter((segment) => segment.who === participant.id);
        const shaped = own.map((segment, index) => {
          const next = own[index + 1];
          const x0 = x(segment.start);
          return {
            x0,
            x1: Math.max(x0 + 1, x(next ? Math.min(reach(segment), next.start) : reach(segment))),
            y: row * ROW + LEVEL[segment.state],
            open: segment.end === null && nowValue.value !== null && !next,
          };
        });
        shaped.forEach((item, index) => {
          if (nowValue.value === null) return;
          const segment = own[index];
          const prior = index > 0 ? own[index - 1] : undefined;
          const priorShape = index > 0 ? shaped[index - 1] : undefined;
          if (!segment) return;
          const previous =
            prior && priorShape && reach(prior) >= segment.start - epsilon ? priorShape.y : base;
          item.y = previous + (item.y - previous) * ease((nowValue.value - segment.start) / GLIDE);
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
              nowValue.value === null || segment.end === null
                ? 1
                : ease((nowValue.value - segment.end) / GLIDE),
          });
        });
      }
      return map;
    });

    const running = computed(
      () =>
        new Map(
          timeline.value
            .filter((segment) => segment.end === null && nowValue.value !== null)
            .map((segment) => [segment.who, segment] as const),
        ),
    );
    const waitingCount = computed(
      () => [...running.value.values()].filter((segment) => segment.state === "waiting").length,
    );
    const toolCount = computed(
      () => [...running.value.values()].filter((segment) => segment.state === "tool").length,
    );

    const busyTime = (who: string) =>
      timeline.value
        .filter((segment) => segment.who === who && segment.state !== "waiting")
        .reduce((total, segment) => total + (reach(segment) - segment.start), 0);

    const statusOf = (participant: TimingParticipant): { text: string; tone?: string } => {
      if (participant.kind === "person") {
        return waitingCount.value > 0 ? { text: "Your turn", tone: "wait" } : { text: "" };
      }
      const live = running.value.get(participant.id);
      if (live) {
        if (live.state === "waiting") return { text: "Waiting", tone: "wait" };
        if (live.state === "tool") return { text: live.label || "Tool call", tone: "tool" };
        return { text: live.label || "Thinking" };
      }
      if (nowValue.value !== null) return { text: "Idle", tone: "idle" };
      const busy = busyTime(participant.id);
      return busy > 0 ? { text: `${spell(busy)} busy`, tone: "idle" } : { text: "" };
    };

    const items = computed<Item[]>(() => [
      ...timeline.value.map((segment) => ({ kind: "seg" as const, seg: segment })),
      ...links.value.map((relay) => ({ kind: "hand" as const, hand: relay })),
    ]);
    const keyOf = (item: Item) => (item.kind === "seg" ? `s:${item.seg.id}` : `h:${item.hand.id}`);
    const timeOf = (item: Item) => (item.kind === "seg" ? item.seg.start : item.hand.at);
    const rowOf = (item: Item) =>
      item.kind === "seg"
        ? (rows.value.get(item.seg.who) ?? 0)
        : Math.min(rows.value.get(item.hand.from) ?? 0, rows.value.get(item.hand.to) ?? 0);

    const hovered = shallowRef<string | null>(null);
    const focused = shallowRef<string | null>(null);
    const active = computed(() => hovered.value ?? focused.value);
    const activeItem = computed(() =>
      active.value ? items.value.find((item) => keyOf(item) === active.value) : undefined,
    );

    const nodes = new Map<string, HTMLElement>();
    const roving = shallowRef<string | null>(null);
    const firstItem = computed(() => [...items.value].toSorted((a, b) => timeOf(a) - timeOf(b))[0]);
    const first = computed(() => (firstItem.value ? keyOf(firstItem.value) : null));
    const tabStop = computed(() =>
      roving.value && items.value.some((item) => keyOf(item) === roving.value)
        ? roving.value
        : first.value,
    );

    const tipRef = ref<HTMLDivElement | null>(null);

    const moveTo = (item: Item | undefined) => {
      if (!item) return;
      const key = keyOf(item);
      roving.value = key;
      nodes.get(key)?.focus();
    };

    const onKeyDown = (event: KeyboardEvent, item: Item) => {
      const row = rowOf(item);
      const inRow = (index: number) =>
        items.value
          .filter((other) => rowOf(other) === index)
          .toSorted((a, b) => timeOf(a) - timeOf(b));
      const line = inRow(row);
      const at = line.findIndex((other) => keyOf(other) === keyOf(item));
      const nearest = (index: number) =>
        inRow(index).toSorted(
          (a, b) => Math.abs(timeOf(a) - timeOf(item)) - Math.abs(timeOf(b) - timeOf(item)),
        )[0];
      const rowsUsed = [...new Set(items.value.map(rowOf))].toSorted((a, b) => a - b);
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
      else if (event.key === "Escape" && focused.value) focused.value = null;
      else return;
      event.preventDefault();
    };

    const bind = (item: Item) => ({
      ref: ((element: HTMLElement | null) => {
        if (element) nodes.set(keyOf(item), element);
        else nodes.delete(keyOf(item));
      }) as never,
      tabindex: keyOf(item) === tabStop.value ? 0 : -1,
      onMouseenter: () => {
        hovered.value = keyOf(item);
      },
      onMouseleave: () => {
        if (hovered.value === keyOf(item)) hovered.value = null;
      },
      onFocusin: (event: FocusEvent) => {
        roving.value = keyOf(item);
        if ((event.currentTarget as HTMLElement).matches(":focus-visible"))
          focused.value = keyOf(item);
      },
      onFocusout: () => {
        focused.value = null;
      },
      onKeydown: (event: KeyboardEvent) => onKeyDown(event, item),
    });

    const placeTip = () => {
      const tip = tipRef.value;
      const plot = plotRef.value;
      if (!tip || !plot || !activeItem.value) return;
      const tipWidth = tip.offsetWidth;
      const tipHeight = tip.offsetHeight;
      let center: number;
      let above: number;
      let baseline: number;
      if (activeItem.value.kind === "seg") {
        const shape = geometry.value.get(activeItem.value.seg.id);
        center = shape ? (shape.x0 + shape.x1) / 2 : 0;
        above = (shape?.y ?? 0) - 4;
        baseline = shape?.base ?? 0;
      } else {
        center = x(activeItem.value.hand.at);
        above =
          Math.min(
            rows.value.get(activeItem.value.hand.from) ?? 0,
            rows.value.get(activeItem.value.hand.to) ?? 0,
          ) *
            ROW +
          20;
        baseline =
          Math.max(
            rows.value.get(activeItem.value.hand.from) ?? 0,
            rows.value.get(activeItem.value.hand.to) ?? 0,
          ) *
            ROW +
          BASE;
      }
      const plotHeight = people.value.length * ROW;
      const top =
        baseline + 8 + tipHeight <= plotHeight + 30 ? baseline + 8 : above - tipHeight - 8;
      tip.style.left = `${Math.max(-plot.offsetLeft + 4, Math.min(center - tipWidth / 2, width.value - tipWidth))}px`;
      tip.style.top = `${top}px`;
    };
    onMounted(placeTip);
    onUpdated(placeTip);
    watch([activeItem, width], placeTip, { flush: "post" });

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
        : (colors.value.get(segment.who) ?? "var(--ui-atgc-blue)");

    const tints = computed(() => [...new Set([...colors.value.values(), "var(--ui-atgc-amber)"])]);
    const gradientId = (tint: string) => `${mask}f${tints.value.indexOf(tint)}`;

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = cn("ui-atgc", props.className, attrClass as string | undefined);
      return h(
        "section",
        {
          ...rest,
          className: classValue,
          "aria-labelledby": labelId,
          style: withVars({ "--ui-atgc-rows": people.value.length }),
        },
        [
          h("header", { className: "ui-atgc__bar" }, [
            h(
              "span",
              {
                className: "ui-atgc__title",
                id: labelId,
                dir: "auto",
                title: props.title,
              },
              props.title || "Run",
            ),
            h("span", { className: "ui-atgc__sum" }, [
              waitingCount.value > 0
                ? h(
                    "span",
                    { className: "ui-atgc__sum-wait" },
                    waitingCount.value === 1
                      ? "Waiting on you"
                      : `${waitingCount.value} waiting on you`,
                  )
                : null,
              toolCount.value > 0
                ? h("span", {}, [
                    h("b", {}, toolCount.value),
                    ` ${toolCount.value === 1 ? "tool call" : "tool calls"}`,
                  ])
                : null,
              h(
                "span",
                { className: "ui-atgc__sum-time" },
                clock(nowValue.value === null ? far.value : nowValue.value),
              ),
            ]),
          ]),
          h("div", { className: "ui-atgc__grid" }, [
            h(
              "ul",
              { className: "ui-atgc__names", "aria-label": "Participants" },
              people.value.map((participant) => {
                const status = statusOf(participant);
                return h(
                  "li",
                  {
                    key: participant.id,
                    className: "ui-atgc__who",
                    title: participant.name,
                    style: withVars({ "--ui-atgc-c": colors.value.get(participant.id) }),
                  },
                  [
                    h(Mark, {
                      id: participant.id,
                      person: participant.kind === "person",
                      busy: running.value.has(participant.id) && participant.kind !== "person",
                    }),
                    h("span", { className: "ui-atgc__name", dir: "auto" }, nameOf(participant.id)),
                    h(
                      "span",
                      { className: "ui-atgc__status", "data-tone": status.tone, dir: "auto" },
                      status.text,
                    ),
                  ],
                );
              }),
            ),
            h(
              "div",
              {
                ref: plotRef,
                className: "ui-atgc__plot",
                onMouseleave: () => {
                  hovered.value = null;
                },
              },
              [
                width.value > 0
                  ? ticks.value.map((second) =>
                      second > 0
                        ? h("span", {
                            key: second,
                            className: "ui-atgc__grid-line",
                            style: { left: `${x(second)}px` },
                            "aria-hidden": "true",
                          })
                        : null,
                    )
                  : null,
                people.value.map((participant) =>
                  h("span", {
                    key: participant.id,
                    className: "ui-atgc__base",
                    style: {
                      top: `${(rows.value.get(participant.id) ?? 0) * ROW + BASE}px`,
                      width: `${width.value}px`,
                    },
                    "aria-hidden": "true",
                  }),
                ),
                people.value.length === 0
                  ? h("p", { className: "ui-atgc__empty" }, "No participants yet")
                  : timeline.value.length === 0 && links.value.length === 0
                    ? h("p", { className: "ui-atgc__empty" }, "Nothing happened yet")
                    : null,
                width.value > 0
                  ? h(
                      "svg",
                      {
                        class: "ui-atgc__svg",
                        width: width.value,
                        height: people.value.length * ROW,
                        "aria-hidden": "true",
                      },
                      [
                        h("defs", {}, [
                          ...tints.value.map((tint) =>
                            h(
                              "linearGradient",
                              {
                                key: tint,
                                id: gradientId(tint),
                                x1: "0",
                                y1: "0",
                                x2: "0",
                                y2: "1",
                              },
                              [
                                h("stop", {
                                  offset: "0",
                                  style: { stopColor: tint, stopOpacity: 0.2 },
                                }),
                                h("stop", {
                                  offset: "1",
                                  style: { stopColor: tint, stopOpacity: 0.03 },
                                }),
                              ],
                            ),
                          ),
                        ]),
                        ...timeline.value.map((segment) => {
                          const shape = geometry.value.get(segment.id);
                          if (!shape) return null;
                          const tint = tintOf(segment);
                          return h(
                            "g",
                            {
                              key: segment.id,
                              class: "ui-atgc__seg",
                              "data-state": segment.state,
                              "data-dim":
                                active.value && active.value !== `s:${segment.id}` ? "" : undefined,
                              style: withVars({ "--ui-atgc-c": tint }),
                            },
                            [
                              h("path", {
                                class: "ui-atgc__area",
                                d: areaPath(shape),
                                fill: `url(#${gradientId(tint)})`,
                              }),
                              h("path", { class: "ui-atgc__line", d: linePath(shape) }),
                              shape.open
                                ? [
                                    h("circle", {
                                      class: "ui-atgc__pulse",
                                      cx: shape.x1,
                                      cy: shape.y,
                                      r: 3,
                                    }),
                                    h("circle", {
                                      class: "ui-atgc__dot",
                                      cx: shape.x1,
                                      cy: shape.y,
                                      r: 3,
                                    }),
                                  ]
                                : null,
                            ],
                          );
                        }),
                      ],
                    )
                  : null,
                width.value > 0
                  ? h(
                      "ul",
                      {
                        className: "ui-atgc__steps",
                        "aria-label": `${props.title || "Run"} – steps and hand-offs`,
                      },
                      [
                        ...timeline.value.map((segment) => {
                          const shape = geometry.value.get(segment.id);
                          if (!shape) return null;
                          const item: Item = { kind: "seg", seg: segment };
                          const length = shape.x1 - shape.x0;
                          const label =
                            segment.label || (segment.state === "waiting" ? "Waiting on you" : "");
                          return h(
                            "li",
                            {
                              ...bind(item),
                              key: segment.id,
                              className: "ui-atgc__step",
                              "data-state": segment.state,
                              "aria-label": describe(item),
                              style: withVars({
                                "--ui-atgc-c": tintOf(segment),
                                left: `${shape.x0}px`,
                                width: `${Math.max(4, length)}px`,
                                top: `${shape.y - 3}px`,
                                height: `${shape.base - shape.y + 3}px`,
                              }),
                            },
                            label && length > 40
                              ? h(
                                  "span",
                                  {
                                    className: "ui-atgc__step-label",
                                    dir: "auto",
                                    "aria-hidden": "true",
                                    "data-dim":
                                      active.value && active.value !== keyOf(item) ? "" : undefined,
                                  },
                                  label,
                                )
                              : (null as never),
                          );
                        }),
                        ...links.value.map((relay, index) => {
                          const item: Item = { kind: "hand", hand: relay };
                          const from = rows.value.get(relay.from) ?? 0;
                          const to = rows.value.get(relay.to) ?? 0;
                          const down = to > from;
                          const top = from * ROW + BASE;
                          const bottom = to * ROW + BASE;
                          const gap = Math.abs(bottom - top);
                          const progress =
                            nowValue.value === null
                              ? 1
                              : Math.min(1, Math.max(0, (nowValue.value - relay.at) / DRAW));
                          const id = `${mask}h${index}`;
                          const head = down ? 4 : 4 + gap;
                          const tail = down ? 4 + gap : 4;
                          const wire = `M 5 ${head} L 5 ${tail}`;
                          return h(
                            "li",
                            {
                              ...bind(item),
                              key: relay.id,
                              className: "ui-atgc__hand",
                              "data-dim":
                                active.value && active.value !== keyOf(item) ? "" : undefined,
                              "aria-label": describe(item),
                              style: withVars({
                                "--ui-atgc-c": colors.value.get(relay.from),
                                left: `${x(relay.at) - 5}px`,
                                top: `${Math.min(top, bottom) - 4}px`,
                                width: "10px",
                                height: `${gap + 8}px`,
                              }),
                            },
                            h(
                              "svg",
                              {
                                class: "ui-atgc__hand-svg",
                                width: 10,
                                height: gap + 8,
                                "aria-hidden": "true",
                              },
                              [
                                h(
                                  "mask",
                                  {
                                    id,
                                    maskUnits: "userSpaceOnUse",
                                    x: 0,
                                    y: 0,
                                    width: 10,
                                    height: gap + 8,
                                  },
                                  [
                                    h("path", {
                                      d: wire,
                                      pathLength: 1,
                                      fill: "none",
                                      stroke: "#fff",
                                      strokeWidth: 4,
                                      style: { strokeDasharray: `${progress} 1` },
                                    }),
                                  ],
                                ),
                                h("path", {
                                  class: "ui-atgc__hand-wire",
                                  d: wire,
                                  mask: `url(#${id})`,
                                }),
                                progress >= 1
                                  ? h("circle", {
                                      class: "ui-atgc__hand-dot",
                                      cx: 5,
                                      cy: tail,
                                      r: 2.5,
                                    })
                                  : null,
                              ],
                            ),
                          );
                        }),
                      ],
                    )
                  : null,
                nowValue.value !== null && width.value > 0
                  ? h("span", {
                      className: "ui-atgc__now",
                      style: { left: `${x(nowValue.value)}px` },
                      "aria-hidden": "true",
                    })
                  : null,
                activeItem.value
                  ? h(
                      "div",
                      {
                        ref: tipRef,
                        className: "ui-atgc__tip",
                        role: "tooltip",
                        style: withVars({
                          "--ui-atgc-c":
                            activeItem.value.kind === "seg"
                              ? tintOf(activeItem.value.seg)
                              : colors.value.get(activeItem.value.hand.from),
                        }),
                      },
                      activeItem.value.kind === "seg"
                        ? [
                            h(
                              "span",
                              {
                                className: "ui-atgc__tip-head",
                                style: withVars({
                                  "--ui-atgc-c": colors.value.get(activeItem.value.seg.who),
                                }),
                              },
                              [
                                h(Mark, {
                                  id: activeItem.value.seg.who,
                                  person:
                                    people.value[rows.value.get(activeItem.value.seg.who) ?? 0]
                                      ?.kind === "person",
                                }),
                                h("bdi", {}, nameOf(activeItem.value.seg.who)),
                                h(
                                  "span",
                                  {
                                    className: "ui-atgc__tip-state",
                                    "data-state": activeItem.value.seg.state,
                                  },
                                  STATE_WORD[activeItem.value.seg.state],
                                ),
                              ],
                            ),
                            activeItem.value.seg.label
                              ? h(
                                  "span",
                                  { className: "ui-atgc__tip-label", dir: "auto" },
                                  activeItem.value.seg.label,
                                )
                              : null,
                            h("span", { className: "ui-atgc__tip-meta" }, [
                              `${clock(activeItem.value.seg.start)} – `,
                              activeItem.value.seg.end === null && nowValue.value !== null
                                ? "now"
                                : clock(reach(activeItem.value.seg)),
                              " · ",
                              activeItem.value.seg.end === null && nowValue.value !== null
                                ? `${spell(reach(activeItem.value.seg) - activeItem.value.seg.start)} so far`
                                : spell(reach(activeItem.value.seg) - activeItem.value.seg.start),
                            ]),
                          ]
                        : [
                            h("span", { className: "ui-atgc__tip-head" }, [
                              h("bdi", {}, nameOf(activeItem.value.hand.from)),
                              h(
                                "span",
                                { className: "ui-atgc__tip-to", "aria-hidden": "true" },
                                "→",
                              ),
                              h("bdi", {}, nameOf(activeItem.value.hand.to)),
                            ]),
                            activeItem.value.hand.label
                              ? h(
                                  "span",
                                  { className: "ui-atgc__tip-label", dir: "auto" },
                                  activeItem.value.hand.label,
                                )
                              : null,
                            h(
                              "span",
                              { className: "ui-atgc__tip-meta" },
                              `Handed over at ${clock(activeItem.value.hand.at)}`,
                            ),
                          ],
                    )
                  : null,
              ],
            ),
            h("div", { className: "ui-atgc__gutter", "aria-hidden": "true" }),
            h("div", { className: "ui-atgc__axis", "aria-hidden": "true" }, [
              width.value > 0
                ? ticks.value.map((second) =>
                    h(
                      "span",
                      {
                        key: second,
                        className: "ui-atgc__tick",
                        style: { left: `${x(second)}px` },
                        "data-edge":
                          second === 0 ? "start" : x(second) > width.value - 24 ? "end" : undefined,
                        "data-hide":
                          nowValue.value !== null && Math.abs(x(second) - x(nowValue.value)) < 34
                            ? ""
                            : undefined,
                      },
                      clock(second),
                    ),
                  )
                : null,
              nowValue.value !== null && width.value > 0
                ? h(
                    "span",
                    { className: "ui-atgc__now-pill", style: { left: `${x(nowValue.value)}px` } },
                    clock(nowValue.value),
                  )
                : null,
            ]),
          ]),
        ],
      );
    };
  },
});
