import {
  computed,
  defineComponent,
  h,
  onMounted,
  onScopeDispose,
  ref,
  shallowRef,
  useId,
  watch,
  type PropType,
  type VNode,
  type VNodeChild,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/voice-session/voice-session.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type VoiceStatus = "connecting" | "listening" | "thinking" | "speaking" | "ended";
export type VoiceSpeaker = "person" | "agent";
export type VoiceTone = "blue" | "green" | "red";

export interface VoiceTurn {
  id: string;
  speaker: VoiceSpeaker;
  text: string;
  spoken?: number;
  interrupted?: boolean;
  responseMs?: number;
  latency?: VoiceLatencyPart[];
}

export interface VoiceSettingsItem {
  id: string;
  label: string;
  icon?: VNodeChild;
  checked?: boolean;
  onSelect?: () => void;
}

export interface VoiceSettingsSection {
  title?: string;
  items: VoiceSettingsItem[];
}

export interface VoiceLatencyPart {
  id: string;
  label: string;
  ms: number;
  icon?: VNodeChild;
}

export interface VoiceSessionProps {
  agent: { id: string; name: string; color?: string };
  title?: string;
  subtitle?: string;
  personName?: string;
  personAvatar?: string;
  status: VoiceStatus;
  turns: VoiceTurn[];
  levels?: { person?: number; agent?: number };
  initialLevels?: { person?: number; agent?: number }[];
  startedAt?: number;
  budgetMs?: number;
  paused?: boolean;
  onPauseChange?: (paused: boolean) => void;
  onBargeIn?: () => void;
  settings?: VoiceSettingsSection[];
  showTranscript?: boolean;
  className?: string;
}

const STATUS_WORD: Record<VoiceStatus, string> = {
  connecting: "Connecting",
  listening: "Listening",
  thinking: "Thinking",
  speaking: "Speaking",
  ended: "Ended",
};

const STATUS_TONE: Record<VoiceStatus, VoiceTone | undefined> = {
  connecting: undefined,
  listening: "green",
  thinking: "blue",
  speaking: "blue",
  ended: "red",
};

/* The lanes: one band per voice, a gap between them that carries the measured pause. */
const LANES = 2;
const LANE_BAND = 30;
const LANE_GAP = 24;
const LANE_NAME_H = 16;
const TRACK_H = LANES * LANE_BAND + (LANES - 1) * LANE_GAP;
const BARS = 24;
const SAMPLE_MS = 90;
const BAR_W = 3;
const BAR_GAP = 2;
const COLORS = 5;

const laneTop = (index: number): number =>
  index * (LANE_BAND + LANE_GAP) + (LANE_BAND - LANE_NAME_H) / 2;
const laneCenter = (index: number): number => index * (LANE_BAND + LANE_GAP) + LANE_BAND / 2;

const pad2 = (value: number): string => String(value).padStart(2, "0");

const round4 = (value: number): number => Math.round(value * 10_000) / 10_000;

function median(values: number[]): number | undefined {
  if (values.length === 0) return undefined;
  const sorted = [...values].toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round(((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2)
    : (sorted[middle] ?? 0);
}

/** Nine pixels lit from the agent id: a stable mark per agent. */
function pixelBits(id: string): boolean[] {
  let hash = 2_166_136_261;
  for (const char of id) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16_777_619);
  }
  return Array.from({ length: 9 }, (_, index) => ((hash >>> index) & 1) === 1 || index === 4);
}

function iconSvg(paths: VNodeChild): VNode {
  return h(
    "svg",
    {
      width: "16",
      height: "16",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.6",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    Array.isArray(paths) ? paths : [paths],
  );
}

function GearGlyph(): VNode {
  return iconSvg([
    h("path", { d: "M3 7h3m0 0a2 2 0 1 0 4 0 2 2 0 0 0-4 0m4 0h11" }),
    h("path", { d: "M3 17h11m0 0a2 2 0 1 0 4 0 2 2 0 0 0-4 0m4 0h3" }),
  ]);
}

function CheckGlyph(): VNode {
  return iconSvg(h("path", { d: "M5 12.5l4.5 4.5L19 7.5" }));
}

function ClockGlyph(): VNode {
  return iconSvg([
    h("path", { d: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z" }),
    h("path", { d: "M12 7.5V12l3 2" }),
  ]);
}

function TurnsGlyph(): VNode {
  return iconSvg([
    h("path", { d: "M8 9h8M8 13h5" }),
    h("path", {
      d: "M12 20.5c4.7 0 8.5-3.6 8.5-8s-3.8-8-8.5-8-8.5 3.6-8.5 8c0 1.6.5 3.1 1.3 4.3L4 20l3.9-.9a8.9 8.9 0 0 0 4.1 1.4z",
    }),
  ]);
}

function GaugeGlyph(): VNode {
  return iconSvg([
    h("path", { d: "M3.5 15a8.5 8.5 0 1 1 17 0" }),
    h("path", { d: "M12 15l3.5-4.5" }),
    h("path", { d: "M12 16a1 1 0 1 0 0-2 1 1 0 0 0 0 2z" }),
  ]);
}

function PauseGlyph(): VNode {
  return iconSvg([
    h("path", {
      d: "M6 5.5A1.5 1.5 0 0 1 7.5 4h1A1.5 1.5 0 0 1 10 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-1A1.5 1.5 0 0 1 6 18.5z",
    }),
    h("path", {
      d: "M14 5.5A1.5 1.5 0 0 1 15.5 4h1A1.5 1.5 0 0 1 18 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-1a1.5 1.5 0 0 1-1.5-1.5z",
    }),
  ]);
}

function MicGlyph(): VNode {
  return iconSvg([
    h("path", { d: "M7 6.5a4.5 4.5 0 0 1 9 0v5a4.5 4.5 0 0 1-9 0z" }),
    h("path", {
      d: "M11.5 19h-.42C7.57 19 4.58 16.46 4 13m7.5 6h.42c3.51 0 6.5-2.54 7.08-6m-7.5 6v3",
    }),
  ]);
}

const VoiceMark = defineComponent({
  name: "VoiceMark",
  props: {
    id: { type: String, required: true },
    busy: { type: Boolean, default: false },
  },
  setup(props) {
    const bits = computed(() => pixelBits(props.id));
    return () =>
      h(
        "span",
        {
          class: "ui-vsnc__mark",
          "aria-hidden": "true",
          "data-busy": props.busy ? "" : undefined,
        },
        bits.value.map((on, index) =>
          h("i", {
            key: `${String(index % 3)}:${String(Math.floor(index / 3))}`,
            "data-on": on ? "" : undefined,
            style: { animationDelay: `${(Math.floor(index / 3) + (index % 3)) * 120}ms` },
          }),
        ),
      );
  },
});

const VoiceAvatar = defineComponent({
  name: "VoiceAvatar",
  props: {
    src: { type: String, default: undefined },
    name: { type: String, required: true },
  },
  setup(props) {
    return () =>
      props.src
        ? h("img", { class: "ui-vsnc__avatar", alt: "", src: props.src })
        : h("span", { class: "ui-vsnc__avatar", "aria-hidden": "true" }, [
            props.name.slice(0, 1).toUpperCase(),
          ]);
  },
});

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.arcTo(x + width, y, x + width, y + r, r);
  ctx.lineTo(x + width, y + height - r);
  ctx.arcTo(x + width, y + height, x + width - r, y + height, r);
  ctx.lineTo(x + r, y + height);
  ctx.arcTo(x, y + height, x, y + height - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
  ctx.fill();
}

/** A turn's voice-to-voice time: the number if given, else its latency breakdown. */
function measuredOf(turn: VoiceTurn | undefined): number | undefined {
  if (!turn) return undefined;
  if (
    typeof turn.responseMs === "number" &&
    Number.isFinite(turn.responseMs) &&
    turn.responseMs >= 0
  ) {
    return turn.responseMs;
  }
  return turn.latency && turn.latency.length > 0
    ? turn.latency.reduce((sum, part) => sum + part.ms, 0)
    : undefined;
}

function instanceElement(node: unknown): HTMLElement | null {
  if (!node) return null;
  if (node instanceof Element) return node as HTMLElement;
  if (typeof node !== "object") return null;
  const el = Reflect.get(node, "$el");
  return el instanceof HTMLElement ? el : null;
}

export const VoiceSession = defineComponent({
  name: "VoiceSession",
  inheritAttrs: false,
  props: {
    agent: {
      type: Object as PropType<{ id: string; name: string; color?: string }>,
      required: true,
    },
    title: { type: String, default: undefined },
    subtitle: { type: String, default: undefined },
    personName: { type: String, default: "You" },
    personAvatar: { type: String, default: undefined },
    status: { type: String as PropType<VoiceStatus>, required: true },
    turns: { type: Array as PropType<VoiceTurn[]>, required: true },
    levels: {
      type: Object as PropType<{ person?: number; agent?: number }>,
      default: undefined,
    },
    initialLevels: {
      type: Array as PropType<{ person?: number; agent?: number }[]>,
      default: undefined,
    },
    startedAt: { type: Number, default: undefined },
    budgetMs: { type: Number, default: 800 },
    paused: { type: Boolean, default: undefined },
    onPauseChange: { type: Function as PropType<(paused: boolean) => void>, default: undefined },
    onBargeIn: { type: Function as PropType<() => void>, default: undefined },
    settings: { type: Array as PropType<VoiceSettingsSection[]>, default: undefined },
    showTranscript: { type: Boolean, default: true },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const face = computed(() => props.title ?? props.agent.name);
    const sections = computed(() => props.settings ?? []);
    const items = computed(() => sections.value.flatMap((section) => section.items));
    const sectionStarts = computed(() => {
      const starts: number[] = [];
      let total = 0;
      for (const section of sections.value) {
        starts.push(total);
        total += section.items.length;
      }
      return starts;
    });
    const menuId = useId();

    const ownPaused = ref(false);
    const still = computed(() => props.paused ?? ownPaused.value);
    const open = ref(false);
    const picked = shallowRef<Record<string, boolean>>({});
    const hot = shallowRef<string | null>(null);
    const height = ref<number | undefined>(undefined);
    const resizing = ref(false);

    const bodyRef = shallowRef<HTMLDivElement | null>(null);
    const canvasRef = shallowRef<HTMLCanvasElement | null>(null);
    const iconRef = shallowRef<HTMLElement | null>(null);
    const itemRefs: Array<HTMLElement | null> = [];
    let lastHeight: number | undefined;
    let resizeTimer: number | undefined;

    type LevelSample = { person?: number; agent?: number };
    const samples = shallowRef<LevelSample[]>((props.initialLevels ?? []).slice(-BARS));
    const pauseTotal = ref(0);
    const pauseSince = ref<number | undefined>(undefined);

    const clock = useNow(
      () => !still.value && props.status !== "ended",
      () => undefined,
    );

    onMounted(() => {
      const node = bodyRef.value;
      if (!node) return;
      const timers: number[] = [];
      const measure = () => {
        const next = Math.ceil(node.getBoundingClientRect().height);
        if (next <= 0) return;
        if (lastHeight !== undefined && Math.abs(lastHeight - next) > 0.5) {
          resizing.value = true;
          window.clearTimeout(resizeTimer);
          resizeTimer = window.setTimeout(() => {
            resizing.value = false;
          }, 360);
          timers.push(resizeTimer);
        }
        lastHeight = next;
        height.value = next;
      };
      measure();
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(measure);
      observer.observe(node);
      const cleanup = () => {
        observer.disconnect();
        clearTimeout(resizeTimer);
        for (const id of timers) window.clearTimeout(id);
      };
      onScopeDispose(cleanup);
    });

    watch(
      still,
      (value) => {
        if (value) {
          if (pauseSince.value === undefined) pauseSince.value = clock();
        } else if (pauseSince.value !== undefined) {
          pauseTotal.value += Math.max(0, clock() - pauseSince.value);
          pauseSince.value = undefined;
        }
      },
      { immediate: true },
    );

    // Every 90ms the current levels become one more bar and the lanes glide on.
    watch(
      [still, () => props.status],
      (_values, _previous, onCleanup) => {
        if (still.value || props.status === "ended") return;
        const id = setInterval(() => {
          const current = props.levels;
          samples.value = [
            ...samples.value,
            { person: current?.person ?? 0, agent: current?.agent ?? 0 },
          ].slice(-BARS);
        }, SAMPLE_MS);
        onCleanup(() => clearInterval(id));
      },
      { immediate: true, flush: "post" },
    );

    watch(
      open,
      (value) => {
        if (value) itemRefs[0]?.focus();
      },
      { flush: "post" },
    );

    const draw = () => {
      const canvas = canvasRef.value;
      if (!canvas) return;
      let ctx: CanvasRenderingContext2D | null = null;
      try {
        ctx = canvas.getContext("2d");
      } catch {
        ctx = null;
      }
      if (!ctx) return;
      const width = canvas.clientWidth;
      const heightPx = canvas.clientHeight;
      if (!width || !heightPx) return;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(heightPx * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, heightPx);
      const style = getComputedStyle(canvas);
      const ink = [
        style.getPropertyValue("--ui-vsnc-person").trim() || "#000",
        style.getPropertyValue("--ui-vsnc-agent").trim() || "#0060e2",
      ];
      const count = Math.max(1, Math.floor((width + BAR_GAP) / (BAR_W + BAR_GAP)));
      const visible = samples.value.slice(-count);
      for (let lane = 0; lane < LANES; lane += 1) {
        const center = laneCenter(lane);
        ctx.fillStyle = ink[lane] ?? "#000";
        for (let index = 0; index < count; index += 1) {
          const sample = visible[visible.length - count + index];
          const level = sample ? ((lane === 0 ? sample.person : sample.agent) ?? 0) : 0;
          const half = Math.max(1.5, Math.min(LANE_BAND / 2, level * (LANE_BAND / 2)));
          const x = width - (count - index) * (BAR_W + BAR_GAP) + BAR_GAP;
          roundRect(ctx, x, center - half, BAR_W, half * 2, 1.5);
        }
      }
    };
    onMounted(draw);
    watch(samples, draw, { flush: "post" });

    const elapsed = computed(() => {
      if (props.startedAt === undefined) return 0;
      const current = clock();
      const openPause =
        pauseSince.value === undefined ? 0 : Math.max(0, current - pauseSince.value);
      return Math.max(0, current - props.startedAt - pauseTotal.value - openPause);
    });
    const callClock = computed(
      () =>
        `${pad2(Math.floor(elapsed.value / 60_000))}:${pad2(Math.floor(elapsed.value / 1000) % 60)}`,
    );

    const agentTurns = computed(() => props.turns.filter((turn) => turn.speaker === "agent"));
    const lastAgent = computed(() => agentTurns.value.at(-1));
    const turnCount = computed(
      () => props.turns.filter((turn) => turn.speaker === "person").length,
    );
    const p50 = computed(() =>
      median(
        agentTurns.value
          .map((turn) => measuredOf(turn))
          .filter((value): value is number => value !== undefined),
      ),
    );

    const partsList = computed(() => lastAgent.value?.latency ?? []);
    const partsTotal = computed(() => partsList.value.reduce((sum, part) => sum + part.ms, 0));
    const measured = computed(() => measuredOf(lastAgent.value) ?? (partsTotal.value || undefined));
    const totalForPct = computed(() => measured.value ?? (partsTotal.value || 1));
    const scale = computed(() => Math.max(props.budgetMs * 1.25, measured.value ?? 0, 1));
    const budgetLeft = computed(() => round4(Math.min(100, (props.budgetMs / scale.value) * 100)));
    const gapShare = computed(() =>
      round4(
        partsList.value.length > 1
          ? (BAR_GAP * (partsList.value.length - 1)) / partsList.value.length
          : 0,
      ),
    );
    const delta = computed(() =>
      measured.value === undefined ? undefined : Math.round(props.budgetMs - measured.value),
    );
    const barLabel = computed(() =>
      measured.value === undefined || partsList.value.length === 0
        ? "Voice to voice latency not measured yet"
        : `${Math.round(measured.value)} ms of a ${Math.round(props.budgetMs)} ms budget: ${partsList.value
            .map((part) => `${part.label} ${Math.round(part.ms)} ms`)
            .join(", ")}`,
    );

    const lastPersonIndex = computed(() =>
      props.turns.map((turn) => turn.speaker).lastIndexOf("person"),
    );
    const shown = computed(() => {
      if (!props.showTranscript) return [];
      return lastPersonIndex.value === -1
        ? props.turns.slice(-1)
        : props.turns.slice(lastPersonIndex.value, lastPersonIndex.value + 2);
    });

    const pauseMs = computed(() => measured.value);
    const pauseLive = computed(() => pauseMs.value === undefined && props.status === "thinking");
    const liveMs = computed(() =>
      Math.min(props.budgetMs * 1.25, Math.max(0, elapsed.value - (lastAgent.value ? 0 : 0)) || 0),
    );
    const pauseWidth = computed(() =>
      pauseMs.value !== undefined ? round4((pauseMs.value / scale.value) * 100) : 0,
    );
    const pauseSlow = computed(() => pauseMs.value !== undefined && pauseMs.value > props.budgetMs);
    const liveSpeaking = computed(() => props.status === "speaking" || props.status === "thinking");
    const tone = computed(() => STATUS_TONE[props.status]);

    const togglePause = () => {
      const next = !still.value;
      if (props.paused === undefined) ownPaused.value = next;
      props.onPauseChange?.(next);
    };

    const closeMenu = () => {
      open.value = false;
      iconRef.value?.focus();
    };

    const choose = (item: VoiceSettingsItem, checked: boolean | undefined) => {
      if (checked !== undefined) {
        const base = item.id in picked.value ? picked.value[item.id] : checked;
        picked.value = { ...picked.value, [item.id]: !(base ?? false) };
      }
      item.onSelect?.();
      if (checked === undefined) open.value = false;
    };

    const onMenuKey = (event: KeyboardEvent) => {
      if (items.value.length === 0) return;
      const buttons = itemRefs.filter((node): node is HTMLElement => node !== null);
      if (buttons.length === 0) return;
      const active = buttons.findIndex((node) => node === document.activeElement);
      const focusAt = (index: number) => {
        buttons[(index + buttons.length) % buttons.length]?.focus();
      };
      if (event.key === "ArrowDown") {
        event.preventDefault();
        focusAt(active < 0 ? 0 : active + 1);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        focusAt(active <= 0 ? buttons.length - 1 : active - 1);
      } else if (event.key === "Home") {
        event.preventDefault();
        focusAt(0);
      } else if (event.key === "End") {
        event.preventDefault();
        focusAt(buttons.length - 1);
      } else if (event.key === "Escape") {
        event.preventDefault();
        closeMenu();
      }
    };

    const latest = computed(() => props.turns.at(-1));

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const faceValue = face.value;
      const stillValue = still.value;
      const measuredValue = measured.value;
      const deltaValue = delta.value;

      return h(
        "section",
        {
          ...rest,
          class: cn("ui-vsnc", props.className, attrClass as string | undefined),
          "data-status": props.status,
          "data-resizing": resizing.value ? "" : undefined,
          "aria-label": `Voice call with ${faceValue}`,
          style: height.value === undefined ? undefined : { height: `${height.value}px` },
        },
        [
          h("div", { class: "ui-vsnc__body", ref: bodyRef }, [
            h("header", { class: "ui-vsnc__head" }, [
              h(VoiceMark, { id: props.agent.id, busy: liveSpeaking.value }),
              h("h3", { class: "ui-vsnc__title", dir: "auto" }, [faceValue]),
              props.subtitle
                ? h("span", { class: "ui-vsnc__sub", dir: "auto" }, [props.subtitle])
                : null,
              h("span", { class: "ui-vsnc__settings", onKeydown: onMenuKey }, [
                h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-vsnc__icon",
                    "aria-label": "Call settings",
                    "aria-haspopup": "menu",
                    "aria-expanded": open.value,
                    "aria-controls": menuId,
                    "data-on": open.value ? "" : undefined,
                    ref: (instance: unknown) => {
                      iconRef.value = instanceElement(instance);
                    },
                    onClick: () => {
                      open.value = !open.value;
                    },
                  },
                  { default: () => [GearGlyph()] },
                ),
                h(
                  "div",
                  {
                    class: "ui-vsnc__menu",
                    id: menuId,
                    role: "menu",
                    "aria-label": "Call settings",
                    hidden: !open.value,
                  },
                  [
                    sections.value.map((section, sectionIndex) =>
                      h(
                        "div",
                        {
                          class: "ui-vsnc__menu-section",
                          role: "group",
                          "aria-label": section.title,
                          key: section.title ?? `section-${String(sectionIndex)}`,
                        },
                        [
                          section.title
                            ? h("div", { class: "ui-vsnc__menu-title", "aria-hidden": "true" }, [
                                section.title,
                              ])
                            : null,
                          section.items.map((item, position) => {
                            const index = (sectionStarts.value[sectionIndex] ?? 0) + position;
                            const checked =
                              item.checked === undefined
                                ? undefined
                                : (picked.value[item.id] ?? item.checked);
                            return h(
                              Button,
                              {
                                unstyled: true,
                                type: "button",
                                "data-item": "",
                                className: "ui-vsnc__menu-item",
                                role: checked === undefined ? "menuitem" : "menuitemcheckbox",
                                "aria-checked": checked === undefined ? undefined : checked,
                                tabindex: -1,
                                key: item.id,
                                ref: (instance: unknown) => {
                                  itemRefs[index] = instanceElement(instance);
                                },
                                onClick: () => choose(item, checked),
                              },
                              {
                                default: () => [
                                  h(
                                    "span",
                                    { class: "ui-vsnc__menu-icon", "aria-hidden": "true" },
                                    [item.icon],
                                  ),
                                  h("span", { class: "ui-vsnc__menu-label", dir: "auto" }, [
                                    item.label,
                                  ]),
                                  checked === undefined
                                    ? null
                                    : h(
                                        "span",
                                        {
                                          class: "ui-vsnc__menu-check",
                                          "data-on": checked ? "true" : undefined,
                                          "aria-hidden": "true",
                                        },
                                        [CheckGlyph()],
                                      ),
                                ],
                              },
                            );
                          }),
                        ],
                      ),
                    ),
                  ],
                ),
              ]),
            ]),
            h("div", { class: "ui-vsnc__panel" }, [
              h("div", { class: "ui-vsnc__row" }, [
                h("b", { class: "ui-vsnc__turn" }, [
                  turnCount.value ? `Turn ${turnCount.value}` : "Waiting",
                ]),
                h("span", { class: "ui-vsnc__badge", "data-tone": tone.value, role: "status" }, [
                  stillValue ? "Paused" : STATUS_WORD[props.status],
                ]),
              ]),
              h("div", { class: "ui-vsnc__words" }, [
                shown.value.length === 0
                  ? h("p", { class: "ui-vsnc__hint" }, [`${STATUS_WORD[props.status]}…`])
                  : null,
                shown.value.map((turn) => {
                  const person = turn.speaker === "person";
                  const words = turn.text.trim().split(/\s+/).filter(Boolean);
                  const saidChars =
                    typeof turn.spoken === "number" ? turn.spoken : Number.POSITIVE_INFINITY;
                  const starts: number[] = [];
                  let at = 0;
                  for (const word of words) {
                    starts.push(at);
                    at += word.length + 1;
                  }
                  return h(
                    "p",
                    { class: "ui-vsnc__line", "data-speaker": turn.speaker, key: turn.id },
                    [
                      h("span", { class: "ui-vsnc__speaker", dir: "auto" }, [
                        person
                          ? h(VoiceAvatar, { src: props.personAvatar, name: props.personName })
                          : h(VoiceMark, { id: props.agent.id, busy: liveSpeaking.value }),
                        h("span", {}, [person ? props.personName : props.agent.name]),
                      ]),
                      h("span", { class: "ui-vsnc__text", dir: "auto" }, [
                        h("span", {}, [
                          words.map((word, index) =>
                            h(
                              "span",
                              {
                                class: "ui-vsnc__w",
                                "data-said":
                                  turn.interrupted || (starts[index] ?? 0) < saidChars
                                    ? "true"
                                    : undefined,
                                key: `${turn.id}-${String(index)}`,
                              },
                              [index < words.length - 1 ? `${word} ` : word],
                            ),
                          ),
                          turn.interrupted
                            ? h("span", { class: "ui-vsnc__cut" }, ["interrupted"])
                            : null,
                        ]),
                      ]),
                    ],
                  );
                }),
              ]),
              h("div", { class: "ui-vsnc__lanes" }, [
                h(
                  "span",
                  {
                    class: "ui-vsnc__lane-name",
                    dir: "auto",
                    style: { top: `${laneTop(0)}px` },
                  },
                  [
                    h(VoiceAvatar, { src: props.personAvatar, name: props.personName }),
                    h("span", {}, [props.personName]),
                  ],
                ),
                h(
                  "span",
                  {
                    class: "ui-vsnc__lane-name",
                    dir: "auto",
                    style: { top: `${laneTop(1)}px` },
                  },
                  [
                    h(VoiceMark, { id: props.agent.id, busy: liveSpeaking.value }),
                    h("span", {}, [props.agent.name]),
                  ],
                ),
                pauseMs.value !== undefined || pauseLive.value
                  ? h(
                      "div",
                      {
                        class: "ui-vsnc__pause",
                        "data-live": pauseLive.value ? "" : undefined,
                        "data-slow": pauseSlow.value ? "" : undefined,
                        style: {
                          top: `${LANE_BAND + LANE_GAP / 2 - 10}px`,
                          width: `${pauseLive.value ? round4((liveMs.value / scale.value) * 100) : pauseWidth.value}%`,
                        },
                      },
                      [
                        h(
                          Button,
                          {
                            unstyled: true,
                            type: "button",
                            className: "ui-vsnc__pause-label",
                            "aria-label": `Pause ${pauseLive.value ? Math.round(liveMs.value) : Math.round(pauseMs.value ?? 0)} ms${
                              partsList.value.length
                                ? `: ${partsList.value.map((part) => `${part.label} ${Math.round(part.ms)} ms`).join(", ")}`
                                : ""
                            }`,
                            disabled: pauseLive.value,
                          },
                          {
                            default: () => [
                              h("b", {}, [
                                `${Math.round(pauseLive.value ? liveMs.value : (pauseMs.value ?? 0))} ms`,
                              ]),
                              h("span", { class: "ui-vsnc__tag", "aria-hidden": "true" }, [
                                h("span", { class: "ui-vsnc__tag-head" }, [
                                  h("b", {}, [
                                    `${Math.round(pauseLive.value ? liveMs.value : (pauseMs.value ?? 0))} ms`,
                                  ]),
                                  deltaValue === undefined
                                    ? null
                                    : h("span", {}, [
                                        `${Math.abs(deltaValue)} ms ${deltaValue >= 0 ? "under" : "over"}`,
                                      ]),
                                ]),
                                partsList.value.length
                                  ? h("span", { class: "ui-vsnc__parts" }, [
                                      partsList.value.map((part, index) =>
                                        h("span", { class: "ui-vsnc__part", key: part.id }, [
                                          h("i", {
                                            style: {
                                              background: `var(--ui-vsnc-p${String((index % COLORS) + 1)})`,
                                            },
                                          }),
                                          h("span", { class: "ui-vsnc__part-label" }, [part.label]),
                                          h("span", { class: "ui-vsnc__part-pct" }, [
                                            `${Math.round((part.ms / totalForPct.value) * 100)}%`,
                                          ]),
                                        ]),
                                      ),
                                    ])
                                  : null,
                              ]),
                            ],
                          },
                        ),
                      ],
                    )
                  : null,
                h("div", { class: "ui-vsnc__track", style: { height: `${TRACK_H}px` } }, [
                  h("canvas", {
                    class: "ui-vsnc__canvas",
                    "aria-hidden": "true",
                    ref: canvasRef,
                  }),
                ]),
              ]),
            ]),
            h("div", { class: "ui-vsnc__panel" }, [
              h("div", { class: "ui-vsnc__big-row" }, [
                h("span", { class: "ui-vsnc__big" }, [
                  h("b", {}, [Math.round(measuredValue ?? 0)]),
                  h("span", {}, ["ms"]),
                  h("span", { class: "ui-vsnc__big-label" }, ["voice to voice"]),
                ]),
                deltaValue === undefined || deltaValue === 0
                  ? null
                  : h(
                      "span",
                      { class: "ui-vsnc__badge", "data-tone": deltaValue > 0 ? "green" : "red" },
                      [`${Math.abs(deltaValue)} ms ${deltaValue > 0 ? "under" : "over"}`],
                    ),
              ]),
              h(
                "div",
                {
                  class: "ui-vsnc__bar",
                  role: "img",
                  "aria-label": barLabel.value,
                  "data-waiting": measuredValue === undefined ? "" : undefined,
                },
                [
                  partsList.value.map((part, index) =>
                    h("span", {
                      class: "ui-vsnc__seg",
                      key: part.id,
                      "data-dim": hot.value !== null && hot.value !== part.id ? "" : undefined,
                      style: {
                        width: `calc(${round4((part.ms / scale.value) * 100)}% - ${gapShare.value}px)`,
                        background: `var(--ui-vsnc-p${String((index % COLORS) + 1)})`,
                      },
                    }),
                  ),
                  partsList.value.length
                    ? h("i", { class: "ui-vsnc__budget", style: { left: `${budgetLeft.value}%` } })
                    : null,
                ],
              ),
              partsList.value.length
                ? h(
                    "dl",
                    {
                      class: "ui-vsnc__legend",
                      "data-waiting": measuredValue === undefined ? "" : undefined,
                    },
                    [
                      partsList.value.map((part, index) => {
                        const pct = Math.round((part.ms / totalForPct.value) * 100);
                        return h(
                          "div",
                          {
                            class: "ui-vsnc__legend-item",
                            tabindex: 0,
                            key: part.id,
                            "aria-label": `${part.label}: ${Math.round(part.ms)} ms, ${pct}% of the wait`,
                            "data-hot": hot.value === part.id ? "" : undefined,
                            "data-dim":
                              hot.value !== null && hot.value !== part.id ? "" : undefined,
                            style: {
                              "--ui-vsnc-c": `var(--ui-vsnc-p${String((index % COLORS) + 1)})`,
                            },
                            onMouseenter: () => {
                              hot.value = part.id;
                            },
                            onMouseleave: () => {
                              hot.value = null;
                            },
                            onFocus: () => {
                              hot.value = part.id;
                            },
                            onBlur: () => {
                              hot.value = null;
                            },
                          },
                          [
                            h("dt", { dir: "auto" }, [
                              part.icon
                                ? h(
                                    "span",
                                    { class: "ui-vsnc__legend-icon", "aria-hidden": "true" },
                                    [part.icon],
                                  )
                                : h("span", { class: "ui-vsnc__swatch", "aria-hidden": "true" }),
                              h("span", { class: "ui-vsnc__legend-label" }, [part.label]),
                            ]),
                            h("dd", {}, [`${Math.round(part.ms)} ms`]),
                          ],
                        );
                      }),
                    ],
                  )
                : h("p", { class: "ui-vsnc__legend-wait", "aria-hidden": "true" }),
            ]),
            h("p", { class: "ui-vsnc__sr", "aria-live": "polite" }, [
              latest.value
                ? `${latest.value.speaker === "person" ? props.personName : props.agent.name}: ${latest.value.text}`
                : "",
            ]),
            h("footer", { class: "ui-vsnc__foot" }, [
              h("span", { class: "ui-vsnc__stats" }, [
                h("span", { class: "ui-vsnc__stat", title: "Call time" }, [
                  ClockGlyph(),
                  callClock.value,
                ]),
                h("span", { class: "ui-vsnc__stat" }, [
                  TurnsGlyph(),
                  `${turnCount.value} ${turnCount.value === 1 ? "turn" : "turns"}`,
                ]),
                p50.value === undefined
                  ? null
                  : h("span", { class: "ui-vsnc__stat", title: "Median voice to voice" }, [
                      GaugeGlyph(),
                      `P50 ${p50.value} ms`,
                    ]),
              ]),
              h("span", { class: "ui-vsnc__actions" }, [
                h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-vsnc__btn",
                    "aria-pressed": stillValue,
                    onClick: togglePause,
                  },
                  { default: () => [PauseGlyph(), stillValue ? "Resume" : "Pause"] },
                ),
                h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-vsnc__btn ui-vsnc__btn--main",
                    disabled: props.status === "ended" || props.onBargeIn === undefined,
                    onClick: () => props.onBargeIn?.(),
                  },
                  { default: () => [MicGlyph(), " Barge in"] },
                ),
              ]),
            ]),
          ]),
        ],
      );
    };
  },
});
