import {
  afterNextRender,
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  viewChild,
  viewChildren,
} from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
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

const PALETTE = [
  "rgba(166, 81, 240, 0.85)",
  "rgba(20, 179, 240, 0.85)",
  "rgba(95, 200, 138, 0.9)",
  "rgba(238, 62, 158, 0.8)",
  "rgba(94, 106, 210, 0.85)",
  "rgba(20, 160, 150, 0.85)",
];

const DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];

const ROW = 64;
const BASE = 52;
const LEVEL: Record<TimingSegment["state"], number> = { thinking: 30, tool: 13, waiting: 30 };
const CORNER = 5;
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

interface StepRow {
  item: Item;
  seg: Segment;
  key: string;
  shape: Geometry;
  d: string;
  area: string;
  style: string;
  label: string;
  describe: string;
  tab: boolean;
  dim: boolean;
  labelDim: boolean;
  tint: string;
  length: number;
}

interface HandRow {
  item: Item;
  hand: Relay;
  key: string;
  wire: string;
  maskId: string;
  progress: number;
  top: number;
  left: number;
  width: number;
  height: number;
  tail: number;
  style: string;
  describe: string;
  tab: boolean;
  dim: boolean;
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, value) : null;
}

function formatClock(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

function formatSpell(seconds: number): string {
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

let nextId = 0;

@Component({
  selector: "dz-agent-timing",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <section [attr.class]="rootClass()" [attr.aria-labelledby]="labelId" [attr.style]="rootStyle()">
      <header class="ui-atgc__bar">
        <span class="ui-atgc__title" [id]="labelId" dir="auto" [attr.title]="title()">
          {{ title() || "Run" }}
        </span>
        <span class="ui-atgc__sum">
          @if (waitingCount() > 0) {
            <span class="ui-atgc__sum-wait">
              {{ waitingCount() === 1 ? "Waiting on you" : waitingCount() + " waiting on you" }}
            </span>
          }
          @if (toolCount() > 0) {
            <span>
              <b>{{ toolCount() }}</b> {{ toolCount() === 1 ? "tool call" : "tool calls" }}
            </span>
          }
          <span class="ui-atgc__sum-time">{{
            clock(nowValue() === null ? far() : nowValue()!)
          }}</span>
        </span>
      </header>
      <div class="ui-atgc__grid">
        <ul class="ui-atgc__names" aria-label="Participants">
          @for (participant of people(); track participant.id) {
            <li
              class="ui-atgc__who"
              [attr.title]="participant.name"
              [attr.style]="whoStyle(participant)"
            >
              <span
                class="ui-atgc__mark"
                [attr.data-busy]="busy(participant) ? '' : null"
                aria-hidden="true"
              >
                @for (on of bits(participant); track $index) {
                  <i [attr.data-on]="on ? '' : null" [attr.style]="delayStyle($index)"></i>
                }
              </span>
              <span class="ui-atgc__name" dir="auto">{{ nameOf(participant.id) }}</span>
              <span
                class="ui-atgc__status"
                [attr.data-tone]="statusOf(participant).tone"
                dir="auto"
              >
                {{ statusOf(participant).text }}
              </span>
            </li>
          }
        </ul>
        <div #plot class="ui-atgc__plot" (mouseleave)="hovered.set(null)">
          @if (width() > 0) {
            @for (second of ticks(); track second) {
              @if (second > 0) {
                <span
                  class="ui-atgc__grid-line"
                  [attr.style]="leftStyle(x(second))"
                  aria-hidden="true"
                ></span>
              }
            }
          }
          @for (participant of people(); track participant.id) {
            <span
              class="ui-atgc__base"
              [attr.style]="baseStyle(participant)"
              aria-hidden="true"
            ></span>
          }
          @if (people().length === 0) {
            <p class="ui-atgc__empty">No participants yet</p>
          } @else if (timeline().length === 0 && links().length === 0) {
            <p class="ui-atgc__empty">Nothing happened yet</p>
          }
          @if (width() > 0) {
            <svg
              class="ui-atgc__svg"
              [attr.width]="width()"
              [attr.height]="people().length * ROW"
              aria-hidden="true"
            >
              <defs>
                @for (tint of tints(); track tint) {
                  <linearGradient [attr.id]="gradientId(tint)" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" [attr.style]="stopStyle(tint, 0.2)" />
                    <stop offset="1" [attr.style]="stopStyle(tint, 0.03)" />
                  </linearGradient>
                }
              </defs>
              @for (row of stepRows(); track row.seg.id) {
                <g
                  class="ui-atgc__seg"
                  [attr.data-state]="row.seg.state"
                  [attr.data-dim]="row.dim ? '' : null"
                  [attr.style]="row.style"
                >
                  <path
                    class="ui-atgc__area"
                    [attr.d]="row.area"
                    [attr.fill]="'url(#' + gradientId(row.tint) + ')'"
                  />
                  <path class="ui-atgc__line" [attr.d]="row.d" />
                  @if (row.shape.open) {
                    <circle
                      class="ui-atgc__pulse"
                      [attr.cx]="row.shape.x1"
                      [attr.cy]="row.shape.y"
                      r="3"
                    />
                    <circle
                      class="ui-atgc__dot"
                      [attr.cx]="row.shape.x1"
                      [attr.cy]="row.shape.y"
                      r="3"
                    />
                  }
                </g>
              }
            </svg>
          }
          @if (width() > 0) {
            <ul
              class="ui-atgc__steps"
              [attr.aria-label]="(title() || 'Run') + ' – steps and hand-offs'"
            >
              @for (row of stepRows(); track row.seg.id) {
                <li
                  #stop
                  class="ui-atgc__step"
                  [attr.tabindex]="row.tab ? 0 : -1"
                  [attr.data-state]="row.seg.state"
                  [attr.aria-label]="row.describe"
                  [attr.style]="row.style"
                  (mouseenter)="hovered.set(row.key)"
                  (mouseleave)="unhover(row.key)"
                  (focus)="focusItem(row.key, $event)"
                  (blur)="focused.set(null)"
                  (keydown)="onKey(row.item, $event)"
                >
                  @if (row.label && row.length > 40) {
                    <span
                      class="ui-atgc__step-label"
                      dir="auto"
                      aria-hidden="true"
                      [attr.data-dim]="row.labelDim ? '' : null"
                    >
                      {{ row.label }}
                    </span>
                  }
                </li>
              }
              @for (row of handRows(); track row.hand.id) {
                <li
                  #stop
                  class="ui-atgc__hand"
                  [attr.tabindex]="row.tab ? 0 : -1"
                  [attr.data-dim]="row.dim ? '' : null"
                  [attr.aria-label]="row.describe"
                  [attr.style]="row.style"
                  (mouseenter)="hovered.set(row.key)"
                  (mouseleave)="unhover(row.key)"
                  (focus)="focusItem(row.key, $event)"
                  (blur)="focused.set(null)"
                  (keydown)="onKey(row.item, $event)"
                >
                  <svg
                    class="ui-atgc__hand-svg"
                    [attr.width]="10"
                    [attr.height]="row.height"
                    aria-hidden="true"
                  >
                    <mask
                      [attr.id]="row.maskId"
                      maskUnits="userSpaceOnUse"
                      x="0"
                      y="0"
                      width="10"
                      [attr.height]="row.height"
                    >
                      <path
                        [attr.d]="row.wire"
                        [attr.pathLength]="1"
                        fill="none"
                        stroke="#fff"
                        [attr.stroke-width]="4"
                        [attr.style]="maskStyle(row.progress)"
                      />
                    </mask>
                    <path
                      class="ui-atgc__hand-wire"
                      [attr.d]="row.wire"
                      [attr.mask]="'url(#' + row.maskId + ')'"
                    />
                    @if (row.progress >= 1) {
                      <circle class="ui-atgc__hand-dot" cx="5" [attr.cy]="row.tail" r="2.5" />
                    }
                  </svg>
                </li>
              }
            </ul>
          }
          @if (nowValue() !== null && width() > 0) {
            <span
              class="ui-atgc__now"
              [attr.style]="leftStyle(x(nowValue()!))"
              aria-hidden="true"
            ></span>
          }
          @if (activeItem(); as item) {
            <div #tip class="ui-atgc__tip" role="tooltip" [attr.style]="tipStyle()">
              @if (item.kind === "seg") {
                <span class="ui-atgc__tip-head" [attr.style]="headStyle(item.seg.who)">
                  <span class="ui-atgc__mark" aria-hidden="true">
                    @for (on of tooltipBits(item.seg.who); track $index) {
                      <i [attr.data-on]="on ? '' : null" [attr.style]="delayStyle($index)"></i>
                    }
                  </span>
                  <bdi>{{ nameOf(item.seg.who) }}</bdi>
                  <span class="ui-atgc__tip-state" [attr.data-state]="item.seg.state">
                    {{ stateWord(item.seg.state) }}
                  </span>
                </span>
                @if (item.seg.label) {
                  <span class="ui-atgc__tip-label" dir="auto">{{ item.seg.label }}</span>
                }
                <span class="ui-atgc__tip-meta">
                  {{ clock(item.seg.start) }} –
                  {{
                    item.seg.end === null && nowValue() !== null ? "now" : clock(reach(item.seg))
                  }}
                  ·
                  {{
                    item.seg.end === null && nowValue() !== null
                      ? spell(reach(item.seg) - item.seg.start) + " so far"
                      : spell(reach(item.seg) - item.seg.start)
                  }}
                </span>
              } @else {
                <span class="ui-atgc__tip-head">
                  <bdi>{{ nameOf(item.hand.from) }}</bdi>
                  <span class="ui-atgc__tip-to" aria-hidden="true">→</span>
                  <bdi>{{ nameOf(item.hand.to) }}</bdi>
                </span>
                @if (item.hand.label) {
                  <span class="ui-atgc__tip-label" dir="auto">{{ item.hand.label }}</span>
                }
                <span class="ui-atgc__tip-meta"> Handed over at {{ clock(item.hand.at) }} </span>
              }
            </div>
          }
        </div>
        <div class="ui-atgc__gutter" aria-hidden="true"></div>
        <div class="ui-atgc__axis" aria-hidden="true">
          @if (width() > 0) {
            @for (second of ticks(); track second) {
              <span
                class="ui-atgc__tick"
                [attr.style]="leftStyle(x(second))"
                [attr.data-edge]="second === 0 ? 'start' : x(second) > width() - 24 ? 'end' : null"
                [attr.data-hide]="hideTick(second) ? '' : null"
              >
                {{ clock(second) }}
              </span>
            }
          }
          @if (nowValue() !== null && width() > 0) {
            <span class="ui-atgc__now-pill" [attr.style]="leftStyle(x(nowValue()!))">
              {{ clock(nowValue()!) }}
            </span>
          }
        </div>
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgentTiming {
  readonly participants = input<TimingParticipant[]>([]);
  readonly segments = input<TimingSegment[]>([]);
  readonly relays = input<TimingRelay[]>([]);
  readonly now = input<number>();
  readonly duration = input<number>();
  readonly title = input("Run");
  readonly className = input("");

  protected readonly ROW = ROW;
  protected readonly labelId = `dz-atgc-${nextId++}`;
  protected readonly mask = this.labelId.replace(/[^a-zA-Z0-9]/g, "");

  private readonly injector = inject(Injector);
  private readonly plot = viewChild<ElementRef<HTMLDivElement>>("plot");
  private readonly tip = viewChild<ElementRef<HTMLDivElement>>("tip");
  private readonly stops = viewChildren<ElementRef<HTMLElement>>("stop");

  protected readonly width = signal(0);
  protected readonly hovered = signal<string | null>(null);
  protected readonly focused = signal<string | null>(null);
  protected readonly roving = signal<string | null>(null);
  protected readonly tipStyle = signal<string | undefined>(undefined);

  protected readonly rootClass = computed(() => cn("ui-atgc", this.className()));
  protected readonly rootStyle = computed(() =>
    cssText({ "--ui-atgc-rows": this.people().length }),
  );

  protected readonly people = computed(() => {
    const all = this.participants();
    return (Array.isArray(all) ? all : []).filter(
      (participant, index, list) =>
        Boolean(participant) &&
        typeof participant.id === "string" &&
        Boolean(participant.id) &&
        list.findIndex((other) => other?.id === participant.id) === index,
    );
  });

  protected readonly rows = computed(
    () => new Map(this.people().map((participant, index) => [participant.id, index])),
  );

  protected readonly colors = computed(() => {
    const colors = new Map<string, string>();
    let agents = 0;
    for (const participant of this.people()) {
      if (participant.kind === "person") {
        colors.set(participant.id, "var(--ui-atgc-person)");
        continue;
      }
      if (participant.color != null) {
        colors.set(participant.id, participant.color);
        continue;
      }
      colors.set(
        participant.id,
        agents === 0 ? "var(--ui-atgc-blue)" : (PALETTE[agents - 1] ?? "var(--ui-atgc-blue)"),
      );
      agents += 1;
    }
    return colors;
  });

  protected readonly nowValue = computed(() => num(this.now()));

  protected readonly timeline = computed<Segment[]>(() => {
    const rows = this.rows();
    const nowValue = this.nowValue();
    const timeline: Segment[] = [];
    for (const raw of Array.isArray(this.segments()) ? this.segments() : []) {
      if (!raw || !rows.has(raw.who) || !(raw.state in LEVEL)) continue;
      const start = num(raw.start);
      if (start === null) continue;
      const end = num(raw.end);
      const stop = end === null ? null : Math.max(start, end);
      if (stop === null && nowValue !== null && start > nowValue) continue;
      timeline.push({
        id: typeof raw.id === "string" && raw.id ? raw.id : `${raw.who}@${start}`,
        who: raw.who,
        state: raw.state,
        start,
        end: stop,
        label: typeof raw.label === "string" ? raw.label.trim() : "",
      });
    }
    timeline.sort((a, b) => a.start - b.start);
    return timeline;
  });

  protected readonly links = computed<Relay[]>(() => {
    const rows = this.rows();
    const nowValue = this.nowValue();
    const links: Relay[] = [];
    for (const raw of Array.isArray(this.relays()) ? this.relays() : []) {
      const at = num(raw?.at);
      if (!raw || at === null || !rows.has(raw.from) || !rows.has(raw.to) || raw.from === raw.to)
        continue;
      if (nowValue !== null && at > nowValue) continue;
      links.push({
        id: typeof raw.id === "string" && raw.id ? raw.id : `${raw.from}>${raw.to}@${at}`,
        from: raw.from,
        to: raw.to,
        at,
        label: typeof raw.label === "string" ? raw.label.trim() : "",
      });
    }
    links.sort((a, b) => a.at - b.at);
    return links;
  });

  protected readonly far = computed(() => {
    const nowValue = this.nowValue();
    return Math.max(
      nowValue ?? 0,
      ...this.timeline().map((segment) => segment.end ?? nowValue ?? segment.start),
      ...this.links().map((link) => link.at),
      1,
    );
  });

  protected readonly span = computed(() => {
    const asked = num(this.duration());
    return Math.max(asked ?? 0, this.far() * (asked ? 1 : 1.08), 1);
  });

  protected readonly step = computed(() => tickStep(this.span(), this.width() || 400));

  protected readonly ticks = computed(() => {
    const span = this.span();
    const step = this.step();
    const ticks: number[] = [];
    for (let second = 0; second <= span + 1e-6 && ticks.length < 200; second += step) {
      ticks.push(second);
    }
    return ticks;
  });

  protected readonly geometry = computed(() => {
    const geometry = new Map<string, Geometry>();
    const span = this.span();
    const width = this.width();
    const nowValue = this.nowValue();
    const people = this.people();
    const rows = this.rows();
    const timeline = this.timeline();
    const x = (seconds: number) => (Math.min(span, Math.max(0, seconds)) / span) * width;
    const reach = (segment: Segment) => Math.min(span, segment.end ?? nowValue ?? segment.start);

    const epsilon = span * 0.002;
    for (const participant of people) {
      const row = rows.get(participant.id) ?? 0;
      const base = row * ROW + BASE;
      const own = timeline.filter((segment) => segment.who === participant.id);
      const shaped = own.map((segment, index) => {
        const next = own[index + 1];
        const x0 = x(segment.start);
        return {
          x0,
          x1: Math.max(x0 + 1, x(next ? Math.min(reach(segment), next.start) : reach(segment))),
          y: row * ROW + LEVEL[segment.state],
          open: segment.end === null && nowValue !== null && !next,
        };
      });
      shaped.forEach((item, index) => {
        if (nowValue === null) return;
        const segment = own[index];
        const prior = index > 0 ? own[index - 1] : undefined;
        const priorShape = index > 0 ? shaped[index - 1] : undefined;
        if (!segment) return;
        const previous =
          prior && priorShape && reach(prior) >= segment.start - epsilon ? priorShape.y : base;
        item.y = previous + (item.y - previous) * ease((nowValue - segment.start) / GLIDE);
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
        geometry.set(segment.id, {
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
            nowValue === null || segment.end === null ? 1 : ease((nowValue - segment.end) / GLIDE),
        });
      });
    }
    return geometry;
  });

  protected readonly running = computed(() => {
    const nowValue = this.nowValue();
    return new Map(
      this.timeline()
        .filter((segment) => segment.end === null && nowValue !== null)
        .map((segment) => [segment.who, segment] as const),
    );
  });

  protected readonly waitingCount = computed(
    () => [...this.running().values()].filter((segment) => segment.state === "waiting").length,
  );

  protected readonly toolCount = computed(
    () => [...this.running().values()].filter((segment) => segment.state === "tool").length,
  );

  protected readonly items = computed<Item[]>(() => [
    ...this.timeline().map((seg) => ({ kind: "seg" as const, seg })),
    ...this.links().map((hand) => ({ kind: "hand" as const, hand })),
  ]);

  protected readonly active = computed(() => this.hovered() ?? this.focused());

  protected readonly activeItem = computed(() => {
    const active = this.active();
    return active ? this.items().find((item) => this.keyOf(item) === active) : undefined;
  });

  protected readonly firstItem = computed(
    () => [...this.items()].toSorted((a, b) => this.timeOf(a) - this.timeOf(b))[0],
  );

  protected readonly tabStop = computed(() => {
    const roving = this.roving();
    if (roving && this.items().some((item) => this.keyOf(item) === roving)) return roving;
    const first = this.firstItem();
    return first ? this.keyOf(first) : null;
  });

  protected readonly stepRows = computed<StepRow[]>(() => {
    const geometry = this.geometry();
    const width = this.width();
    const active = this.active();
    const nowValue = this.nowValue();
    const tabStop = this.tabStop();
    return this.timeline().flatMap((seg) => {
      const shape = geometry.get(seg.id);
      if (!shape) return [];
      const item: Item = { kind: "seg", seg };
      const key = this.keyOf(item);
      const label = seg.label || (seg.state === "waiting" ? "Waiting on you" : "");
      const length = shape.x1 - shape.x0;
      return [
        {
          item,
          seg,
          key,
          shape,
          d: linePath(shape),
          area: areaPath(shape),
          style: cssText({
            "--ui-atgc-c": this.tintOf(seg),
            left: shape.x0,
            width: Math.max(4, length),
            top: shape.y - 3,
            height: shape.base - shape.y + 3,
          }),
          label,
          describe: this.describe(item),
          tab: key === tabStop,
          dim: Boolean(active && active !== key),
          labelDim: Boolean(active && active !== key),
          tint: this.tintOf(seg),
          length,
        },
      ];
    });
  });

  protected readonly handRows = computed<HandRow[]>(() => {
    const rows = this.rows();
    const colors = this.colors();
    const nowValue = this.nowValue();
    const active = this.active();
    const tabStop = this.tabStop();
    return this.links().map((hand, index) => {
      const item: Item = { kind: "hand", hand };
      const key = this.keyOf(item);
      const from = rows.get(hand.from) ?? 0;
      const to = rows.get(hand.to) ?? 0;
      const down = to > from;
      const top = from * ROW + BASE;
      const bottom = to * ROW + BASE;
      const gap = Math.abs(bottom - top);
      const progress =
        nowValue === null ? 1 : Math.min(1, Math.max(0, (nowValue - hand.at) / DRAW));
      const maskId = `${this.mask}h${index}`;
      const head = down ? 4 : 4 + gap;
      const tail = down ? 4 + gap : 4;
      const wire = `M 5 ${head} L 5 ${tail}`;
      return {
        item,
        hand,
        key,
        wire,
        maskId,
        progress,
        top: Math.min(top, bottom) - 4,
        left: this.x(hand.at) - 5,
        width: 10,
        height: gap + 8,
        tail,
        style: cssText({
          "--ui-atgc-c": colors.get(hand.from),
          left: this.x(hand.at) - 5,
          top: Math.min(top, bottom) - 4,
          width: 10,
          height: gap + 8,
        }),
        describe: this.describe(item),
        tab: key === tabStop,
        dim: Boolean(active && active !== key),
      };
    });
  });

  protected readonly tints = computed(() => [
    ...new Set([...this.colors().values(), "var(--ui-atgc-amber)"]),
  ]);

  constructor() {
    afterNextRender(
      () => {
        const element = this.plot()?.nativeElement;
        if (!element) return;
        this.width.set(element.clientWidth);
        if (typeof ResizeObserver !== "undefined") {
          this.observer = new ResizeObserver(() => this.width.set(element.clientWidth));
          this.observer.observe(element);
        }
      },
      { injector: this.injector },
    );
    inject(DestroyRef).onDestroy(() => this.observer?.disconnect());

    afterRenderEffect(() => {
      const tip = this.tip()?.nativeElement;
      const plot = this.plot()?.nativeElement;
      const activeItem = this.activeItem();
      const width = this.width();
      const nowValue = this.nowValue();
      const geometry = this.geometry();
      const rows = this.rows();
      const people = this.people();
      if (!tip || !plot || !activeItem) return;
      const tipWidth = tip.offsetWidth;
      const tipHeight = tip.offsetHeight;
      let center: number;
      let above: number;
      let baseline: number;
      if (activeItem.kind === "seg") {
        const shape = geometry.get(activeItem.seg.id);
        center = shape ? (shape.x0 + shape.x1) / 2 : 0;
        above = (shape?.y ?? 0) - 4;
        baseline = shape?.base ?? 0;
      } else {
        center = this.x(activeItem.hand.at);
        above =
          Math.min(rows.get(activeItem.hand.from) ?? 0, rows.get(activeItem.hand.to) ?? 0) * ROW +
          20;
        baseline =
          Math.max(rows.get(activeItem.hand.from) ?? 0, rows.get(activeItem.hand.to) ?? 0) * ROW +
          BASE;
      }
      const plotHeight = people.length * ROW;
      const top =
        baseline + 8 + tipHeight <= plotHeight + 30 ? baseline + 8 : above - tipHeight - 8;
      const left = Math.max(
        -plot.offsetLeft + 4,
        Math.min(center - tipWidth / 2, width - tipWidth),
      );
      this.tipStyle.set(
        cssText({
          "--ui-atgc-c":
            activeItem.kind === "seg"
              ? this.tintOf(activeItem.seg)
              : (this.colors().get(activeItem.hand.from) ?? "var(--ui-atgc-blue)"),
          left,
          top,
        }),
      );
      void nowValue;
    });
  }

  private observer?: ResizeObserver;

  protected nameOf(id: string): string {
    return (
      (this.people().find((participant) => participant.id === id)?.name ?? "").trim() || "Agent"
    );
  }

  protected bits(participant: TimingParticipant): number[] {
    return participant.kind === "person" ? [1, 1, 1, 1, 1, 1, 1, 1, 1] : pixels(participant.id);
  }

  protected tooltipBits(id: string): number[] {
    return this.isPerson(id) ? [1, 1, 1, 1, 1, 1, 1, 1, 1] : pixels(id);
  }

  protected isPerson(id: string): boolean {
    return this.people()[this.rows().get(id) ?? 0]?.kind === "person";
  }

  protected delayStyle(index: number): string {
    return cssText({ animationDelay: `${DELAYS[index] ?? 0}ms` });
  }

  protected whoStyle(participant: TimingParticipant): string {
    return cssText({ "--ui-atgc-c": this.colors().get(participant.id) });
  }

  protected baseStyle(participant: TimingParticipant): string {
    return cssText({
      top: (this.rows().get(participant.id) ?? 0) * ROW + BASE,
      width: this.width(),
    });
  }

  protected leftStyle(value: number): string {
    return cssText({ left: value });
  }

  protected stopStyle(tint: string, opacity: number): string {
    return cssText({ stopColor: tint, stopOpacity: opacity });
  }

  protected maskStyle(progress: number): string {
    return cssText({ strokeDasharray: `${progress} 1` });
  }

  protected gradientId(tint: string): string {
    return `${this.mask}f${this.tints().indexOf(tint)}`;
  }

  protected busy(participant: TimingParticipant): boolean {
    return this.running().has(participant.id) && participant.kind !== "person";
  }

  protected statusOf(participant: TimingParticipant): { text: string; tone?: string } {
    if (participant.kind === "person") {
      return this.waitingCount() > 0 ? { text: "Your turn", tone: "wait" } : { text: "" };
    }
    const live = this.running().get(participant.id);
    if (live) {
      if (live.state === "waiting") return { text: "Waiting", tone: "wait" };
      if (live.state === "tool") return { text: live.label || "Tool call", tone: "tool" };
      return { text: live.label || "Thinking" };
    }
    if (this.nowValue() !== null) return { text: "Idle", tone: "idle" };
    const busy = this.busyTime(participant.id);
    return busy > 0 ? { text: `${formatSpell(busy)} busy`, tone: "idle" } : { text: "" };
  }

  protected busyTime(who: string): number {
    return this.timeline()
      .filter((segment) => segment.who === who && segment.state !== "waiting")
      .reduce((total, segment) => total + (this.reach(segment) - segment.start), 0);
  }

  protected reach(segment: Segment): number {
    return Math.min(this.span(), segment.end ?? this.nowValue() ?? segment.start);
  }

  protected x(seconds: number): number {
    return (Math.min(this.span(), Math.max(0, seconds)) / this.span()) * this.width();
  }

  protected hideTick(second: number): boolean {
    const nowValue = this.nowValue();
    return nowValue !== null && Math.abs(this.x(second) - this.x(nowValue)) < 34;
  }

  protected stateWord(state: TimingSegment["state"]): string {
    return STATE_WORD[state];
  }

  protected clock(seconds: number): string {
    return formatClock(seconds);
  }

  protected spell(seconds: number): string {
    return formatSpell(seconds);
  }

  protected keyOf(item: Item): string {
    return item.kind === "seg" ? `s:${item.seg.id}` : `h:${item.hand.id}`;
  }

  protected timeOf(item: Item): number {
    return item.kind === "seg" ? item.seg.start : item.hand.at;
  }

  protected rowOf(item: Item): number {
    return item.kind === "seg"
      ? (this.rows().get(item.seg.who) ?? 0)
      : Math.min(this.rows().get(item.hand.from) ?? 0, this.rows().get(item.hand.to) ?? 0);
  }

  protected describe(item: Item): string {
    if (item.kind === "hand") {
      const label = item.hand.label ? `“${item.hand.label}” ` : "work ";
      return `${this.nameOf(item.hand.from)} handed ${label}to ${this.nameOf(item.hand.to)} at ${formatClock(item.hand.at)}`;
    }
    const segment = item.seg;
    const live = segment.end === null;
    return `${this.nameOf(segment.who)}, ${STATE_WORD[segment.state].toLowerCase()}${segment.label ? `, ${segment.label}` : ""}, from ${formatClock(segment.start)}${live ? ", still running" : ` for ${formatSpell(this.reach(segment) - segment.start)}`}`;
  }

  protected tintOf(segment: Segment): string {
    return segment.state === "waiting"
      ? "var(--ui-atgc-amber)"
      : (this.colors().get(segment.who) ?? "var(--ui-atgc-blue)");
  }

  protected headStyle(who: string): string {
    return cssText({ "--ui-atgc-c": this.colors().get(who) });
  }

  protected unhover(key: string): void {
    this.hovered.update((current) => (current === key ? null : current));
  }

  protected focusItem(key: string, event: Event): void {
    this.roving.set(key);
    if ((event.currentTarget as Element | null)?.matches(":focus-visible")) {
      this.focused.set(key);
    }
  }

  protected moveTo(item: Item | undefined): void {
    if (!item) return;
    const key = this.keyOf(item);
    this.roving.set(key);
    const index = this.items().findIndex((other) => this.keyOf(other) === key);
    this.stops()[index]?.nativeElement.focus();
  }

  protected onKey(item: Item, event: KeyboardEvent): void {
    const row = this.rowOf(item);
    const inRow = (index: number) =>
      this.items()
        .filter((other) => this.rowOf(other) === index)
        .toSorted((a, b) => this.timeOf(a) - this.timeOf(b));
    const line = inRow(row);
    const at = line.findIndex((other) => this.keyOf(other) === this.keyOf(item));
    const nearest = (index: number) =>
      inRow(index).toSorted(
        (a, b) =>
          Math.abs(this.timeOf(a) - this.timeOf(item)) -
          Math.abs(this.timeOf(b) - this.timeOf(item)),
      )[0];
    const rowsUsed = [...new Set(this.items().map((other) => this.rowOf(other)))].toSorted(
      (a, b) => a - b,
    );
    const position = rowsUsed.indexOf(row);

    if (event.key === "ArrowRight") this.moveTo(line[at + 1]);
    else if (event.key === "ArrowLeft") this.moveTo(line[at - 1]);
    else if (event.key === "ArrowDown") {
      const below = rowsUsed[position + 1];
      this.moveTo(below === undefined ? undefined : nearest(below));
    } else if (event.key === "ArrowUp") {
      const above = rowsUsed[position - 1];
      this.moveTo(above === undefined ? undefined : nearest(above));
    } else if (event.key === "Home") this.moveTo(line[0]);
    else if (event.key === "End") this.moveTo(line[line.length - 1]);
    else if (event.key === "Escape" && this.focused()) this.focused.set(null);
    else return;
    event.preventDefault();
  }
}
