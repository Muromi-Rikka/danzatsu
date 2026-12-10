import {
  computed,
  defineComponent,
  h,
  onScopeDispose,
  ref,
  shallowRef,
  watch,
  type PropType,
  type VNode,
  type VNodeChild,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/response-stream/response-stream.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type ResponseStatus = "streaming" | "stopped" | "failed" | "done";

export interface ResponseSteer {
  id: string;
  text: string;
  kind: "steer" | "queued";
}

export interface ResponseBend {
  at: number;
  text?: string;
}

export interface ResponseStreamProps {
  text: string;
  status: ResponseStatus;
  error?: string;
  steer?: ResponseSteer[];
  bends?: ResponseBend[];
  agent?: { id: string; name: string; color?: string };
  meta?: { tokens?: number; ms?: number };
  onStop?: () => void;
  onContinue?: () => void;
  onRetry?: () => void;
  onDismiss?: () => void;
  onRemoveSteer?: (id: string) => void;
  onCopy?: (text: string) => void;
  onRegenerate?: () => void;
  escToStop?: boolean;
  className?: string;
}

const PIXEL_DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];
const PIXEL_SLOTS = ["a", "b", "c", "d", "e", "f", "g", "h", "i"];
/** How many newest tokens keep the entry blur; older ones are plain text. */
const FRESH = 48;

const ICONS = {
  stop: "M5 9.5c0-2.12 0-3.18.66-3.84C6.32 5 7.38 5 9.5 5h5c2.12 0 3.18 0 3.84.66.66.66.66 1.72.66 3.84v5c0 2.12 0 3.18-.66 3.84-.66.66-1.72.66-3.84.66h-5c-2.12 0-3.18 0-3.84-.66C5 17.68 5 16.62 5 14.5v-5Z",
  play: "M18.89 12.85c-.35 1.34-2.02 2.29-5.36 4.19-3.23 1.83-4.84 2.75-6.14 2.38a3.2 3.2 0 0 1-1.42-.84C5 17.62 5 15.75 5 12s0-5.62.97-6.58a3.2 3.2 0 0 1 1.42-.84c1.3-.37 2.91.55 6.14 2.38 3.34 1.9 5.01 2.85 5.36 4.19.15.55.15 1.15 0 1.7Z",
  retry: "M20 12a8 8 0 1 1-2.34-5.66M20 4v4.5h-4.5",
  close: "M18 6 6 18M6 6l12 12",
  copy: "M9 15c0-2.83 0-4.24.88-5.12C10.76 9 12.17 9 15 9h1c2.83 0 4.24 0 5.12.88.88.88.88 2.3.88 5.12v1c0 2.83 0 4.24-.88 5.12-.88.88-2.3.88-5.12.88h-1c-2.83 0-4.24 0-5.12-.88C9 20.24 9 18.83 9 16v-1ZM17 9c0-2.96-.04-4.49-.9-5.53a3.5 3.5 0 0 0-.47-.47C14.52 2 12.85 2 9.5 2c-3.29 0-5 .03-6.03.97a3.5 3.5 0 0 0-.47.47C2 4.52 2 6.17 2 9.5c0 3.35 0 5.02.91 6.13.14.17.3.33.47.47.98.81 2.62.89 5.62.9",
  check: "M5 14.5s1.5 0 3.5 3.5c0 0 5.56-9.17 10.5-11",
  steer: "M4 20v-5a6 6 0 0 1 6-6h10m0 0-4-4m4 4-4 4",
  clock: "M12 8v4l2 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  alert: "M12 8v5m0 3.5v.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
};

function Icon({ d, size = 16 }: { d: string; size?: number }): VNode {
  return h(
    "svg",
    {
      width: size,
      height: size,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.6",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [h("path", { d })],
  );
}

/** The agent's nine-cell mark, drawn from its id from a stable hash. */
function cellsOf(id: string): number[] {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) {
    hash = (hash * 31 + id.charCodeAt(index)) >>> 0;
  }
  for (let round = 0; round < 64; round += 1) {
    const bits = (hash >> (round % 26)) & 63;
    const cells = [0, 1, 2].flatMap((cell) => {
      const first = (bits >> (cell * 2)) & 1;
      return [first, (bits >> (cell * 2 + 1)) & 1, first];
    });
    if (cells.filter(Boolean).length >= 5) return cells;
    hash = (hash * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
}

const PixelMark = defineComponent({
  name: "PixelMark",
  props: {
    id: { type: String, required: true },
    color: { type: String, default: undefined },
    busy: { type: Boolean, default: false },
  },
  setup(props) {
    const cells = computed(() => cellsOf(props.id));
    return () =>
      h(
        "span",
        {
          class: "ui-rstrc__mark",
          "data-busy": props.busy ? "true" : undefined,
          style: props.color ? withVars({ "--ui-rstrc-mark": props.color }) : undefined,
          "aria-hidden": "true",
        },
        cells.value.map((cell, index) =>
          h("i", {
            key: PIXEL_SLOTS[index],
            "data-on": cell ? "" : undefined,
            style: { animationDelay: `${PIXEL_DELAYS[index]}ms` },
          }),
        ),
      );
  },
});

/** A trailing half word waits until it is whole; a stopped or failed answer cuts it too. */
function trimToWords(text: string, status: ResponseStatus): string {
  if (status === "done" || !text || /\s$/.test(text)) return text;
  const at = text.search(/\S+$/);
  if (at <= 0) return status === "streaming" ? "" : text;
  return text.slice(0, at);
}

function duration(ms: number): string {
  if (ms >= 60_000) return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1_000)}s`;
  return `${(ms / 1_000).toFixed(ms < 10_000 ? 1 : 0)}s`;
}

const tokenFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const compactFormat = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

function tokens(count: number): string {
  return `${(count >= 10_000 ? compactFormat : tokenFormat).format(count)} tokens`;
}

interface Word {
  w: string;
  n: number;
}

type Block =
  | { kind: "code"; lang: string; code: string; n: number }
  | { kind: "text"; words: Word[] };

/** Fenced code becomes a block; every other run of text becomes one paragraph of words. */
function parseBlocks(text: string, start: number): { blocks: Block[]; next: number } {
  const blocks: Block[] = [];
  let n = start;
  for (const chunk of text.split(/(```[^\n]*\n?[\s\S]*?(?:```|$))/g)) {
    if (!chunk) continue;
    if (chunk.startsWith("```")) {
      const fence = /^```([^\n]*)\n?([\s\S]*?)(```)?$/.exec(chunk);
      if (fence) {
        blocks.push({
          kind: "code",
          lang: (fence[1] ?? "").trim(),
          code: (fence[2] ?? "").replace(/\n$/, ""),
          n: n++,
        });
        continue;
      }
    }
    const words = (
      chunk
        .replace(/^\n+/, "")
        .replace(/\n+(?=[ \t]*$)/, "")
        .match(/\s*\S+\s*/g) ?? []
    ).map((w) => ({ w, n: n++ }));
    if (words.length > 0) blocks.push({ kind: "text", words });
  }
  return { blocks, next: n };
}

interface PlacedBend {
  at: number;
  text?: string;
}

interface Group {
  start: number;
  text: string;
  bend?: PlacedBend;
  blocks: Block[];
}

export const ResponseStream = defineComponent({
  name: "ResponseStream",
  inheritAttrs: false,
  props: {
    text: { type: String, required: true },
    status: { type: String as PropType<ResponseStatus>, required: true },
    error: { type: String, default: undefined },
    steer: { type: Array as PropType<ResponseSteer[]>, default: () => [] },
    bends: { type: Array as PropType<ResponseBend[]>, default: () => [] },
    agent: {
      type: Object as PropType<{ id: string; name: string; color?: string }>,
      default: () => ({ id: "assistant", name: "Assistant" }),
    },
    meta: { type: Object as PropType<{ tokens?: number; ms?: number }>, default: undefined },
    onStop: { type: Function as PropType<() => void>, default: undefined },
    onContinue: { type: Function as PropType<() => void>, default: undefined },
    onRetry: { type: Function as PropType<() => void>, default: undefined },
    onDismiss: { type: Function as PropType<() => void>, default: undefined },
    onRemoveSteer: { type: Function as PropType<(id: string) => void>, default: undefined },
    onCopy: { type: Function as PropType<(text: string) => void>, default: undefined },
    onRegenerate: { type: Function as PropType<() => void>, default: undefined },
    escToStop: { type: Boolean, default: true },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const leaving = ref(false);
    const copied = ref(false);
    const showAllSteer = ref(false);
    const announcement = ref("");
    let announced = 0;
    const timers: number[] = [];

    onScopeDispose(() => {
      for (const timer of timers) window.clearTimeout(timer);
    });

    watch(
      [() => props.escToStop, () => props.status],
      (_values, _previous, onCleanup) => {
        if (!props.escToStop || props.status !== "streaming") return;
        const onKey = (event: KeyboardEvent) => {
          if (event.key !== "Escape" || event.defaultPrevented) return;
          const target = event.target;
          if (
            target instanceof HTMLElement &&
            (target.isContentEditable ||
              target.tagName === "INPUT" ||
              target.tagName === "TEXTAREA" ||
              target.tagName === "SELECT")
          ) {
            return;
          }
          props.onStop?.();
        };
        document.addEventListener("keydown", onKey);
        onCleanup(() => document.removeEventListener("keydown", onKey));
      },
      { immediate: true },
    );

    watch(
      () => props.status,
      (status) => {
        if (status !== "stopped") leaving.value = false;
      },
    );

    const shown = computed(() => trimToWords(props.text, props.status));
    const busy = computed(() => props.status === "streaming");

    const placed = computed(() => {
      const result: PlacedBend[] = [];
      for (const bend of props.bends) {
        if (!Number.isFinite(bend.at) || bend.at <= 0 || bend.at >= shown.value.length) continue;
        let at = Math.round(bend.at);
        while (at < shown.value.length && !/\s/.test(shown.value[at - 1] ?? "")) at += 1;
        if (at >= shown.value.length) continue;
        let duplicate = false;
        for (const other of result) if (other.at === at) duplicate = true;
        if (duplicate) continue;
        result.push(bend.text === undefined ? { at } : { at, text: bend.text });
      }
      result.sort((a, b) => a.at - b.at);
      return result;
    });

    const groups = computed(() => {
      const result: Group[] = [];
      let from = 0;
      for (const bend of placed.value) {
        result.push({
          start: from,
          text: shown.value.slice(from, bend.at),
          bend: result.length > 0 ? placed.value[result.length - 1] : undefined,
          blocks: [],
        });
        from = bend.at;
      }
      result.push({
        start: from,
        text: shown.value.slice(from),
        bend: placed.value.length > 0 ? placed.value[placed.value.length - 1] : undefined,
        blocks: [],
      });
      let counter = 0;
      for (const group of result) {
        const parsed = parseBlocks(group.text, counter);
        group.blocks = parsed.blocks;
        counter = parsed.next;
      }
      return { groups: result, total: counter };
    });

    watch(
      [() => shown.value, () => props.status],
      ([current, status]) => {
        if (current.length < announced) announced = 0;
        const fresh = current.slice(announced);
        const stops = status === "streaming" ? [...fresh.matchAll(/[.!?…:](?=\s)/g)] : [];
        const cut =
          status === "streaming"
            ? stops.length > 0
              ? (stops[stops.length - 1]?.index ?? -1)
              : -1
            : fresh.length - 1;
        if (cut < 0) return;
        const sentence = fresh.slice(0, cut + 1).trim();
        announced += cut + 1;
        if (!sentence) return;
        announcement.value = sentence.length > 400 ? `${sentence.slice(0, 400)}…` : sentence;
      },
      { flush: "post" },
    );

    const firstQueued = computed(() => props.steer.find((chip) => chip.kind === "queued")?.id);
    const chips = computed(() => (showAllSteer.value ? props.steer : props.steer.slice(0, 3)));
    const total = computed(() => groups.value.total);
    const statusLine = computed(() =>
      props.status === "stopped"
        ? "Answer stopped"
        : props.status === "failed"
          ? `Answer failed${props.error ? ` – ${props.error}` : ""}`
          : props.status === "done"
            ? "Answer finished"
            : "Writing an answer",
    );

    const later = (run: () => void, ms: number) => {
      timers.push(window.setTimeout(run, ms));
    };

    const dismiss = () => {
      if (leaving.value) return;
      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      leaving.value = true;
      later(() => props.onDismiss?.(), reduced ? 0 : 260);
    };

    const copy = () => {
      try {
        void navigator.clipboard?.writeText(shown.value);
      } catch {
        // Clipboard access can be blocked; the callback still gets the text.
      }
      props.onCopy?.(shown.value);
      copied.value = true;
      later(() => {
        copied.value = false;
      }, 1_400);
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const caret: VNode | null = busy.value
        ? h("span", { class: "ui-rstrc__caret", "aria-hidden": "true" })
        : null;

      const renderBlock = (block: Block, last: boolean): VNode => {
        if (block.kind === "code") {
          return h(
            "pre",
            {
              class: "ui-rstrc__code",
              "data-new": block.n >= total.value - FRESH ? "" : undefined,
              key: `c${String(block.n)}`,
            },
            [
              block.lang ? h("span", { class: "ui-rstrc__lang" }, [block.lang]) : null,
              h("code", {}, [block.code]),
              last ? caret : null,
            ],
          );
        }
        const fresh = block.words.findIndex((word) => word.n >= total.value - FRESH);
        const old = fresh === -1 ? block.words : block.words.slice(0, fresh);
        const recent = fresh === -1 ? [] : block.words.slice(fresh);
        return h("p", { class: "ui-rstrc__p", dir: "auto", key: `t${String(block.words[0]?.n)}` }, [
          old.map((word) => word.w).join(""),
          recent.map((word) => h("span", { class: "ui-rstrc__w", key: word.n }, [word.w])),
          last ? caret : null,
        ]);
      };

      const groupNodes = groups.value.groups.flatMap((group, groupIndex) => {
        const nodes: VNode[] = [];
        if (groupIndex > 0) {
          nodes.push(
            h(
              "div",
              {
                class: "ui-rstrc__bend",
                role: "separator",
                key: `g${String(group.start)}`,
                "aria-label": group.bend?.text
                  ? `Changed course: ${group.bend.text}`
                  : "Changed course",
              },
              [
                Icon({ d: ICONS.steer, size: 12 }),
                h("span", { title: group.bend?.text }, [
                  group.bend?.text ? `Steered · ${group.bend.text}` : "Steered",
                ]),
              ],
            ),
          );
        }
        nodes.push(
          ...group.blocks.map((block, blockIndex) =>
            renderBlock(
              block,
              groupIndex === groups.value.groups.length - 1 &&
                blockIndex === group.blocks.length - 1,
            ),
          ),
        );
        return nodes;
      });

      const chipNodes =
        props.steer.length > 0
          ? h("ul", { class: "ui-rstrc__chips", "aria-label": "Sent while it writes" }, [
              chips.value.map((chip) =>
                h("li", { class: "ui-rstrc__chip", "data-kind": chip.kind, key: chip.id }, [
                  h("span", { class: "ui-rstrc__chip-icon" }, [
                    Icon({ d: chip.kind === "steer" ? ICONS.steer : ICONS.clock, size: 14 }),
                  ]),
                  h(
                    "span",
                    {
                      class: "ui-rstrc__badge",
                      "data-tone": chip.kind === "steer" ? "blue" : undefined,
                    },
                    [
                      chip.kind === "steer"
                        ? "Steer"
                        : chip.id === firstQueued.value
                          ? "Next"
                          : "Queued",
                    ],
                  ),
                  h("span", { class: "ui-rstrc__chip-text", title: chip.text, dir: "auto" }, [
                    chip.text,
                  ]),
                  props.onRemoveSteer
                    ? h(
                        Button,
                        {
                          unstyled: true,
                          type: "button",
                          className: "ui-rstrc__x",
                          "aria-label": `Remove “${chip.text.slice(0, 60)}”`,
                          onClick: () => props.onRemoveSteer?.(chip.id),
                        },
                        { default: () => [Icon({ d: ICONS.close, size: 12 })] },
                      )
                    : null,
                ]),
              ),
              props.steer.length > 3
                ? h("li", {}, [
                    h(
                      Button,
                      {
                        unstyled: true,
                        type: "button",
                        className: "ui-rstrc__more",
                        "aria-expanded": showAllSteer.value,
                        onClick: () => {
                          showAllSteer.value = !showAllSteer.value;
                        },
                      },
                      {
                        default: () => [
                          showAllSteer.value ? "Show less" : `+ ${props.steer.length - 3} more`,
                        ],
                      },
                    ),
                  ])
                : null,
            ])
          : null;

      const footerNodes: Array<VNode | null> = [];
      if (busy.value) {
        footerNodes.push(
          h(
            Button,
            {
              unstyled: true,
              type: "button",
              className: "ui-rstrc__btn",
              onClick: () => props.onStop?.(),
            },
            {
              default: () => [
                Icon({ d: ICONS.stop, size: 14 }),
                "Stop",
                props.escToStop ? h("kbd", { class: "ui-rstrc__kbd" }, ["Esc"]) : null,
              ],
            },
          ),
        );
      }
      if (props.status === "stopped") {
        footerNodes.push(
          h(
            Button,
            {
              unstyled: true,
              type: "button",
              className: "ui-rstrc__btn ui-rstrc__btn--primary",
              onClick: () => props.onContinue?.(),
            },
            { default: () => [Icon({ d: ICONS.play, size: 14 }), "Continue"] },
          ),
          h(
            Button,
            {
              unstyled: true,
              type: "button",
              className: "ui-rstrc__btn",
              onClick: dismiss,
            },
            { default: () => [Icon({ d: ICONS.close, size: 14 }), "Dismiss"] },
          ),
        );
      }
      if (props.status === "failed") {
        footerNodes.push(
          h("span", { class: "ui-rstrc__badge", "data-tone": "red" }, [
            Icon({ d: ICONS.alert, size: 12 }),
            "Failed",
          ]),
          h(
            Button,
            {
              unstyled: true,
              type: "button",
              className: "ui-rstrc__btn ui-rstrc__btn--primary",
              onClick: () => props.onRetry?.(),
            },
            { default: () => [Icon({ d: ICONS.retry, size: 14 }), "Retry"] },
          ),
        );
      }
      if (props.status === "done") {
        footerNodes.push(
          h(
            Button,
            {
              unstyled: true,
              type: "button",
              className: "ui-rstrc__icon",
              "aria-label": copied.value ? "Copied" : "Copy answer",
              title: copied.value ? "Copied" : "Copy",
              "data-done": copied.value ? "true" : undefined,
              onClick: copy,
            },
            { default: () => [Icon({ d: copied.value ? ICONS.check : ICONS.copy })] },
          ),
        );
        if (props.onRegenerate) {
          footerNodes.push(
            h(
              Button,
              {
                unstyled: true,
                type: "button",
                className: "ui-rstrc__icon",
                "aria-label": "Regenerate answer",
                title: "Regenerate",
                onClick: () => props.onRegenerate?.(),
              },
              { default: () => [Icon({ d: ICONS.retry })] },
            ),
          );
        }
        if (props.meta && (props.meta.ms !== undefined || props.meta.tokens !== undefined)) {
          footerNodes.push(
            h("span", { class: "ui-rstrc__meta" }, [
              [
                props.meta.ms !== undefined && Number.isFinite(props.meta.ms)
                  ? duration(Math.max(0, props.meta.ms))
                  : null,
                props.meta.tokens !== undefined && Number.isFinite(props.meta.tokens)
                  ? tokens(Math.max(0, props.meta.tokens))
                  : null,
              ]
                .filter(Boolean)
                .join(" · "),
            ]),
          );
        }
      }

      return h(
        "article",
        {
          ...rest,
          class: cn("ui-rstrc", props.className, attrClass as string | undefined),
          "data-status": props.status,
          "data-leaving": leaving.value || undefined,
          "aria-label": `${props.agent.name || "Assistant"} answer`,
          "aria-busy": busy.value || undefined,
        },
        [
          chipNodes,
          h("header", { class: "ui-rstrc__head" }, [
            h(PixelMark, {
              id: props.agent.id || props.agent.name || "assistant",
              color: props.agent.color,
              busy: busy.value,
            }),
            h("span", { class: "ui-rstrc__name", title: props.agent.name, dir: "auto" }, [
              props.agent.name || "Assistant",
            ]),
            h("span", { class: "ui-rstrc__state" }, [busy.value ? "Writing" : ""]),
          ]),
          h("div", { class: "ui-rstrc__body" }, [
            total.value === 0
              ? h("p", { class: "ui-rstrc__p ui-rstrc__p--empty" }, [
                  h("span", { class: "ui-rstrc__wait" }, [
                    busy.value ? "Thinking" : "No answer yet",
                  ]),
                  caret,
                ])
              : groupNodes,
            props.status === "failed"
              ? h("p", { class: "ui-rstrc__fail", dir: "auto" }, [
                  props.error || "Something went wrong",
                ])
              : null,
            props.status === "stopped"
              ? h("div", { class: "ui-rstrc__cut", "aria-hidden": "true" }, [
                  h("span", {}, ["Stopped"]),
                ])
              : null,
          ]),
          h("footer", { class: "ui-rstrc__foot" }, footerNodes),
          h(
            "span",
            { class: "ui-rstrc__sr", "aria-live": "polite" },
            announcement.value ? [announcement.value] : [],
          ),
          h("span", { class: "ui-rstrc__sr", role: "status" }, [statusLine.value]),
        ],
      );
    };
  },
});
