import {
  computed,
  defineComponent,
  h,
  onMounted,
  shallowRef,
  useId,
  watch,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/ai-answer/ai-answer.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export interface AnswerSource {
  name: string;
  title: string;
  href?: string;
  /** A rendered favicon; hidden when it fails to load */
  icon?: VNode | string | number | null;
  /** Shown in the single-source popover */
  snippet?: string;
}

export type AnswerBlock = { kind: "p"; tokens: Token[] } | { kind: "ul"; items: Token[][] };

export interface AiAnswerProps {
  question?: string;
  sources: AnswerSource[];
  /** Markdown: **bold** spans and [1], [2, 3] citations */
  answer: string;
  streaming?: boolean;
  /** Set false to show the finished answer without the typing */
  animate?: boolean;
  /** Words per second while typing */
  speed?: number;
  followUps?: string[];
  onFollowUp?: (question: string) => void;
  onRegenerate?: () => void;
  onStop?: () => void;
  onFeedback?: (kind: "up" | "down", reason?: string) => void;
  feedbackReasons?: string[];
  onCopy?: (text: string) => void;
  framed?: boolean;
  className?: string;
}

interface CiteToken {
  i: number;
  kind: "cite";
  ids: number[];
}

interface WordToken {
  i: number;
  kind: "word";
  text: string;
  bold?: boolean;
}

type ParsedToken = WordToken | CiteToken;

export type Token = ParsedToken;

/** Parses **bold** words and [1], [2, 3] citations into a stream of indexed tokens.
    Token indices share one counter across the whole answer; merging stays per line. */
function makeTokenizer(): (line: string) => ParsedToken[] {
  let index = 0;
  return (line: string): ParsedToken[] => {
    const tokens: ParsedToken[] = [];
    const emit = (text: string): void => {
      const bold = text.startsWith("**");
      const parts = (bold ? text.slice(2, -2) : text).match(/\S+\s*|\s+/g) ?? [];
      for (const part of parts) {
        const last = tokens[tokens.length - 1];
        if (!part.trim()) {
          if (last?.kind === "word") last.text += part;
          continue;
        }
        tokens.push({ i: index++, kind: "word", text: part, bold });
      }
    };
    for (const piece of line.split(/(\*\*[^*]+\*\*|\[\d+(?:\s*,\s*\d+)*\])/)) {
      if (!piece) continue;
      const cite = piece.match(/^\[([\d,\s]+)\]$/);
      if (cite) {
        const ids = cite[1]!
          .split(",")
          .map((entry) => Number(entry) - 1)
          .filter((entry) => entry >= 0);
        if (!ids.length) continue;
        const last = tokens[tokens.length - 1];
        if (last?.kind === "cite") last.ids = [...new Set([...last.ids, ...ids])];
        else tokens.push({ i: index++, kind: "cite", ids });
        continue;
      }
      emit(piece);
    }
    return tokens;
  };
}

/** Markdown → the plain text Copy writes, with a numbered source list. */
export function answerToPlainText(answer: string, sources: AnswerSource[]): string {
  const stripped = answer
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(
      /\s*\[(\d+(?:\s*,\s*\d+)*)\]/g,
      (_match, ids: string) => ` [${ids.replace(/\s/g, "")}]`,
    )
    .trim();
  if (!sources.length) return stripped;
  return `${stripped}\n\nSources:\n${sources
    .map((source, at) => `[${at + 1}] ${source.title}${source.href ? ` – ${source.href}` : ""}`)
    .join("\n")}`;
}

function parseBlocks(answer: string): { blocks: AnswerBlock[]; total: number } {
  const blocks: AnswerBlock[] = [];
  const tokenize = makeTokenizer();
  for (const paragraph of answer.split(/\n\s*\n/)) {
    const lines = paragraph.split("\n").filter((line) => line.trim());
    if (!lines.length) continue;
    if (lines.every((line) => /^\s*[-*]\s/.test(line))) {
      blocks.push({
        kind: "ul",
        items: lines.map((line) => tokenize(line.replace(/^\s*[-*]\s/, ""))),
      });
    } else {
      const tokens = tokenize(lines.join(" "));
      blocks.push({ kind: "p", tokens });
    }
  }
  const total = blocks.reduce(
    (sum, block) => sum + (block.kind === "p" ? block.tokens : block.items.flat()).length,
    0,
  );
  return { blocks, total };
}

function Glyph(d: string, solid?: boolean, className?: string): VNode {
  return h(
    "svg",
    {
      viewBox: "0 0 16 16",
      class: cn("ui-ansc__glyph", className),
      "data-solid": solid || undefined,
      "aria-hidden": "true",
    },
    [h("path", { d })],
  );
}

const ICONS = {
  copy: "M5.5 2A1.5 1.5 0 0 0 4 3.5V4h5A3 3 0 0 1 12 7v5h.5a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 12.5 2h-7ZM3.5 5A1.5 1.5 0 0 0 2 6.5v6A1.5 1.5 0 0 0 3.5 14H9a1.5 1.5 0 0 0 1.5-1.5v-6A1.5 1.5 0 0 0 9 5H3.5Z",
  check:
    "M1.5 8a6.5 6.5 0 1 1 13 0 6.5 6.5 0 0 1-13 0Zm8.9-1.2a.5.5 0 0 0-.8-.6L7.44 9.23 6.35 8.15a.5.5 0 1 0-.7.7l1.5 1.5a.5.5 0 0 0 .76-.06l2.5-3.5Z",
  redo: "M13 8a5 5 0 1 1-1.46-3.54M13 2.5v2.5h-2.5",
  thumb:
    "M4.5 7v6.5H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h1.5Zm1 6.5h5.95a1.5 1.5 0 0 0 1.47-1.2l.86-4.3A1.5 1.5 0 0 0 12.31 6.2H9.5l.42-2.08A1.4 1.4 0 0 0 7.3 3.1L5.5 6.8v6.7Z",
  chevron:
    "M10.85 7.65a.5.5 0 0 1 0 .7L7.2 12a.5.5 0 0 1-.7-.7L9.79 8 6.5 4.7a.5.5 0 1 1 .7-.7l3.65 3.65Z",
};

/** The sparkle mark in front of the phase label. */
function Mark(): VNode {
  return h("svg", { viewBox: "0 0 16 16", class: "ui-ansc__mark", "aria-hidden": "true" }, [
    h("path", {
      class: "ui-ansc__mark-big",
      d: "M6.5 2.2c.2 0 .36.14.4.33.53 2.6 1.4 3.48 4 4.02a.4.4 0 0 1 0 .79c-2.6.53-3.47 1.4-4 4a.4.4 0 0 1-.8 0c-.53-2.6-1.4-3.47-4-4a.4.4 0 0 1 0-.79c2.6-.54 3.47-1.42 4-4.02a.4.4 0 0 1 .4-.33Z",
    }),
    h("path", {
      class: "ui-ansc__mark-small",
      d: "M12 9.6c.12 0 .22.08.25.2.28 1.3.72 1.75 2.03 2.03a.25.25 0 0 1 0 .49c-1.31.28-1.75.72-2.03 2.03a.25.25 0 0 1-.5 0c-.28-1.31-.72-1.75-2.03-2.03a.25.25 0 0 1 0-.49c1.31-.28 1.75-.73 2.03-2.03a.25.25 0 0 1 .25-.2Z",
    }),
  ]);
}

const READING_MS = 700;
const STAGGER = 90;
const SHOWN_SOURCES = 3;
const numberFormat = new Intl.NumberFormat("en");

function secondsLabel(value: number): string {
  if (value < 60) return `${value}s`;
  const seconds = Math.round(value);
  if (seconds < 3600)
    return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, "0")}s`;
  return `${Math.floor(seconds / 3600)}h ${String(Math.floor((seconds % 3600) / 60)).padStart(2, "0")}m`;
}

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function hideFavicon(event: Event): void {
  (event.currentTarget as HTMLElement).hidden = true;
}

type Phase = "reading" | "writing" | "done" | "stopped";

interface DrawerState {
  ids: number[];
  left: number;
  top: number;
  width: number;
}

interface ChipApi {
  open: (ids: number[], anchor: HTMLElement) => void;
  close: () => void;
  toggle: (ids: number[], anchor: HTMLElement) => void;
  dismiss: () => void;
}

interface BlockPieceProps {
  block: AnswerBlock;
  shown: number;
  caret: boolean;
  lit: string;
  drawerIds: number[] | null;
  drawerId: string;
  sources: AnswerSource[];
  chip: ChipApi;
}

function blockRange(block: AnswerBlock): [number, number] {
  const tokens = block.kind === "p" ? block.tokens : block.items.flat();
  return tokens.length
    ? [tokens[0]!.i, tokens[tokens.length - 1]!.i + 1]
    : [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
}

export const AiAnswer = defineComponent({
  name: "AiAnswer",
  inheritAttrs: false,
  props: {
    question: { type: String, default: undefined },
    sources: { type: Array as PropType<AnswerSource[]>, required: true },
    answer: { type: String, required: true },
    streaming: { type: Boolean, default: false },
    animate: { type: Boolean, default: true },
    speed: { type: Number, default: 38 },
    followUps: { type: Array as PropType<string[]>, default: () => [] },
    onFollowUp: { type: Function as PropType<(question: string) => void>, default: undefined },
    onRegenerate: { type: Function as PropType<() => void>, default: undefined },
    onStop: { type: Function as PropType<() => void>, default: undefined },
    onFeedback: {
      type: Function as PropType<(kind: "up" | "down", reason?: string) => void>,
      default: undefined,
    },
    feedbackReasons: {
      type: Array as PropType<string[]>,
      default: () => ["Not accurate", "Wrong source", "Too long", "Out of date"],
    },
    onCopy: { type: Function as PropType<(text: string) => void>, default: undefined },
    framed: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const parsed = computed(() => parseBlocks(props.answer));
    const round = shallowRef(0);
    const phase = shallowRef<Phase>("reading");
    const shown = shallowRef(0);
    const seconds = shallowRef(0);
    const vote = shallowRef<"up" | "down" | null>(null);
    const thanks = shallowRef<string | null>(null);
    const copied = shallowRef(false);
    const drawer = shallowRef<DrawerState | null>(null);
    const hovered = shallowRef<number[] | null>(null);
    const rootRef = shallowRef<HTMLDivElement | null>(null);
    const bodyRef = shallowRef<HTMLDivElement | null>(null);
    const innerRef = shallowRef<HTMLDivElement | null>(null);
    let shownRef = 0;
    let startedAt = 0;
    let lastAnswer = props.answer;
    let drawerTimer: ReturnType<typeof setTimeout> | undefined;
    const id = useId();

    const settled = computed(() => phase.value === "done" || phase.value === "stopped");
    const frozen = computed(() => !props.animate || reducedMotion());
    const pace = computed(() =>
      Number.isFinite(props.speed) && props.speed > 0 ? props.speed : 38,
    );

    // A rewritten answer restarts the whole stream.
    watch(
      () => props.answer,
      (answer) => {
        if (!answer.startsWith(lastAnswer)) round.value += 1;
        lastAnswer = answer;
      },
    );

    watch(
      round,
      () => {
        startedAt = performance.now();
        shownRef = 0;
        shown.value = 0;
        vote.value = null;
        thanks.value = null;
        copied.value = false;
        drawer.value = null;
        if (frozen.value) {
          shownRef = Number.POSITIVE_INFINITY;
          phase.value = "writing";
          return undefined;
        }
        phase.value = "reading";
        const timer = setTimeout(
          () => {
            phase.value = "writing";
          },
          props.sources.length ? READING_MS + Math.min(props.sources.length, 4) * STAGGER : 0,
        );
        return () => clearTimeout(timer);
      },
      { immediate: true, flush: "post" },
    );

    watch(
      [() => phase.value, () => parsed.value.total, () => props.streaming, () => pace.value],
      () => {
        if (phase.value !== "writing") return undefined;
        let frame = 0;
        let now = performance.now();
        const tick = (time: number): void => {
          shownRef = Math.min(parsed.value.total, shownRef + ((time - now) / 1000) * pace.value);
          now = time;
          shown.value = Math.floor(shownRef);
          if (shownRef >= parsed.value.total && !props.streaming) {
            seconds.value = Math.max(0.1, Math.round((performance.now() - startedAt) / 100) / 10);
            phase.value = "done";
            return;
          }
          frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
      },
      { immediate: true, flush: "post" },
    );

    onMounted(() => {
      const body = bodyRef.value;
      const inner = innerRef.value;
      if (!body || !inner) return;
      const sync = (): void => {
        body.style.height = `${inner.offsetHeight}px`;
      };
      sync();
      const observer = new ResizeObserver(sync);
      observer.observe(inner);
    });

    watch(
      copied,
      (live) => {
        if (!live) return;
        const timer = setTimeout(() => {
          copied.value = false;
        }, 1800);
        return () => clearTimeout(timer);
      },
      { flush: "post" },
    );

    const openDrawer = (ids: number[], anchor: HTMLElement): void => {
      clearTimeout(drawerTimer);
      const root = rootRef.value;
      if (!root) return;
      const rootRect = root.getBoundingClientRect();
      const rect = anchor.getBoundingClientRect();
      const width = Math.min(300, rootRect.width - 16);
      const left = Math.max(
        8,
        Math.min(
          rootRect.width - width - 8,
          rect.left - rootRect.left + rect.width / 2 - width / 2,
        ),
      );
      drawer.value = { ids, left, top: rect.bottom - rootRect.top + 6, width };
    };
    const closeDrawer = (): void => {
      clearTimeout(drawerTimer);
      drawerTimer = setTimeout(() => {
        drawer.value = null;
      }, 140);
    };
    const chip: ChipApi = {
      open: (ids, anchor) => openDrawer(ids, anchor),
      close: () => closeDrawer(),
      toggle: (ids, anchor) => {
        // Mirrors React's closed-over first-render drawer value (always null).
        const first: DrawerState | null = null;
        if ((first as DrawerState | null)?.ids === ids) drawer.value = null;
        else openDrawer(ids, anchor);
      },
      dismiss: () => {
        drawer.value = null;
      },
    };

    const litSet = computed(() => new Set(drawer.value ? drawer.value.ids : (hovered.value ?? [])));
    const lit = computed(() => [...litSet.value].sort((a, b) => a - b).join(","));
    const wideLit = computed(() => [...litSet.value].some((entry) => entry >= SHOWN_SOURCES));
    const narrowLit = computed(() => [...litSet.value].some((entry) => entry >= 2));

    const copy = (): void => {
      const text = answerToPlainText(props.answer, props.sources);
      navigator.clipboard?.writeText(text).catch(() => {});
      copied.value = true;
      props.onCopy?.(text);
    };
    const stop = (): void => {
      seconds.value = Math.max(0.1, Math.round((performance.now() - startedAt) / 100) / 10);
      phase.value = "stopped";
      props.onStop?.();
    };
    const regenerate = (): void => {
      round.value += 1;
      props.onRegenerate?.();
    };
    const voteOn = (kind: "up" | "down"): void => {
      const next = vote.value === kind ? null : kind;
      vote.value = next;
      thanks.value = null;
      if (next === "up") props.onFeedback?.("up");
    };

    const restAt = (element: HTMLElement, count: number): number[] => {
      const visibleCount =
        Number(getComputedStyle(element).getPropertyValue("--ui-ansc-shown")) || SHOWN_SOURCES;
      return Array.from(
        { length: Math.max(0, count - visibleCount) },
        (_, at) => visibleCount + at,
      );
    };

    const renderTokens = (
      tokens: ParsedToken[],
      blockShown: number,
      caret: boolean,
      litValue: string,
      drawerIds: number[] | null,
    ): (VNode | null)[] => {
      const litIds = new Set(litValue ? litValue.split(",").map(Number) : []);
      return tokens.map((token) => {
        if (token.i >= blockShown) return null;
        const caretHere =
          caret && token.i === blockShown - 1
            ? h("span", { class: "ui-ansc__caret", "aria-hidden": "true" })
            : null;
        if (token.kind === "word") {
          return h(
            "span",
            {
              class: "ui-ansc__w",
              "data-bold": token.bold || undefined,
              key: token.i,
            },
            [token.text, caretHere],
          );
        }
        const first = props.sources[token.ids[0]!]!;
        const label = token.ids.map((sourceId) => props.sources[sourceId]!.title).join(", ");
        const cite = h(
          Button,
          {
            unstyled: true,
            type: "button",
            className: "ui-ansc__cite",
            title: label,
            "data-lit": token.ids.some((sourceId) => litIds.has(sourceId)) || undefined,
            "aria-label": `Source: ${label}`,
            "aria-describedby": drawerIds === token.ids ? id : undefined,
            onMouseenter: (event: MouseEvent) => {
              chip.open(token.ids, event.currentTarget as HTMLElement);
            },
            onMouseleave: chip.close,
            onFocus: (event: FocusEvent) => {
              chip.open(token.ids, event.currentTarget as HTMLElement);
            },
            onBlur: chip.close,
            onClick: (event: MouseEvent) => {
              chip.toggle(token.ids, event.currentTarget as HTMLElement);
            },
            onKeydown: (event: KeyboardEvent) => {
              if (event.key === "Escape") chip.dismiss();
            },
          },
          {
            default: () => [
              h("span", { class: "ui-ansc__cite-name" }, first.name),
              token.ids.length > 1
                ? h("span", { class: "ui-ansc__more" }, `+${token.ids.length - 1}`)
                : null,
            ],
          },
        );
        return h("span", { class: "ui-ansc__w", key: token.i }, [cite, caretHere]);
      });
    };

    const blockPiece = (
      block: AnswerBlock,
      blockShown: number,
      caret: boolean,
      litValue: string,
      drawerIds: number[] | null,
      key: string,
    ): VNode => {
      if (block.kind === "p") {
        return h(
          "p",
          { dir: "auto", key },
          renderTokens(block.tokens, blockShown, caret, litValue, drawerIds),
        );
      }
      return h(
        "ul",
        { key },
        block.items.map((tokens, at) =>
          tokens[0] && tokens[0].i < blockShown
            ? h(
                "li",
                { dir: "auto", key: at },
                renderTokens(tokens, blockShown, caret, litValue, drawerIds),
              )
            : null,
        ),
      );
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const currentPhase = phase.value;
      const shownValue = shown.value;
      const statusValue = copied.value
        ? "Copied"
        : vote.value === "up" || thanks.value
          ? "Thanks for the feedback"
          : vote.value === "down"
            ? "What went wrong?"
            : currentPhase === "stopped"
              ? "Stopped"
              : `Answered in ${secondsLabel(seconds.value)}`;
      const label =
        currentPhase === "reading"
          ? `Reading ${numberFormat.format(props.sources.length)} ${props.sources.length === 1 ? "source" : "sources"}`
          : currentPhase === "writing"
            ? "Writing"
            : "Answer";

      const drawerValue = drawer.value;
      const litValue = lit.value;

      return h(
        "div",
        {
          ...rest,
          ref: rootRef,
          class: cn("ui-ansc", props.className, attrClass as string | undefined),
          "data-phase": currentPhase,
          "data-framed": props.framed || undefined,
          onMouseleave: () => {
            hovered.value = null;
          },
        },
        [
          h("div", { class: "ui-ansc__card" }, [
            h("div", { ref: bodyRef, class: "ui-ansc__body" }, [
              h("div", { ref: innerRef, class: "ui-ansc__inner" }, [
                props.question
                  ? h("h3", { class: "ui-ansc__question", dir: "auto" }, props.question)
                  : null,
                props.sources.length > 0
                  ? h(
                      "div",
                      {
                        class: "ui-ansc__sources",
                        "aria-label": "Sources",
                        role: "list",
                        "data-more": props.sources.length > SHOWN_SOURCES || undefined,
                        "data-more-narrow": props.sources.length > 2 || undefined,
                        key: `s${round.value}`,
                      },
                      [
                        ...props.sources.slice(0, SHOWN_SOURCES).map((source, at) => {
                          const content = [
                            h("span", { class: "ui-ansc__site" }, [
                              source.icon
                                ? h(
                                    "span",
                                    { class: "ui-ansc__favicon", onErrorCapture: hideFavicon },
                                    [source.icon],
                                  )
                                : null,
                              h(
                                "span",
                                { class: "ui-ansc__site-name", title: source.name },
                                source.name,
                              ),
                              h("span", { class: "ui-ansc__num" }, at + 1),
                            ]),
                            h(
                              "span",
                              { class: "ui-ansc__title", dir: "auto", title: source.title },
                              source.title,
                            ),
                          ];
                          const sourceProps = {
                            class: "ui-ansc__source",
                            "data-lit": litSet.value.has(at) || undefined,
                            style: {
                              animationDelay: frozen.value ? "0ms" : `${120 + at * STAGGER}ms`,
                            },
                            onMouseenter: () => {
                              hovered.value = [at];
                            },
                            onMouseleave: () => {
                              hovered.value = null;
                            },
                          };
                          return h(
                            "div",
                            { role: "listitem", class: "ui-ansc__source-wrap", key: at },
                            [
                              source.href
                                ? h(
                                    "a",
                                    {
                                      ...sourceProps,
                                      href: source.href,
                                      target: "_blank",
                                      rel: "noreferrer",
                                    },
                                    content,
                                  )
                                : h("div", sourceProps, content),
                            ],
                          );
                        }),
                        props.sources.length > 2
                          ? h(
                              "div",
                              {
                                role: "listitem",
                                class: "ui-ansc__source-wrap ui-ansc__rest-wrap",
                              },
                              [
                                h(
                                  "div",
                                  {
                                    class: "ui-ansc__source ui-ansc__rest",
                                    "data-lit": wideLit.value || undefined,
                                    "data-lit-narrow": narrowLit.value || undefined,
                                    style: { animationDelay: frozen.value ? "0ms" : "390ms" },
                                    onMouseenter: (event: MouseEvent) => {
                                      hovered.value = restAt(
                                        event.currentTarget as HTMLElement,
                                        props.sources.length,
                                      );
                                    },
                                    onMouseleave: () => {
                                      hovered.value = null;
                                    },
                                  },
                                  [
                                    h("span", { class: "ui-ansc__rest-count" }, [
                                      h(
                                        "span",
                                        { "data-wide": "" },
                                        `+${numberFormat.format(props.sources.length - SHOWN_SOURCES)}`,
                                      ),
                                      h(
                                        "span",
                                        { "data-narrow": "" },
                                        `+${numberFormat.format(props.sources.length - SHOWN_SOURCES + 1)}`,
                                      ),
                                    ]),
                                    h("span", { class: "ui-ansc__rest-label" }, "more"),
                                  ],
                                ),
                              ],
                            )
                          : null,
                      ],
                    )
                  : null,
                h("div", { class: "ui-ansc__label" }, [
                  Mark(),
                  h(
                    "span",
                    {
                      class: settled.value
                        ? "ui-ansc__label-text"
                        : "ui-ansc__label-text ui-ansc__shimmer",
                      "data-text": label,
                      key: label,
                    },
                    label,
                  ),
                ]),
                h("div", { class: "ui-ansc__answer", "aria-busy": !settled.value }, [
                  currentPhase === "writing" && shownValue === 0
                    ? h("p", null, [h("span", { class: "ui-ansc__caret", "aria-hidden": "true" })])
                    : null,
                  currentPhase === "stopped" && shownValue === 0
                    ? h("p", { class: "ui-ansc__empty" }, "Stopped before answering.")
                    : null,
                  ...parsed.value.blocks.map((block, at) => {
                    const [from, to] = blockRange(block);
                    if (from >= shownValue) return null;
                    return blockPiece(
                      block,
                      Math.min(shownValue, to),
                      currentPhase === "writing" && shownValue <= to,
                      litValue,
                      drawerValue?.ids ?? null,
                      `${round.value}-${at}`,
                    );
                  }),
                ]),
                currentPhase === "done" && props.followUps.length > 0
                  ? h("div", { class: "ui-ansc__follow" }, [
                      h("span", { class: "ui-ansc__follow-label" }, "Related"),
                      ...props.followUps.map((entry, at) =>
                        h(
                          Button,
                          {
                            unstyled: true,
                            type: "button",
                            className: "ui-ansc__follow-item",
                            style: { animationDelay: `${frozen.value ? 0 : 80 + at * 60}ms` },
                            onClick: () => props.onFollowUp?.(entry),
                            key: at,
                          },
                          {
                            default: () => [
                              h("span", { dir: "auto" }, entry),
                              Glyph(ICONS.chevron, true),
                            ],
                          },
                        ),
                      ),
                    ])
                  : null,
              ]),
            ]),
            h("div", { class: "ui-ansc__foot" }, [
              settled.value
                ? h("div", { class: "ui-ansc__actions", key: "actions" }, [
                    h(
                      Button,
                      {
                        unstyled: true,
                        type: "button",
                        className: "ui-ansc__action",
                        "aria-label": copied.value ? "Copied" : "Copy answer",
                        onClick: copy,
                        key: "copy",
                      },
                      {
                        default: () => [
                          Glyph(
                            copied.value ? ICONS.check : ICONS.copy,
                            true,
                            copied.value ? "ui-ansc__ok" : undefined,
                          ),
                        ],
                      },
                    ),
                    h(
                      Button,
                      {
                        unstyled: true,
                        type: "button",
                        className: "ui-ansc__action ui-ansc__redo",
                        "aria-label": "Regenerate",
                        onClick: regenerate,
                        key: "redo",
                      },
                      { default: () => [Glyph(ICONS.redo)] },
                    ),
                    h(
                      Button,
                      {
                        unstyled: true,
                        type: "button",
                        className: "ui-ansc__action",
                        "aria-label": "Good answer",
                        "aria-pressed": vote.value === "up",
                        onClick: () => voteOn("up"),
                        key: "up",
                      },
                      { default: () => [Glyph(ICONS.thumb, true)] },
                    ),
                    h(
                      Button,
                      {
                        unstyled: true,
                        type: "button",
                        className: "ui-ansc__action ui-ansc__down",
                        "aria-label": "Bad answer",
                        "aria-pressed": vote.value === "down",
                        onClick: () => voteOn("down"),
                        key: "down",
                      },
                      { default: () => [Glyph(ICONS.thumb, true)] },
                    ),
                  ])
                : h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-ansc__stop",
                      onClick: stop,
                      key: "stop",
                    },
                    {
                      default: () => [
                        h("span", { class: "ui-ansc__stop-icon", "aria-hidden": "true" }),
                        "Stop",
                      ],
                    },
                  ),
              settled.value
                ? h(
                    "span",
                    {
                      class: "ui-ansc__status",
                      "aria-live": "polite",
                      title: statusValue,
                      key: statusValue,
                    },
                    statusValue.startsWith("Answered in ")
                      ? [
                          h("span", { class: "ui-ansc__status-lead" }, "Answered in "),
                          statusValue.slice(12),
                        ]
                      : statusValue,
                  )
                : null,
            ]),
            h(
              "div",
              {
                class: "ui-ansc__reasons",
                "data-open": vote.value === "down" && !thanks.value ? "" : undefined,
              },
              [
                h("div", null, [
                  ...props.feedbackReasons.map((reason, at) =>
                    h(
                      Button,
                      {
                        unstyled: true,
                        dir: "auto",
                        type: "button",
                        tabindex: vote.value === "down" && !thanks.value ? 0 : -1,
                        onClick: () => {
                          thanks.value = reason;
                          props.onFeedback?.("down", reason);
                        },
                        key: at,
                      },
                      { default: () => reason },
                    ),
                  ),
                ]),
              ],
            ),
          ]),
          drawerValue
            ? h(
                "div",
                {
                  id,
                  role: "tooltip",
                  class: "ui-ansc__pop",
                  style: {
                    left: `${drawerValue.left}px`,
                    top: `${drawerValue.top}px`,
                    width: `${drawerValue.width}px`,
                  },
                  onMouseenter: () => clearTimeout(drawerTimer),
                  onMouseleave: closeDrawer,
                },
                drawerValue.ids.map((entry) => {
                  const source = props.sources[entry];
                  if (!source) return null;
                  return h(
                    "a",
                    {
                      class: "ui-ansc__pop-item",
                      href: source.href,
                      target: "_blank",
                      rel: "noreferrer",
                      tabindex: -1,
                      key: entry,
                    },
                    [
                      h("span", { class: "ui-ansc__site" }, [
                        source.icon
                          ? h("span", { class: "ui-ansc__favicon", onErrorCapture: hideFavicon }, [
                              source.icon,
                            ])
                          : null,
                        h(
                          "span",
                          { class: "ui-ansc__site-name" },
                          source.href
                            ? source.href.replace(/^https?:\/\/(www\.)?/, "").split("/")[0]!
                            : source.name,
                        ),
                        h("span", { class: "ui-ansc__num" }, entry + 1),
                      ]),
                      h("span", { class: "ui-ansc__pop-title", dir: "auto" }, source.title),
                      source.snippet && drawerValue.ids.length === 1
                        ? h("span", { class: "ui-ansc__snippet", dir: "auto" }, source.snippet)
                        : null,
                    ],
                  );
                }),
              )
            : null,
        ],
      );
    };
  },
});
