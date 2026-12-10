import {
  computed,
  defineComponent,
  h,
  onMounted,
  onScopeDispose,
  shallowRef,
  watch,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatClock } from "@danzatsu/agent-ui-core/lib/scale";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-sequence/agent-sequence.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type SeqKind = "person" | "agent" | "tool";
export type SeqMessageKind = "call" | "reply";
export type SeqStatus = "failed" | "waiting";

type NodeContent = VNode | string | number | null | undefined;

export interface SeqParticipant {
  id: string;
  name: string;
  kind?: SeqKind;
  logo?: NodeContent;
  color?: string;
  model?: string;
  description?: string;
}

export interface SeqMessage {
  id: string;
  from: string;
  to: string;
  label?: string;
  at?: number;
  kind?: SeqMessageKind;
  replyTo?: string;
  status?: SeqStatus;
  frame?: string;
  detail?: string;
}

export interface AgentSequenceProps {
  participants: SeqParticipant[];
  messages: SeqMessage[];
  title?: string;
  running?: boolean;
  times?: boolean;
  onSelect?: (message: SeqMessage | null) => void;
  renderTime?: (ms: number) => string;
  className?: string;
}

const ROW = 44;
const ROW_SELF = 52;
const MIN_BODY = 68;
const HOUR = 60 * 60 * 1000;

const PALETTE = [
  "rgba(166, 81, 240, 0.85)",
  "rgba(20, 179, 240, 0.85)",
  "rgba(224, 138, 0, 0.85)",
  "rgba(236, 72, 153, 0.85)",
  "rgba(20, 184, 166, 0.85)",
];

const defaultRenderTime = (ms: number): string => {
  const seconds = Math.max(0, Math.round((Number.isFinite(ms) ? ms : 0) / 1000));
  return seconds >= 3600
    ? `${Math.floor(seconds / 3600)}:${String(Math.floor((seconds % 3600) / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`
    : formatClock(seconds);
};

const fnv1a = (value: string): number => {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
};

const bitsOf = (id: string): boolean[] => {
  const hash = fnv1a(id);
  const bits = Array.from({ length: 9 }, (_, index) => ((hash >>> index) & 1) === 1);
  if (bits.every((bit) => !bit)) bits[4] = true;
  return bits;
};

const isTime = (value: number | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value);

interface Row {
  message: SeqMessage;
  index: number;
  from: number;
  to: number;
  start: number;
  end: number;
  self: boolean;
  color: string;
  top: number;
  height: number;
}

interface OpenCard {
  kind: "message" | "participant";
  id: string;
}

export const AgentSequence = defineComponent({
  name: "AgentSequence",
  inheritAttrs: false,
  props: {
    participants: { type: Array as PropType<SeqParticipant[]>, required: true },
    messages: { type: Array as PropType<SeqMessage[]>, required: true },
    title: { type: String, default: undefined },
    running: { type: Boolean, default: true },
    times: { type: Boolean, default: undefined },
    onSelect: {
      type: Function as PropType<(message: SeqMessage | null) => void>,
      default: undefined,
    },
    renderTime: { type: Function as PropType<(ms: number) => string>, default: undefined },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const known = computed(() => {
      const seen = new Map<string, SeqParticipant>();
      for (const participant of props.participants) {
        if (!seen.has(participant.id)) seen.set(participant.id, participant);
      }
      return [...seen.values()];
    });

    const columns = computed(
      () => new Map(known.value.map((participant, index) => [participant.id, index])),
    );

    const colors = computed(() => {
      const map = new Map<string, string>();
      let agents = 0;
      for (const participant of known.value) {
        if (participant.color) map.set(participant.id, participant.color);
        else if ((participant.kind ?? "agent") === "person")
          map.set(participant.id, "var(--ui-asqc-person)");
        else if ((participant.kind ?? "agent") === "tool")
          map.set(participant.id, "var(--ui-asqc-tool)");
        else if (agents === 0) {
          map.set(participant.id, "var(--ui-asqc-blue)");
          agents += 1;
        } else {
          map.set(participant.id, PALETTE[(agents - 1) % PALETTE.length]!);
          agents += 1;
        }
      }
      return map;
    });

    const colorOf = (id: string): string => colors.value.get(id) ?? "var(--ui-asqc-blue)";

    const clean = computed(() =>
      props.messages.filter(
        (message) => columns.value.has(message.from) && columns.value.has(message.to),
      ),
    );

    const replies = computed(() => {
      const map = new Map<string, SeqMessage>();
      for (const message of clean.value) {
        if (message.replyTo) map.set(message.replyTo, message);
      }
      return map;
    });

    const count = computed(() => Math.max(1, known.value.length));

    const rows = computed<Row[]>(() => {
      const built: Row[] = [];
      let top = 0;
      clean.value.forEach((message, index) => {
        const from = columns.value.get(message.from) ?? 0;
        const to = columns.value.get(message.to) ?? 0;
        const self = from === to;
        const height = self ? ROW_SELF : ROW;
        built.push({
          message,
          index,
          from,
          to,
          start: Math.min(from, to),
          end: Math.max(from, to),
          self,
          color: colorOf(message.from),
          top,
          height,
        });
        top += height;
      });
      return built;
    });

    const bodyHeight = computed(() =>
      Math.max(
        MIN_BODY,
        rows.value.reduce((sum, row) => sum + row.height, 0),
      ),
    );

    const hasAt = computed(() => clean.value.some((message) => isTime(message.at)));
    const gutter = computed(() =>
      props.times === false
        ? 0
        : props.times === true
          ? 1
          : clean.value.length === 0 || hasAt.value
            ? 1
            : 0,
    );
    const hours = computed(() =>
      clean.value.some((message) => isTime(message.at) && message.at >= HOUR),
    );
    const lastAt = computed(() =>
      clean.value.reduce(
        (max, message) => (isTime(message.at) ? Math.max(max, message.at) : max),
        0,
      ),
    );
    const failed = computed(
      () => clean.value.filter((message) => message.status === "failed").length,
    );

    const working = computed(() => {
      const set = new Set<string>();
      for (const row of rows.value) {
        if ((row.message.kind ?? "call") !== "call") continue;
        if (row.self) continue;
        if (replies.value.has(row.message.id)) continue;
        if (!props.running) continue;
        set.add(row.message.to);
      }
      return set;
    });

    const bars = computed(() => {
      const list: { id: string; column: number; top: number; height: number; open: boolean }[] = [];
      for (const row of rows.value) {
        if ((row.message.kind ?? "call") !== "call") continue;
        if (row.self) continue;
        const reply = replies.value.get(row.message.id);
        const replyRow = reply
          ? rows.value.find((candidate) => candidate.message.id === reply.id)
          : undefined;
        const start = row.top + 26;
        const end = replyRow ? replyRow.top + 26 : bodyHeight.value - 6;
        list.push({
          id: row.message.id,
          column: row.to,
          top: start,
          height: Math.max(8, end - start),
          open: !replyRow && props.running,
        });
      }
      return list;
    });

    const frames = computed(() => {
      const groups: { frame: string; first: Row; last: Row }[] = [];
      for (const row of rows.value) {
        const frame = row.message.frame;
        if (!frame) continue;
        const last = groups.at(-1);
        if (last && last.frame === frame && last.last.index === row.index - 1) last.last = row;
        else groups.push({ frame, first: row, last: row });
      }
      return groups;
    });

    const card = shallowRef<OpenCard | null>(null);
    const focusRow = shallowRef(0);
    const drawn = shallowRef<string[]>([]);
    const edges = shallowRef({ start: false, end: false });
    const announce = shallowRef("");

    const scrollerRef = shallowRef<HTMLDivElement | null>(null);
    const listRef = shallowRef<HTMLOListElement | null>(null);
    const cardRef = shallowRef<HTMLDivElement | null>(null);
    const anchors = new Map<string, HTMLElement>();

    const fresh = computed(
      () =>
        new Set(
          clean.value
            .filter((message) => !drawn.value.includes(message.id))
            .map((message) => message.id),
        ),
    );

    watch(
      fresh,
      (value, _old, onCleanup) => {
        if (value.size === 0) return;
        const ids = clean.value.map((message) => message.id);
        const timer = setTimeout(() => {
          drawn.value = ids;
        }, 1160);
        onCleanup(() => clearTimeout(timer));
      },
      { immediate: true, flush: "post" },
    );

    watch(
      [clean, known],
      () => {
        const last = clean.value.at(-1);
        if (!last) return;
        const from = known.value[columns.value.get(last.from) ?? 0]?.name ?? last.from;
        const to = known.value[columns.value.get(last.to) ?? 0]?.name ?? last.to;
        announce.value = `${from} to ${to}: ${last.label ?? ""}`;
      },
      { immediate: true, flush: "post" },
    );

    const measureEdges = () => {
      const scroller = scrollerRef.value;
      if (!scroller) return;
      const start = scroller.scrollLeft > 1;
      const end = scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 1;
      if (edges.value.start === start && edges.value.end === end) return;
      edges.value = { start, end };
    };

    onMounted(() => {
      measureEdges();
      const scroller = scrollerRef.value;
      if (!scroller || typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(() => measureEdges());
      observer.observe(scroller);
      onScopeDispose(() => observer.disconnect());
    });

    const place = () => {
      const element = cardRef.value;
      const current = card.value;
      const anchor = current ? anchors.get(`${current.kind}:${current.id}`) : null;
      if (!element || !anchor) return;
      const box = anchor.getBoundingClientRect();
      const frame = scrollerRef.value?.getBoundingClientRect();
      const width = Math.min(248, window.innerWidth - 24);
      const height = element.offsetHeight || 120;
      const min = frame ? frame.left + 8 : 8;
      const max = (frame ? frame.right : window.innerWidth) - 8;
      const clamp = (value: number) => Math.min(Math.max(value, min), Math.max(min, max - width));
      let left: number;
      let top: number;
      if (window.innerWidth < 480) {
        left = clamp(box.left);
        top = box.bottom + 6;
      } else if (current?.kind === "participant") {
        left = clamp(box.left + box.width / 2 - width / 2);
        top = box.bottom + 6;
      } else {
        const right = box.right + 8;
        left = right + width <= max ? right : clamp(box.left - width - 8);
        top = box.top - 4;
      }
      const ceiling = frame ? frame.bottom : window.innerHeight;
      top = Math.min(top, Math.max(8, ceiling - height - 8));
      element.style.left = `${Math.round(left)}px`;
      element.style.top = `${Math.round(top)}px`;
    };

    watch(
      card,
      (current, _old, onCleanup) => {
        const element = cardRef.value;
        if (!current || !element) return;
        const anchor = anchors.get(`${current.kind}:${current.id}`);
        if (!anchor) return;
        place();
        try {
          element.showPopover?.();
        } catch {
          /* jsdom or an already-open popover */
        }
        const onScroll = () => {
          const scroller = scrollerRef.value?.getBoundingClientRect();
          const box = anchor.getBoundingClientRect();
          if (scroller && (box.bottom < scroller.top || box.top > scroller.bottom)) {
            card.value = null;
            return;
          }
          place();
        };
        const scroller = scrollerRef.value;
        scroller?.addEventListener("scroll", onScroll, { passive: true });
        window.addEventListener("scroll", onScroll, { passive: true, capture: true });
        window.addEventListener("resize", onScroll);
        const close = element.querySelector<HTMLElement>(".ui-asqc__card-close");
        close?.focus();
        onCleanup(() => {
          scroller?.removeEventListener("scroll", onScroll);
          window.removeEventListener("scroll", onScroll, { capture: true });
          window.removeEventListener("resize", onScroll);
          try {
            element.hidePopover?.();
          } catch {
            /* not open */
          }
        });
      },
      { flush: "post" },
    );

    const toggleMessage = (row: Row) => {
      const open = card.value?.kind === "message" && card.value.id === row.message.id;
      card.value = open ? null : { kind: "message", id: row.message.id };
      props.onSelect?.(open ? null : row.message);
    };

    const focusAt = (index: number) => {
      if (rows.value.length === 0) return;
      const clamped = Math.max(0, Math.min(rows.value.length - 1, index));
      focusRow.value = clamped;
      listRef.value
        ?.querySelector<HTMLElement>(`[data-seq-message="${rows.value[clamped]?.message.id}"]`)
        ?.focus();
    };

    const onListKey = (event: KeyboardEvent) => {
      if (rows.value.length === 0) return;
      const key = event.key;
      if (key === "ArrowDown" || key === "ArrowUp") {
        event.preventDefault();
        focusAt(focusRow.value + (key === "ArrowDown" ? 1 : -1));
        return;
      }
      if (key === "Home" || key === "End") {
        event.preventDefault();
        focusAt(key === "Home" ? 0 : rows.value.length - 1);
        return;
      }
      if (key === "Enter" || key === " ") {
        if (event.target !== event.currentTarget) return;
        const row = rows.value[focusRow.value];
        if (!row) return;
        event.preventDefault();
        toggleMessage(row);
      }
    };

    watch(
      card,
      (current, _old, onCleanup) => {
        if (!current) return;
        const onKey = (event: globalThis.KeyboardEvent) => {
          if (event.key !== "Escape") return;
          const previous = current;
          card.value = null;
          if (previous.kind === "message") {
            props.onSelect?.(null);
            listRef.value
              ?.querySelector<HTMLElement>(`[data-seq-message="${previous.id}"]`)
              ?.focus();
          } else {
            anchors.get(`participant:${previous.id}`)?.focus();
          }
        };
        document.addEventListener("keydown", onKey);
        onCleanup(() => document.removeEventListener("keydown", onKey));
      },
      { flush: "post" },
    );

    const xOf = (column: number): string =>
      `calc(var(--ui-asqc-g) + (100% - var(--ui-asqc-g)) * ${(column + 0.5) / count.value})`;
    const laneLeft = (column: number): string =>
      `calc(var(--ui-asqc-g) + (100% - var(--ui-asqc-g)) * ${column / count.value})`;
    const laneWidth = (span: number): string =>
      `calc((100% - var(--ui-asqc-g)) * ${span / count.value})`;
    const chipMax = `calc(calc((100% - var(--ui-asqc-g)) * ${1 / count.value}) - 6px)`;

    const messageName = (row: Row): string => {
      const from = known.value[row.from]?.name ?? row.message.from;
      const to = known.value[row.to]?.name ?? row.message.to;
      const words = [`${from} to ${to}`];
      if (row.message.label) words.push(row.message.label);
      if (row.message.kind === "reply") words.push("reply");
      if (row.message.status) words.push(row.message.status);
      if (isTime(row.message.at))
        words.push((props.renderTime ?? defaultRenderTime)(row.message.at));
      return words.join(", ");
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const heading = props.title ?? "Sequence";
      const renderTime = props.renderTime ?? defaultRenderTime;
      const openRow =
        card.value?.kind === "message"
          ? (rows.value.find((row) => row.message.id === card.value!.id) ?? null)
          : null;
      const openParticipant =
        card.value?.kind === "participant"
          ? (known.value.find((entry) => entry.id === card.value!.id) ?? null)
          : undefined;

      const closeIcon = h(
        "svg",
        { width: "10", height: "10", viewBox: "0 0 10 10", "aria-hidden": "true" },
        [
          h("path", {
            d: "M1 1 9 9M9 1 1 9",
            stroke: "currentColor",
            "stroke-width": "1.25",
            "stroke-linecap": "round",
          }),
        ],
      );

      const cardNode = openParticipant
        ? h("div", { class: "ui-asqc__card-msg" }, [
            h("div", { class: "ui-asqc__card-top" }, [
              h("span", { class: "ui-asqc__card-name" }, openParticipant.name),
              h(
                Button,
                {
                  unstyled: true,
                  type: "button",
                  className: "ui-asqc__card-close",
                  "aria-label": "Close",
                  onClick: () => {
                    card.value = null;
                  },
                },
                () => closeIcon,
              ),
            ]),
            h("div", { class: "ui-asqc__card-tags" }, [
              h("span", { class: "ui-asqc__chip" }, openParticipant.kind ?? "agent"),
              openParticipant.model
                ? h("span", { class: "ui-asqc__chip" }, openParticipant.model)
                : null,
            ]),
            openParticipant.description
              ? h("p", { class: "ui-asqc__card-text" }, openParticipant.description)
              : null,
            working.value.has(openParticipant.id)
              ? h("div", { class: "ui-asqc__card-meta" }, [h("span", {}, "Working now")])
              : null,
          ])
        : openRow
          ? h("div", { class: "ui-asqc__card-msg" }, [
              h("div", { class: "ui-asqc__card-top" }, [
                h("span", { class: "ui-asqc__card-route" }, [
                  h("span", { class: "ui-asqc__card-who" }, known.value[openRow.from]?.name),
                  h("span", { class: "ui-asqc__card-to", "aria-hidden": "true" }, "→"),
                  h("span", { class: "ui-asqc__card-who" }, known.value[openRow.to]?.name),
                ]),
                h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-asqc__card-close",
                    "aria-label": "Close",
                    onClick: () => {
                      card.value = null;
                    },
                  },
                  () => closeIcon,
                ),
              ]),
              openRow.message.label
                ? h("p", { class: "ui-asqc__card-label" }, openRow.message.label)
                : null,
              openRow.message.detail
                ? h("pre", { class: "ui-asqc__card-detail" }, openRow.message.detail)
                : null,
              h("div", { class: "ui-asqc__card-tags" }, [
                h(
                  "span",
                  { class: "ui-asqc__chip", "data-tone": "msg" },
                  openRow.message.kind ?? "call",
                ),
                openRow.message.frame
                  ? h(
                      "span",
                      { class: "ui-asqc__chip", "data-tone": "frame" },
                      openRow.message.frame,
                    )
                  : null,
                openRow.message.status === "failed"
                  ? h("span", { class: "ui-asqc__chip", "data-tone": "fail" }, "Failed")
                  : null,
                openRow.message.status === "waiting"
                  ? h("span", { class: "ui-asqc__chip", "data-tone": "wait" }, "Waiting")
                  : null,
                props.running && bars.value.some((bar) => bar.id === openRow.message.id && bar.open)
                  ? h("span", { class: "ui-asqc__chip", "data-tone": "run" }, "Running")
                  : null,
              ]),
              h("div", { class: "ui-asqc__card-meta" }, [
                isTime(openRow.message.at) ? h("span", {}, renderTime(openRow.message.at)) : null,
                replies.value.has(openRow.message.id) && isTime(openRow.message.at)
                  ? h(
                      "span",
                      {},
                      renderTime(
                        Math.max(
                          0,
                          (replies.value.get(openRow.message.id)?.at ?? openRow.message.at) -
                            openRow.message.at,
                        ),
                      ),
                    )
                  : null,
              ]),
              h("dl", { class: "ui-asqc__card-stats" }, [
                h("div", {}, [h("dt", {}, "Messages"), h("dd", {}, clean.value.length)]),
                h("div", {}, [h("dt", {}, "Run"), h("dd", {}, renderTime(lastAt.value))]),
              ]),
            ])
          : h("p", { class: "ui-asqc__card-text" }, "Nothing selected.");

      const heads = known.value.map((participant, index) => {
        const color = colorOf(participant.id);
        const open = card.value?.kind === "participant" && card.value.id === participant.id;
        return h(
          Button,
          {
            unstyled: true,
            type: "button",
            key: participant.id,
            className: "ui-asqc__head-chip",
            "data-kind": participant.kind ?? "agent",
            "data-open": open ? "" : undefined,
            "aria-haspopup": "dialog",
            "aria-expanded": open,
            title: participant.name,
            ref: (node: unknown) => {
              const element = node as { $el?: HTMLElement } | null;
              const el = element?.$el ?? (element as HTMLElement | null);
              if (el) anchors.set(`participant:${participant.id}`, el);
            },
            style: withVars({
              left: xOf(index),
              maxWidth: chipMax,
              "--ui-asqc-c": color,
            }),
            onClick: () => {
              card.value =
                card.value?.kind === "participant" && card.value.id === participant.id
                  ? null
                  : { kind: "participant", id: participant.id };
            },
          },
          () => [
            participant.logo
              ? h("span", { class: "ui-asqc__logo" }, [participant.logo])
              : h(
                  "span",
                  {
                    class: "ui-asqc__mark",
                    "data-person": (participant.kind ?? "agent") === "person" ? "" : undefined,
                    "data-busy":
                      props.running &&
                      (participant.kind ?? "agent") === "agent" &&
                      working.value.has(participant.id)
                        ? ""
                        : undefined,
                  },
                  bitsOf(participant.id).map((on, bit) =>
                    h("i", {
                      key: bit,
                      "data-on": on ? "" : undefined,
                      style: {
                        animationDelay: `${((bit % 3) + Math.floor(bit / 3)) * 120}ms`,
                      },
                    }),
                  ),
                ),
            h("span", { class: "ui-asqc__name", dir: "auto" }, participant.name),
          ],
        );
      });

      const rowNodes = rows.value.map((row) => {
        const open = card.value?.kind === "message" && card.value.id === row.message.id;
        const tag = h(
          "span",
          { class: "ui-asqc__tag", title: row.message.label ?? undefined },
          row.message.label ?? "",
        );
        const timeNode = gutter.value
          ? h(
              "span",
              { class: "ui-asqc__time" },
              isTime(row.message.at) ? renderTime(row.message.at) : "",
            )
          : null;
        const tail = row.self
          ? [
              h(
                "svg",
                {
                  class: "ui-asqc__loop",
                  "aria-hidden": "true",
                  width: "22",
                  height: "34",
                  viewBox: "0 0 22 34",
                  fill: "none",
                  style: {
                    left:
                      row.from >= count.value - 1 ? `calc(${xOf(row.from)} - 22px)` : xOf(row.from),
                  },
                },
                [
                  h("path", {
                    d:
                      row.from >= count.value - 1
                        ? "M22 2H6Q0 2 0 10V24Q0 32 6 32H20"
                        : "M0 2H16Q22 2 22 10V24Q22 32 16 32H2",
                  }),
                  h("path", {
                    class: "ui-asqc__loop-head",
                    d: row.from >= count.value - 1 ? "M22 2 16 -2 16 6Z" : "M0 2 6 -2 6 6Z",
                  }),
                ],
              ),
              h(
                "div",
                {
                  class: "ui-asqc__label ui-asqc__label--self",
                  "data-left": row.from >= count.value - 1 ? "" : undefined,
                  style: {
                    left:
                      row.from >= count.value - 1
                        ? `calc(${xOf(row.from)} - 34px)`
                        : `calc(${xOf(row.from)} + 34px)`,
                    width: "min(240px, 45%)",
                  },
                },
                [tag],
              ),
            ]
          : [
              h(
                "div",
                {
                  class: "ui-asqc__arrow",
                  "data-left": row.to < row.from ? "" : undefined,
                  "aria-hidden": "true",
                  style: {
                    left: xOf(Math.min(row.from, row.to)),
                    width: `calc((100% - var(--ui-asqc-g)) * ${Math.abs(row.to - row.from) / count.value})`,
                  },
                },
                [
                  h("i", { class: "ui-asqc__line" }),
                  row.message.status === "failed"
                    ? h(
                        "svg",
                        {
                          class: "ui-asqc__head",
                          "data-cross": "",
                          width: "8",
                          height: "8",
                          viewBox: "0 0 8 8",
                          "aria-hidden": "true",
                        },
                        [h("path", { d: "M1 1 7 7M7 1 1 7" })],
                      )
                    : h(
                        "svg",
                        {
                          class: "ui-asqc__head",
                          width: "8",
                          height: "10",
                          viewBox: "0 0 8 10",
                          "aria-hidden": "true",
                        },
                        [h("path", { d: "M0 0 8 5 0 10Z", fill: "currentColor" })],
                      ),
                  h("i", { class: "ui-asqc__tip" }),
                ],
              ),
              h(
                "div",
                {
                  class: "ui-asqc__label",
                  style: {
                    left: xOf(Math.min(row.from, row.to)),
                    width: `calc((100% - var(--ui-asqc-g)) * ${Math.abs(row.to - row.from) / count.value})`,
                  },
                },
                [tag],
              ),
            ];

        return h(
          "li",
          {
            key: row.message.id,
            class: "ui-asqc__msg",
            "data-seq-message": row.message.id,
            "data-kind": row.message.kind ?? "call",
            "data-reply": (row.message.kind ?? "call") === "reply" ? "" : undefined,
            "data-self": row.self ? "" : undefined,
            "data-state": row.message.status,
            "data-open": open ? "" : undefined,
            "data-dim": card.value?.kind === "message" && !open ? "" : undefined,
            "aria-label": messageName(row),
            tabindex: row.index === focusRow.value ? 0 : -1,
            ref: (node: unknown) => {
              const element = node as HTMLElement | null;
              if (element) anchors.set(`message:${row.message.id}`, element);
            },
            style: withVars({
              top: `${row.top}px`,
              "--ui-asqc-c": row.color,
            }),
            onClick: () => toggleMessage(row),
            onKeydown: (event: KeyboardEvent) => {
              if (event.key !== "Enter" && event.key !== " ") return;
              event.preventDefault();
              toggleMessage(row);
            },
            onFocus: () => {
              focusRow.value = row.index;
            },
          },
          [timeNode, ...tail],
        );
      });

      return h(
        "section",
        {
          class: cn("ui-asqc", props.className, attrClass as string | undefined),
          "aria-label": heading,
          "data-hours": hours.value ? "" : undefined,
          style: withVars({
            "--ui-asqc-n": count.value,
            "--ui-asqc-gw": gutter.value,
          }),
          ...rest,
        },
        [
          h("div", { class: "ui-asqc__bar" }, [
            h("p", { class: "ui-asqc__title", dir: "auto", title: heading }, heading),
            h("p", { class: "ui-asqc__sum" }, [
              working.value.size > 0
                ? h("span", { class: "ui-asqc__sum-run" }, `${working.value.size} working`)
                : null,
              failed.value > 0
                ? h("span", { class: "ui-asqc__sum-fail" }, `${failed.value} failed`)
                : null,
              h("span", {}, `${clean.value.length} messages`),
              clean.value.length > 0 ? h("span", {}, renderTime(lastAt.value)) : null,
            ]),
          ]),
          h(
            "div",
            {
              class: "ui-asqc__scroll",
              ref: scrollerRef,
              "data-more-start": edges.value.start ? "" : undefined,
              "data-more-end": edges.value.end ? "" : undefined,
              onScroll: measureEdges,
            },
            [
              h("div", { class: "ui-asqc__canvas" }, [
                h("div", { class: "ui-asqc__heads" }, heads),
                h("div", { class: "ui-asqc__body", style: { height: `${bodyHeight.value}px` } }, [
                  known.value.map((participant, index) =>
                    h("i", {
                      key: `life-${participant.id}`,
                      class: "ui-asqc__life",
                      "aria-hidden": "true",
                      style: {
                        left: xOf(index),
                        top: "-8px",
                        height: `${bodyHeight.value + 8}px`,
                      },
                    }),
                  ),
                  frames.value.map((group) => {
                    const top = group.first.top - 4;
                    const height = group.last.top + group.last.height + 4 - top;
                    return h(
                      "div",
                      {
                        key: `frame-${group.first.message.id}`,
                        class: "ui-asqc__frame",
                        "aria-hidden": "true",
                        style: {
                          left: laneLeft(group.first.start),
                          width: laneWidth(group.first.end - group.first.start + 1),
                          top: `${top}px`,
                          height: `${height}px`,
                        },
                      },
                      [h("b", {}, group.frame)],
                    );
                  }),
                  bars.value.map((bar) =>
                    h("i", {
                      key: `bar-${bar.id}`,
                      class: "ui-asqc__busy",
                      "aria-hidden": "true",
                      "data-open": bar.open ? "" : undefined,
                      "data-fresh": fresh.value.has(bar.id) ? "" : undefined,
                      style: withVars({
                        left: `calc(${xOf(bar.column)} - 3px)`,
                        top: `${bar.top}px`,
                        height: `${bar.height}px`,
                        "--ui-asqc-c": colorOf(
                          rows.value.find((row) => row.message.id === bar.id)?.message.to ?? "",
                        ),
                      }),
                    }),
                  ),
                  h(
                    "ol",
                    {
                      class: "ui-asqc__list",
                      ref: listRef,
                      onKeydown: onListKey,
                      "aria-label": "Messages",
                    },
                    rowNodes,
                  ),
                  rows.value.length === 0
                    ? h("p", { class: "ui-asqc__empty" }, "No messages yet")
                    : null,
                ]),
              ]),
            ],
          ),
          h("span", { class: "ui-asqc__sr", "aria-live": "polite" }, announce.value),
          h(
            "div",
            {
              class: "ui-asqc__card",
              ref: cardRef,
              popover: "manual",
              role: "dialog",
              "aria-label": openParticipant
                ? openParticipant.name
                : openRow
                  ? messageName(openRow)
                  : "Details",
              style: openRow ? withVars({ "--ui-asqc-c": openRow.color }) : undefined,
            },
            [cardNode],
          ),
        ],
      );
    };
  },
});
