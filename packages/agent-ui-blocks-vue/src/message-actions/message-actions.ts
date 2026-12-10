import {
  computed,
  defineComponent,
  h,
  onScopeDispose,
  ref,
  shallowRef,
  useId,
  watch,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/message-actions/message-actions.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Input } from "@danzatsu/agent-ui-vue/input";

export type MessageActionKey = "copy" | "regenerate" | "feedback" | "speak";
export type FeedbackKind = "up" | "down";

export interface MessageActionsProps {
  text?: string;
  actions?: MessageActionKey[];
  versions?: number | string[];
  version?: number;
  defaultVersion?: number;
  onVersionChange?: (index: number) => void;
  onCopy?: (text?: string) => void;
  onRegenerate?: () => void;
  regenerating?: boolean;
  onFeedback?: (kind: "up" | "down" | null, reason?: string) => void;
  reasons?: string[];
  onSpeak?: (playing: boolean) => void;
  speaking?: boolean;
  speakDuration?: number;
  quiet?: boolean;
  label?: string;
  className?: string;
}

export interface MessageTextProps {
  version: number;
  className?: string;
}

const DEFAULT_ACTIONS: MessageActionKey[] = ["copy", "regenerate", "feedback", "speak"];
const DEFAULT_REASONS = ["Not accurate", "Too long", "Didn't follow instructions", "Other"];

const GLYPHS = {
  copy: "M5.5 2A1.5 1.5 0 0 0 4 3.5V4h5A3 3 0 0 1 12 7v5h.5a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 12.5 2h-7ZM3.5 5A1.5 1.5 0 0 0 2 6.5v6A1.5 1.5 0 0 0 3.5 14H9a1.5 1.5 0 0 0 1.5-1.5v-6A1.5 1.5 0 0 0 9 5H3.5Z",
  check:
    "M1.5 8a6.5 6.5 0 1 1 13 0 6.5 6.5 0 0 1-13 0Zm8.9-1.2a.5.5 0 0 0-.8-.6L7.44 9.23 6.35 8.15a.5.5 0 1 0-.7.7l1.5 1.5a.5.5 0 0 0 .76-.06l2.5-3.5Z",
  tick: "M3.5 8.5 6.5 11.5 12.5 4.5",
  redo: "M13 8a5 5 0 1 1-1.46-3.54M13 2.5v2.5h-2.5",
  thumb:
    "M4.5 7v6.5H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h1.5Zm1 6.5h5.95a1.5 1.5 0 0 0 1.47-1.2l.86-4.3A1.5 1.5 0 0 0 12.31 6.2H9.5l.42-2.08A1.4 1.4 0 0 0 7.3 3.1L5.5 6.8v6.7Z",
  next: "M10.85 7.65a.5.5 0 0 1 0 .7L7.2 12a.5.5 0 0 1-.7-.7L9.79 8 6.5 4.7a.5.5 0 1 1 .7-.7l3.65 3.65Z",
  close: "m4.5 4.5 7 7m0-7-7 7",
};

function clampIndex(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.floor(value) : fallback;
}

function formatCount(value: number): string {
  return value.toLocaleString("en-US");
}

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** Crossfading text: the old node blurs out while the new one is keyed in. */
const Swap = defineComponent({
  name: "MessageSwap",
  props: {
    swapId: { type: String, required: true },
    className: { type: String, default: undefined },
  },
  setup(props, { slots }) {
    let last: { id: string; node: VNode | VNode[] | null } = {
      id: props.swapId,
      node: null,
    };
    const out = shallowRef<{ id: string; node: VNode | VNode[] | null } | null>(null);
    let timer: ReturnType<typeof setTimeout> | undefined;

    watch(
      () => props.swapId,
      () => {
        out.value = last;
        clearTimeout(timer);
        timer = setTimeout(() => {
          out.value = null;
        }, 300);
      },
      { flush: "pre" },
    );
    onScopeDispose(() => clearTimeout(timer));

    return () => {
      const node = slots.default?.() ?? null;
      last = { id: props.swapId, node };
      return h("span", { class: cn("ui-mac__swap", props.className) }, [
        out.value
          ? h(
              "span",
              {
                class: "ui-mac__swap-item",
                "data-out": "",
                "aria-hidden": "true",
                key: `out-${out.value.id}`,
              },
              out.value.node as never,
            )
          : null,
        h("span", { class: "ui-mac__swap-item", key: props.swapId }, node as never),
      ]);
    };
  },
});

/** The message text, crossfaded between versions while its height eases along. */
export const MessageText = defineComponent({
  name: "MessageText",
  inheritAttrs: false,
  props: {
    version: { type: Number, required: true },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    const inner = ref<HTMLDivElement | null>(null);
    const height = ref<number | undefined>(undefined);
    let observer: ResizeObserver | undefined;

    watch(
      inner,
      (element) => {
        observer?.disconnect();
        observer = undefined;
        if (!element || typeof ResizeObserver === "undefined") return;
        observer = new ResizeObserver(() => {
          height.value = element.offsetHeight;
        });
        observer.observe(element);
      },
      { flush: "post", immediate: true },
    );
    onScopeDispose(() => observer?.disconnect());

    return () => {
      const { class: attrClass, ...rest } = attrs;
      return h(
        "div",
        {
          ...rest,
          class: cn("ui-mac-text", props.className, attrClass as string | undefined),
          style: { height: height.value },
        },
        [
          h("div", { ref: inner, class: "ui-mac-text__inner", dir: "auto" }, [
            h(Swap, { swapId: String(props.version), className: "ui-mac-text__swap" }, slots),
          ]),
        ],
      );
    };
  },
});

function Glyph(d: string, solid?: boolean): VNode {
  return h(
    "svg",
    {
      viewBox: "0 0 16 16",
      class: "ui-mac__glyph",
      "data-solid": solid || undefined,
      "aria-hidden": "true",
    },
    [h("path", { d })],
  );
}

function SpeakerIcon(): VNode {
  return h("svg", { viewBox: "0 0 16 16", class: "ui-mac__glyph", "aria-hidden": "true" }, [
    h("path", {
      class: "ui-mac__fill",
      d: "M7.4 3.2a.6.6 0 0 1 1 .46v8.68a.6.6 0 0 1-1 .46L4.6 10.5H3A1.5 1.5 0 0 1 1.5 9V7A1.5 1.5 0 0 1 3 5.5h1.6l2.8-2.3Z",
    }),
    h("path", { d: "M10.6 6.2a2.6 2.6 0 0 1 0 3.6M12.4 4.4a5.2 5.2 0 0 1 0 7.2" }),
  ]);
}

interface ItemOptions {
  keyName: string;
  tip: string;
  labelText: string;
  pressed?: boolean;
  expanded?: boolean;
  controls?: string;
  flash?: boolean;
  onClick: () => void;
  refEl?: (node: unknown) => void;
  extra?: Record<string, string | undefined>;
  children: () => VNode | VNode[];
}

function Item(options: ItemOptions): VNode {
  return h("span", { class: "ui-mac__item", "data-flash": options.flash ? "" : undefined }, [
    h(
      Button,
      {
        unstyled: true,
        ref: options.refEl,
        type: "button",
        className: `ui-mac__btn ui-mac__btn--${options.keyName}`,
        "aria-label": options.labelText,
        "aria-pressed": options.pressed,
        "aria-expanded": options.expanded,
        "aria-controls": options.controls,
        onClick: options.onClick,
        ...options.extra,
      },
      options.children,
    ),
    h("span", { class: "ui-mac__tip", "aria-hidden": "true" }, [
      h(Swap, { swapId: options.tip }, () => options.tip),
    ]),
  ]);
}

export const MessageActions = defineComponent({
  name: "MessageActions",
  inheritAttrs: false,
  props: {
    text: { type: String, default: undefined },
    actions: { type: Array as PropType<MessageActionKey[]>, default: () => DEFAULT_ACTIONS },
    versions: { type: [Number, Array] as PropType<number | string[]>, default: undefined },
    version: { type: Number, default: undefined },
    defaultVersion: { type: Number, default: undefined },
    onVersionChange: { type: Function as PropType<(index: number) => void>, default: undefined },
    onCopy: { type: Function as PropType<(text?: string) => void>, default: undefined },
    onRegenerate: { type: Function as PropType<() => void>, default: undefined },
    regenerating: { type: Boolean, default: false },
    onFeedback: {
      type: Function as PropType<(kind: "up" | "down" | null, reason?: string) => void>,
      default: undefined,
    },
    reasons: { type: Array as PropType<string[]>, default: () => DEFAULT_REASONS },
    onSpeak: { type: Function as PropType<(playing: boolean) => void>, default: undefined },
    speaking: { type: Boolean, default: undefined },
    speakDuration: { type: Number, default: undefined },
    quiet: { type: Boolean, default: true },
    label: { type: String, default: "Message actions" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const id = useId();
    const keys = computed<MessageActionKey[]>(() =>
      Array.isArray(props.actions)
        ? [...new Set(props.actions)].filter((key) => DEFAULT_ACTIONS.includes(key))
        : DEFAULT_ACTIONS,
    );
    const count = computed(() =>
      Math.max(
        1,
        clampIndex(
          typeof props.versions === "number"
            ? props.versions
            : Array.isArray(props.versions)
              ? props.versions.length
              : 1,
          1,
        ),
      ),
    );
    const internal = ref(
      Math.min(count.value - 1, Math.max(0, clampIndex(props.defaultVersion, count.value - 1))),
    );
    const known = ref(count.value);
    const vote = ref<"up" | "down" | null>(null);
    const open = ref(false);
    const reason = ref<string | null>(null);
    const other = ref("");
    const sent = ref(false);

    watch(
      count,
      (next) => {
        if (next > known.value) {
          internal.value = next - 1;
          vote.value = null;
          open.value = false;
        }
        known.value = next;
      },
      { flush: "pre" },
    );

    const current = computed(() =>
      Math.min(count.value - 1, Math.max(0, clampIndex(props.version, internal.value))),
    );

    const announce = ref("");
    const say = (message: string): void => {
      announce.value = announce.value === message ? `${message} ` : message;
    };

    const copiedAt = ref(0);
    watch(
      copiedAt,
      (value, _, onCleanup) => {
        if (!value) return;
        const timer = setTimeout(() => {
          copiedAt.value = 0;
        }, 1600);
        onCleanup(() => clearTimeout(timer));
      },
      { flush: "post" },
    );

    const copy = (): void => {
      try {
        if (props.text !== undefined) navigator.clipboard?.writeText(props.text).catch(() => {});
      } catch {
        // clipboard unavailable
      }
      props.onCopy?.(props.text);
      copiedAt.value = Date.now();
      say("Copied");
    };

    const spins = ref(0);
    const regenerate = (): void => {
      spins.value += 1;
      props.onRegenerate?.();
      say("Regenerating");
    };

    const good = (): void => {
      if (vote.value === "up") {
        vote.value = null;
        props.onFeedback?.(null);
        return;
      }
      vote.value = "up";
      open.value = false;
      props.onFeedback?.("up");
      say("Marked as good response");
    };

    const bad = (): void => {
      if (vote.value === "down") {
        vote.value = null;
        open.value = false;
        props.onFeedback?.(null);
        return;
      }
      vote.value = "down";
      open.value = true;
      sent.value = false;
      reason.value = null;
      other.value = "";
      props.onFeedback?.("down");
      say("Marked as bad response. Tell us what went wrong below");
    };

    const send = (): void => {
      if (!reason.value || sent.value) return;
      props.onFeedback?.(
        "down",
        reason.value === "Other" ? other.value.trim() || "Other" : reason.value,
      );
      sent.value = true;
      say("Thanks for the feedback");
    };

    watch(
      sent,
      (value, _, onCleanup) => {
        if (!value) return;
        const timer = setTimeout(
          () => {
            open.value = false;
          },
          reducedMotion() ? 1200 : 1500,
        );
        onCleanup(() => clearTimeout(timer));
      },
      { flush: "post" },
    );

    const downEl = ref<HTMLButtonElement | null>(null);
    const closeFeedback = (): void => {
      open.value = false;
      downEl.value?.focus();
    };

    const playingSelf = ref(false);
    const playing = computed(() => props.speaking ?? playingSelf.value);
    const words = computed(() => (props.text ? props.text.trim().split(/\s+/).length : 0));
    const duration = computed(() =>
      typeof props.speakDuration === "number" && props.speakDuration > 0
        ? props.speakDuration
        : Math.max(2600, words.value * 380),
    );

    watch(
      () => [playingSelf.value, props.speaking, duration.value] as const,
      (_, __, onCleanup) => {
        if (props.speaking !== undefined || !playingSelf.value) return;
        const timer = setTimeout(() => {
          playingSelf.value = false;
          props.onSpeak?.(false);
          say("Finished reading");
        }, duration.value);
        onCleanup(() => clearTimeout(timer));
      },
      { flush: "post" },
    );

    const toggleSpeak = (): void => {
      const next = !playing.value;
      if (props.speaking === undefined) playingSelf.value = next;
      props.onSpeak?.(next);
      say(next ? "Reading aloud" : "Stopped reading");
    };

    const active = computed(
      () => !!copiedAt.value || open.value || playing.value || props.regenerating,
    );

    const pick = (index: number): void => {
      const next = Math.min(count.value - 1, Math.max(0, index));
      if (next === current.value) return;
      if (props.version === undefined) internal.value = next;
      props.onVersionChange?.(next);
      say(`Version ${formatCount(next + 1)} of ${formatCount(count.value)}`);
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const now = current.value;
      const switcher = h(
        "span",
        {
          class: "ui-mac__versions",
          "data-open": count.value > 1 ? "" : undefined,
          inert: count.value < 2 ? "" : undefined,
        },
        [
          h("span", { class: "ui-mac__versions-clip", role: "group", "aria-label": "Versions" }, [
            h(
              Button,
              {
                unstyled: true,
                type: "button",
                className: "ui-mac__step",
                "data-dir": "prev",
                "aria-label": "Previous version",
                disabled: now === 0,
                onClick: () => pick(now - 1),
              },
              () => [Glyph(GLYPHS.next, true)],
            ),
            h(
              "span",
              {
                class: "ui-mac__count",
                "aria-label": `Version ${formatCount(now + 1)} of ${formatCount(count.value)}`,
              },
              [
                h(Swap, { swapId: String(now), className: "ui-mac__count-now" }, () =>
                  formatCount(now + 1),
                ),
                h("span", { "aria-hidden": "true" }, "/"),
                h(Swap, { swapId: String(count.value) }, () => formatCount(count.value)),
              ],
            ),
            h(
              Button,
              {
                unstyled: true,
                type: "button",
                className: "ui-mac__step",
                "data-dir": "next",
                "aria-label": "Next version",
                disabled: now >= count.value - 1,
                onClick: () => pick(now + 1),
              },
              () => [Glyph(GLYPHS.next, true)],
            ),
          ]),
        ],
      );

      const actions = keys.value.map((key) => {
        if (key === "copy") {
          return Item({
            keyName: "copy",
            tip: copiedAt.value ? "Copied" : "Copy",
            labelText: copiedAt.value ? "Copied" : "Copy message",
            onClick: copy,
            flash: !!copiedAt.value,
            extra: { "data-done": copiedAt.value ? "" : undefined },
            children: () => [
              h("span", { class: "ui-mac__icon ui-mac__morph" }, [
                h("span", { class: "ui-mac__layer", "data-on": copiedAt.value ? undefined : "" }, [
                  Glyph(GLYPHS.copy, true),
                ]),
                h(
                  "span",
                  {
                    class: "ui-mac__layer ui-mac__layer--check",
                    "data-on": copiedAt.value ? "" : undefined,
                  },
                  [Glyph(GLYPHS.check, true)],
                ),
              ]),
            ],
          });
        }
        if (key === "regenerate") {
          return h("span", { class: "ui-mac__regen" }, [
            Item({
              keyName: "regenerate",
              tip: props.regenerating ? "Writing…" : "Regenerate",
              labelText: "Regenerate response",
              onClick: regenerate,
              extra: { "data-busy": props.regenerating ? "" : undefined },
              children: () => [
                h("span", { class: "ui-mac__icon" }, [
                  h("span", { class: "ui-mac__spin", "data-spin": spins.value ? "" : undefined }, [
                    Glyph(GLYPHS.redo),
                  ]),
                ]),
              ],
            }),
            switcher,
          ]);
        }
        if (key === "feedback") {
          return [
            Item({
              keyName: "up",
              tip: vote.value === "up" ? "Thanks!" : "Good response",
              labelText: "Good response",
              pressed: vote.value === "up",
              onClick: good,
              children: () => [
                h("span", { class: "ui-mac__icon ui-mac__thumb" }, [Glyph(GLYPHS.thumb, true)]),
              ],
            }),
            Item({
              keyName: "down",
              tip: "Bad response",
              labelText: "Bad response",
              pressed: vote.value === "down",
              expanded: open.value,
              controls: `${id}-feedback`,
              onClick: bad,
              refEl: (node) => {
                const instance = node as { $el?: HTMLButtonElement } | null;
                downEl.value = instance?.$el ?? (node as HTMLButtonElement | null);
              },
              children: () => [
                h("span", { class: "ui-mac__icon ui-mac__thumb" }, [Glyph(GLYPHS.thumb, true)]),
              ],
            }),
          ];
        }
        return Item({
          keyName: "speak",
          tip: playing.value ? "Stop" : "Read aloud",
          labelText: playing.value ? "Stop reading" : "Read aloud",
          pressed: playing.value,
          onClick: toggleSpeak,
          children: () => [
            h("span", { class: "ui-mac__icon ui-mac__morph" }, [
              h("span", { class: "ui-mac__layer", "data-on": playing.value ? undefined : "" }, [
                SpeakerIcon(),
              ]),
              h(
                "span",
                { class: "ui-mac__layer ui-mac__eq", "data-on": playing.value ? "" : undefined },
                [h("i"), h("i"), h("i"), h("i")],
              ),
            ]),
          ],
        });
      });

      const feedback = keys.value.includes("feedback")
        ? h(
            "div",
            {
              id: `${id}-feedback`,
              class: "ui-mac__fold",
              "data-open": open.value ? "" : undefined,
              inert: open.value ? undefined : "",
            },
            [
              h("div", { class: "ui-mac__clip" }, [
                h(
                  "div",
                  {
                    class: "ui-mac__panel",
                    role: "group",
                    "aria-labelledby": `${id}-ask`,
                    onKeydown: (event: KeyboardEvent) => {
                      if (event.key === "Escape") {
                        event.stopPropagation();
                        closeFeedback();
                      }
                    },
                  },
                  [
                    h("div", { class: "ui-mac__panel-head" }, [
                      h("span", { id: `${id}-ask`, class: "ui-mac__ask" }, "What went wrong?"),
                      h(
                        Button,
                        {
                          unstyled: true,
                          type: "button",
                          className: "ui-mac__close",
                          "aria-label": "Close feedback",
                          onClick: closeFeedback,
                        },
                        () => [Glyph(GLYPHS.close)],
                      ),
                    ]),
                    h("div", { class: "ui-mac__chips" }, [
                      ...(Array.isArray(props.reasons) ? props.reasons : []).map((entry, index) =>
                        h(
                          Button,
                          {
                            unstyled: true,
                            type: "button",
                            className: "ui-mac__chip",
                            "aria-pressed": reason.value === entry,
                            disabled: sent.value,
                            onClick: () => {
                              reason.value = reason.value === entry ? null : entry;
                            },
                            title: entry,
                            dir: "auto",
                            key: `${entry}-${index}`,
                          },
                          () => entry,
                        ),
                      ),
                      h(
                        Button,
                        {
                          unstyled: true,
                          type: "button",
                          className: "ui-mac__send",
                          "data-sent": sent.value ? "" : undefined,
                          disabled: !reason.value,
                          "aria-disabled": sent.value || undefined,
                          onClick: send,
                        },
                        () => [
                          h(Swap, { swapId: sent.value ? "sent" : "send" }, () =>
                            sent.value ? [Glyph(GLYPHS.tick), "Thanks!"] : "Send",
                          ),
                        ],
                      ),
                    ]),
                    Array.isArray(props.reasons) && props.reasons.includes("Other")
                      ? h(
                          "div",
                          {
                            class: "ui-mac__fold",
                            "data-open": reason.value === "Other" && !sent.value ? "" : undefined,
                            inert: reason.value !== "Other" || sent.value ? "" : undefined,
                          },
                          [
                            h("div", { class: "ui-mac__clip" }, [
                              h(Input, {
                                unstyled: true,
                                className: "ui-mac__input",
                                value: other.value,
                                placeholder: "Tell us more (optional)",
                                dir: "auto",
                                "aria-label": "What went wrong, in your words",
                                onInput: (event: Event) => {
                                  other.value = (event.target as HTMLInputElement).value;
                                },
                                onKeydown: (event: KeyboardEvent) => {
                                  if (event.key === "Enter") send();
                                },
                              }),
                            ]),
                          ],
                        )
                      : null,
                  ],
                ),
              ]),
            ],
          )
        : null;

      return h(
        "div",
        {
          ...rest,
          class: cn("ui-mac", props.className, attrClass as string | undefined),
          "data-quiet": props.quiet ? "" : undefined,
          "data-active": active.value ? "" : undefined,
        },
        [
          h("div", { class: "ui-mac__bar", role: "group", "aria-label": props.label }, actions),
          feedback,
          h("span", { class: "ui-mac__sr", "aria-live": "polite" }, announce.value),
        ],
      );
    };
  },
});
