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
import "@danzatsu/agent-ui-core/css/decision-card/decision-card.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Input } from "@danzatsu/agent-ui-vue/input";

export type DecisionKind = "decision" | "pick" | "approval";

export interface DecisionOption {
  id: string;
  title: string;
  summary?: string;
  recommended?: boolean;
  preview?: VNode | string | number | null;
  blocks?: string[];
}

export interface DecisionFact {
  label: string;
  value: string;
}

export interface Decision {
  id: string;
  question: string;
  task?: string;
  kind?: DecisionKind;
  options?: DecisionOption[];
  facts?: DecisionFact[];
}

export type DecisionAnswer = { option: DecisionOption } | { text: string } | "approve" | "decline";

export interface DecisionCardLabels {
  attention: string;
  later: string;
  show: string;
  recommended: string;
  approve: string;
  decline: string;
  own: string;
  send?: string;
  answered: string;
  allDone: string;
  waiting: (count: number) => string;
  of: (index: number, count: number) => string;
}

export interface DecisionCardProps {
  decisions: Decision[];
  onDecide?: (id: string, answer: DecisionAnswer) => void;
  onLater?: (id: string) => void;
  defaultFolded?: boolean;
  reveal?: number;
  labels?: Partial<DecisionCardLabels>;
  className?: string;
}

const DEFAULT_LABELS: Required<DecisionCardLabels> = {
  attention: "Needs you",
  later: "Later",
  show: "Show",
  recommended: "Recommended",
  approve: "Approve",
  decline: "Decline",
  own: "Something else…",
  send: "Send",
  answered: "Answered",
  allDone: "Nothing else waits",
  waiting: (count) =>
    count === 1 ? "1 decision waiting" : `${count.toLocaleString("en-US")} decisions waiting`,
  of: (index, count) => `${index} of ${count}`,
};

interface Row {
  id: string;
  title: string;
  summary?: string;
  recommended?: boolean;
  preview?: VNode | string | number | null;
  blocks?: string[];
  answer: DecisionAnswer;
}

function rowsFor(decision: Decision, labels: Required<DecisionCardLabels>): Row[] {
  if (decision.kind === "approval") {
    return [
      { id: "approve", title: labels.approve, answer: "approve" },
      { id: "decline", title: labels.decline, answer: "decline" },
    ];
  }
  return (decision.options ?? []).slice(0, 5).map((option) => ({
    id: option.id,
    title: option.title,
    summary: option.summary,
    recommended: option.recommended,
    preview: option.preview,
    blocks: option.blocks,
    answer: { option },
  }));
}

const WIRE_WIDTH = 60;
const WIRE_HEIGHT = 40;
const WIRE_PAD = 4;
const WIRE_GAP = 2;

/** Grey page wireframe: one bar per block, drawn from the block count, never from a capture. */
function Wire(blocks: string[]) {
  const count = Math.max(1, blocks.length);
  const inner = WIRE_HEIGHT - WIRE_PAD * 2;
  const barHeight = Math.min(7, Math.max(2, (inner - WIRE_GAP * (count - 1)) / count));
  const step = count > 1 ? (inner - barHeight) / (count - 1) : 0;
  const tones = ["ink", "mid", "soft"];
  const bars = Array.from({ length: count }, (_, position) => {
    const width =
      (WIRE_WIDTH - WIRE_PAD * 2) * (position === 0 ? 1 : position % 2 === 1 ? 0.72 : 0.88);
    return h("rect", {
      key: `${position}:${blocks[position] ?? "block"}`,
      "data-tone": tones[Math.min(position, tones.length - 1)],
      x: WIRE_PAD,
      y: WIRE_PAD + position * step,
      width,
      height: barHeight,
      rx: "1.5",
    });
  });
  return h(
    "svg",
    {
      class: "ui-dcc__wire",
      viewBox: `0 0 ${WIRE_WIDTH} ${WIRE_HEIGHT}`,
      preserveAspectRatio: "none",
      fill: "none",
      "aria-hidden": "true",
    },
    [
      h("rect", {
        class: "ui-dcc__wire-page",
        x: "0.5",
        y: "0.5",
        width: WIRE_WIDTH - 1,
        height: WIRE_HEIGHT - 1,
        rx: "3",
      }),
      ...bars,
    ],
  );
}

const unwrapElement = (value: unknown): HTMLElement | null => {
  if (!value) return null;
  const candidate = value as { $el?: unknown };
  const element = (candidate.$el ?? value) as HTMLElement | undefined;
  return element && typeof (element as HTMLElement).nodeType === "number" ? element : null;
};

export const DecisionCard = defineComponent({
  name: "DecisionCard",
  inheritAttrs: false,
  props: {
    decisions: { type: Array as PropType<Decision[]>, required: true },
    onDecide: {
      type: Function as PropType<(id: string, answer: DecisionAnswer) => void>,
      default: undefined,
    },
    onLater: { type: Function as PropType<(id: string) => void>, default: undefined },
    defaultFolded: { type: Boolean, default: false },
    reveal: { type: Number, default: undefined },
    labels: { type: Object as PropType<Partial<DecisionCardLabels>>, default: undefined },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const text = computed<Required<DecisionCardLabels>>(() => ({
      ...DEFAULT_LABELS,
      ...props.labels,
    }));
    const folded = shallowRef(props.defaultFolded);
    const answered = shallowRef<string[]>([]);
    const index = shallowRef(0);
    const cursor = shallowRef(0);
    const own = shallowRef("");
    const pulse = shallowRef(0);
    const live = shallowRef("");
    const questionId = useId();
    const rows: Array<HTMLElement | null> = [];
    const field = shallowRef<HTMLElement | null>(null);
    const showRef = shallowRef<HTMLElement | null>(null);
    const pendingValue = { value: null as "row" | "show" | null };

    const open = computed(() =>
      props.decisions.filter((decision) => !answered.value.includes(decision.id)),
    );
    const position = computed(() => Math.min(index.value, Math.max(0, open.value.length - 1)));
    const decision = computed(() => open.value[position.value]);
    const kind = computed(() => decision.value?.kind ?? "decision");
    const options = computed(() => (decision.value ? rowsFor(decision.value, text.value) : []));
    const lastRow = computed(() => options.value.length - 1);
    const ownKey = computed(() => options.value.length + 1);
    const ready = computed(() => own.value.trim().length > 0);

    watch(
      pulse,
      (value, _old, onCleanup) => {
        if (value === 0) return;
        const timer = window.setTimeout(() => {
          pulse.value = 0;
        }, 620);
        onCleanup(() => window.clearTimeout(timer));
      },
      { flush: "post" },
    );

    // `reveal` is an external nudge; unfold and pulse one frame later so the
    // update does not cascade inside the effect that saw the prop change.
    watch(
      () => props.reveal,
      (value, _old, onCleanup) => {
        if (value === undefined) return;
        const frame = requestAnimationFrame(() => {
          folded.value = false;
          pulse.value += 1;
          pendingValue.value = "row";
        });
        onCleanup(() => cancelAnimationFrame(frame));
      },
      { immediate: true, flush: "post" },
    );

    onUpdated(() => {
      const target = pendingValue.value;
      if (!target) return;
      const element = target === "show" ? showRef.value : (rows[cursor.value] ?? rows[0] ?? null);
      if (!element) return;
      pendingValue.value = null;
      element.focus();
    });

    const moveTo = (next: number) => {
      cursor.value = next;
      rows[next]?.focus();
    };

    const answer = (row: Row) => {
      const current = decision.value;
      if (!current) return;
      const remaining = open.value.filter((candidate) => candidate.id !== current.id).length;
      answered.value = [...answered.value, current.id];
      own.value = "";
      cursor.value = 0;
      pendingValue.value = remaining > 0 ? "row" : null;
      live.value = `${text.value.answered}: ${row.title}. ${remaining > 0 ? text.value.waiting(remaining) : text.value.allDone}`;
      props.onDecide?.(current.id, row.answer);
      if (remaining > 0) index.value = Math.max(0, Math.min(position.value, remaining - 1));
    };

    const later = () => {
      if (folded.value || !decision.value) return;
      folded.value = true;
      pendingValue.value = "show";
      live.value = `${text.value.later} – ${text.value.waiting(open.value.length)}`;
      props.onLater?.(decision.value.id);
    };

    const show = () => {
      folded.value = false;
      cursor.value = 0;
      live.value = `${decision.value?.question ?? ""}. ${text.value.waiting(open.value.length)}`;
      pendingValue.value = "row";
    };

    const page = (step: number) => {
      if (open.value.length < 2) return;
      cursor.value = 0;
      own.value = "";
      index.value = (index.value + step + open.value.length) % open.value.length;
    };

    const send = () => {
      if (!decision.value || !ready.value) return;
      answer({ id: "own", title: own.value.trim(), answer: { text: own.value.trim() } });
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (!decision.value || folded.value) return;
        event.preventDefault();
        later();
        return;
      }
      if (!decision.value || folded.value) return;

      const inField =
        event.target instanceof HTMLElement && Boolean(event.target.closest(".ui-dcc__input"));
      if (inField) {
        if (event.key === "ArrowUp" && own.value.length === 0 && options.value.length > 0) {
          event.preventDefault();
          moveTo(lastRow.value);
        }
        return;
      }

      if (/^[0-9]$/.test(event.key)) {
        const digit = Number(event.key);
        if (digit >= 1 && digit <= options.value.length) {
          event.preventDefault();
          const row = options.value[digit - 1];
          if (row) answer(row);
          return;
        }
        if (digit === ownKey.value) {
          event.preventDefault();
          cursor.value = -1;
          field.value?.focus();
        }
        return;
      }

      if (event.key === "Home" || event.key === "End") {
        if (options.value.length === 0) return;
        event.preventDefault();
        moveTo(event.key === "Home" ? 0 : lastRow.value);
        return;
      }

      const across = kind.value === "pick";
      const horizontal = event.key === "ArrowLeft" || event.key === "ArrowRight";
      const vertical = event.key === "ArrowUp" || event.key === "ArrowDown";
      const forward = event.key === "ArrowDown" || event.key === "ArrowRight";
      if ((across && horizontal) || (!across && vertical)) {
        if (options.value.length === 0) return;
        event.preventDefault();
        const leaving = !across && forward && cursor.value >= lastRow.value;
        if (leaving) {
          cursor.value = -1;
          field.value?.focus();
          return;
        }
        moveTo(forward ? Math.min(lastRow.value, cursor.value + 1) : Math.max(0, cursor.value - 1));
        return;
      }

      if (event.key === "Enter" || event.key === " ") {
        if (options.value.length === 0) return;
        event.preventDefault();
        const row = options.value[cursor.value] ?? options.value[0];
        if (row) answer(row);
      }
    };

    const listen = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      onKey(event);
    };
    onMounted(() => {
      document.addEventListener("keydown", listen);
      onScopeDispose(() => document.removeEventListener("keydown", listen));
    });

    return () => {
      const { class: attrClass, ...restAttrs } = attrs;
      const current = decision.value;
      const currentText = text.value;
      const currentOptions = options.value;
      const currentKind = kind.value;
      const currentPosition = position.value;

      const optionNodes = (tiles: boolean) =>
        currentOptions.map((row, at) => {
          const contents = [
            h(
              "span",
              {
                class: "ui-dcc__key ui-dcc__num",
                "aria-hidden": "true",
              },
              String(at + 1),
            ),
            h("span", { class: "ui-dcc__text" }, [
              h("span", { class: "ui-dcc__title", dir: "auto" }, row.title),
              row.summary
                ? h("span", { class: "ui-dcc__summary", dir: "auto" }, row.summary)
                : null,
            ]),
            row.recommended
              ? h("span", { class: "ui-dcc__tag ui-dcc__tag--row" }, currentText.recommended)
              : null,
          ];
          return h(
            Button,
            {
              unstyled: true,
              key: row.id,
              type: "button",
              role: "option",
              className: tiles ? "ui-dcc__tile" : "ui-dcc__opt",
              "data-row": at,
              "aria-selected": cursor.value === at,
              "aria-keyshortcuts": `${at + 1}`,
              tabindex: cursor.value === at ? 0 : -1,
              ref: (element: unknown) => {
                rows[at] = unwrapElement(element);
              },
              onFocus: () => {
                cursor.value = at;
              },
              onClick: () => answer(row),
            },
            [
              tiles
                ? h("span", { class: "ui-dcc__frame" }, [
                    row.preview ?? (row.blocks && row.blocks.length > 0 ? Wire(row.blocks) : null),
                  ])
                : null,
              h("span", { class: "ui-dcc__row" }, contents),
              tiles && row.recommended
                ? h("span", { class: "ui-dcc__tag ui-dcc__tag--tile" }, currentText.recommended)
                : null,
            ],
          );
        });

      const box = current
        ? h(
            "div",
            {
              class: "ui-dcc__box",
              "data-pulse": pulse.value > 0 ? "true" : undefined,
              role: "group",
              "aria-labelledby": questionId,
            },
            [
              h("div", { class: "ui-dcc__head" }, [
                h("span", { class: "ui-dcc__badge" }, currentText.attention),
                current.task
                  ? h("span", { class: "ui-dcc__task", dir: "auto" }, current.task)
                  : null,
                h("span", { class: "ui-dcc__tools" }, [
                  open.value.length > 1
                    ? h("span", { class: "ui-dcc__pager" }, [
                        h(
                          Button,
                          {
                            unstyled: true,
                            type: "button",
                            className: "ui-dcc__page",
                            "data-step": "prev",
                            "aria-label": "Previous decision",
                            onClick: () => page(-1),
                          },
                          [
                            h(
                              "svg",
                              {
                                width: 12,
                                height: 12,
                                viewBox: "0 0 24 24",
                                fill: "none",
                                "aria-hidden": "true",
                              },
                              [
                                h("path", {
                                  d: "M15 6C15 6 9 10.42 9 12C9 13.58 15 18 15 18",
                                  stroke: "currentColor",
                                  "stroke-linecap": "round",
                                  "stroke-linejoin": "round",
                                  "stroke-width": 2,
                                }),
                              ],
                            ),
                          ],
                        ),
                        h(
                          "span",
                          {
                            class: "ui-dcc__num ui-dcc__count",
                            style: {
                              minWidth: `${currentText.of(open.value.length, open.value.length).length}ch`,
                            },
                          },
                          currentText.of(currentPosition + 1, open.value.length),
                        ),
                        h(
                          Button,
                          {
                            unstyled: true,
                            type: "button",
                            className: "ui-dcc__page",
                            "data-step": "next",
                            "aria-label": "Next decision",
                            onClick: () => page(1),
                          },
                          [
                            h(
                              "svg",
                              {
                                width: 12,
                                height: 12,
                                viewBox: "0 0 24 24",
                                fill: "none",
                                "aria-hidden": "true",
                              },
                              [
                                h("path", {
                                  d: "M9 6C9 6 15 10.42 15 12C15 13.58 9 18 9 18",
                                  stroke: "currentColor",
                                  "stroke-linecap": "round",
                                  "stroke-linejoin": "round",
                                  "stroke-width": 2,
                                }),
                              ],
                            ),
                          ],
                        ),
                      ])
                    : null,
                  h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-dcc__link",
                      "aria-keyshortcuts": "Escape",
                      onClick: later,
                    },
                    [currentText.later],
                  ),
                ]),
              ]),
              h("div", { class: "ui-dcc__body" }, [
                h("p", { id: questionId, class: "ui-dcc__q", dir: "auto" }, current.question),
                currentKind === "approval" && current.facts && current.facts.length > 0
                  ? h(
                      "dl",
                      { class: "ui-dcc__facts" },
                      current.facts.map((fact) =>
                        h("div", { key: fact.label }, [
                          h("dt", {}, fact.label),
                          h("dd", {}, fact.value),
                        ]),
                      ),
                    )
                  : null,
                currentKind === "pick"
                  ? h(
                      "div",
                      {
                        class: "ui-dcc__tiles",
                        role: "listbox",
                        "aria-labelledby": questionId,
                        "aria-orientation": "horizontal",
                        "data-many": currentOptions.length > 3 ? "true" : undefined,
                        style: withVars({
                          "--ui-dcc-cols": Math.max(3, currentOptions.length),
                        }),
                      },
                      optionNodes(true),
                    )
                  : h(
                      "div",
                      {
                        class: "ui-dcc__rows",
                        role: "listbox",
                        "aria-labelledby": questionId,
                        "aria-orientation": "vertical",
                      },
                      optionNodes(false),
                    ),
                h("div", { class: "ui-dcc__own" }, [
                  h(
                    "span",
                    { class: "ui-dcc__key ui-dcc__num", "aria-hidden": "true" },
                    String(ownKey.value),
                  ),
                  h(
                    Input,
                    {
                      unstyled: true,
                      ref: (element: unknown) => {
                        field.value = unwrapElement(element);
                      },
                      className: "ui-dcc__input",
                      placeholder: currentText.own,
                      "aria-label": `${currentText.own.replace(/…$/, "")}: ${current.question}`,
                      "aria-keyshortcuts": `${ownKey.value}`,
                      dir: "auto",
                      value: own.value,
                      onValueChange: (next: string) => {
                        own.value = next;
                        cursor.value = -1;
                      },
                      onKeydown: (event: KeyboardEvent) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          send();
                        }
                      },
                    },
                    {},
                  ),
                  h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-dcc__send",
                      "aria-label": currentText.send,
                      title: currentText.send,
                      "aria-disabled": !ready.value,
                      tabindex: ready.value ? 0 : -1,
                      "data-shown": ready.value ? "true" : undefined,
                      onClick: send,
                    },
                    [
                      h(
                        "svg",
                        {
                          width: 14,
                          height: 14,
                          viewBox: "0 0 24 24",
                          fill: "none",
                          "aria-hidden": "true",
                        },
                        [
                          h("path", {
                            d: "M12 5.5V19",
                            stroke: "currentColor",
                            "stroke-linecap": "round",
                            "stroke-linejoin": "round",
                            "stroke-width": 2.2,
                          }),
                          h("path", {
                            d: "M18 11C18 11 13.58 5 12 5C10.42 5 6 11 6 11",
                            stroke: "currentColor",
                            "stroke-linecap": "round",
                            "stroke-linejoin": "round",
                            "stroke-width": 2.2,
                          }),
                        ],
                      ),
                    ],
                  ),
                ]),
              ]),
            ],
          )
        : null;

      const inner = current
        ? folded.value
          ? h("div", { class: "ui-dcc__box ui-dcc__box--min" }, [
              h("div", { class: "ui-dcc__head" }, [
                h("span", { class: "ui-dcc__badge" }, currentText.attention),
                h(
                  "span",
                  { class: "ui-dcc__task ui-dcc__num" },
                  currentText.waiting(open.value.length),
                ),
                h("span", { class: "ui-dcc__tools" }, [
                  h(
                    Button,
                    {
                      unstyled: true,
                      ref: (element: unknown) => {
                        showRef.value = unwrapElement(element);
                      },
                      type: "button",
                      className: "ui-dcc__link ui-dcc__show",
                      onClick: show,
                    },
                    [currentText.show],
                  ),
                ]),
              ]),
            ])
          : box
        : null;

      return h(
        "div",
        {
          ...restAttrs,
          class: cn("ui-dcc", props.className, attrClass as string | undefined) || undefined,
          "data-mode": open.value.length === 0 ? "none" : folded.value ? "min" : "full",
        },
        [
          h(
            "div",
            { class: "ui-dcc__sr", role: "status", "aria-live": "polite", "aria-atomic": "true" },
            live.value,
          ),
          h("div", { class: "ui-dcc__wrap" }, [h("div", { class: "ui-dcc__inner" }, [inner])]),
        ],
      );
    };
  },
});
