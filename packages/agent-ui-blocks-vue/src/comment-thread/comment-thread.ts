import {
  defineComponent,
  h,
  onMounted,
  onScopeDispose,
  shallowRef,
  useId,
  watch,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/comment-thread/comment-thread.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Input } from "@danzatsu/agent-ui-vue/input";

export interface ThreadAuthor {
  name: string;
  /** A rendered avatar node, an image URL, or nothing for initials */
  avatar?: VNode | string | number | null;
  /** Assistant authors get the delayed first reply and the thinking indicator */
  assistant?: boolean;
}

export interface ThreadMessage {
  id: string;
  author: ThreadAuthor;
  createdAt: number;
  text: string;
  /** A one-line result under the message, with the details list folded under it */
  status?: string;
  details?: string[];
}

export interface CommentThreadProps {
  title?: string;
  messages: ThreadMessage[];
  currentUser: ThreadAuthor;
  assistant?: ThreadAuthor;
  /** Called with the reply text; resolve with the assistant's message to append it */
  onReply?: (text: string) => ThreadMessage | void | Promise<ThreadMessage | void>;
  onClose?: () => void;
  className?: string;
}

const numberFormat = new Intl.NumberFormat("en");

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .map((word) => Array.from(word).find((char) => /[\p{L}\p{N}]/u.test(char)))
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function relativeTime(from: number, now: number): string {
  const seconds = Math.max(0, Math.round((now - from) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  if (days < 365) return `${Math.round(days / 30)}mo ago`;
  return `${Math.round(days / 365)}y ago`;
}

function Glyph(props: { d: string }): VNode {
  return h("svg", { viewBox: "0 0 16 16", class: "ui-ctc__glyph", "aria-hidden": "true" }, [
    h("path", { d: props.d }),
  ]);
}

const Avatar = defineComponent({
  name: "Avatar",
  props: {
    author: { type: Object as PropType<ThreadAuthor>, required: true },
  },
  setup(props) {
    const failed = shallowRef(false);
    return () => {
      const avatar = props.author.avatar;
      if (avatar && typeof avatar !== "string") {
        return h("span", { class: "ui-ctc__avatar" }, [avatar]);
      }
      if (typeof avatar === "string" && !failed.value) {
        return h("img", {
          class: "ui-ctc__avatar",
          src: avatar,
          alt: "",
          width: 20,
          height: 20,
          loading: "lazy",
          onError: () => {
            failed.value = true;
          },
        });
      }
      return h(
        "span",
        { class: "ui-ctc__avatar ui-ctc__avatar--initials", "aria-hidden": "true" },
        initialsOf(props.author.name),
      );
    };
  },
});

/** The round gradient mark the demo uses as an avatar node. */
export const AssistantAvatar = defineComponent({
  name: "AssistantAvatar",
  setup() {
    const id = useId();
    return () =>
      h("svg", { viewBox: "0 0 24 24", width: "24", height: "24", "aria-hidden": "true" }, [
        h("defs", {}, [
          h(
            "linearGradient",
            {
              id: `${id}-fill`,
              x1: "3",
              y1: "3",
              x2: "21",
              y2: "21",
              gradientUnits: "userSpaceOnUse",
            },
            [
              h("stop", { offset: "0", "stop-color": "#5b9dff" }),
              h("stop", { offset: "0.5", "stop-color": "#2f6bff" }),
              h("stop", { offset: "1", "stop-color": "#8b5cf6" }),
            ],
          ),
        ]),
        h("circle", { cx: "12", cy: "12", r: "12", fill: `url(#${id}-fill)` }),
      ]);
  },
});

export const CommentThread = defineComponent({
  name: "CommentThread",
  inheritAttrs: false,
  props: {
    title: { type: String, default: "Comment" },
    messages: { type: Array as PropType<ThreadMessage[]>, required: true },
    currentUser: { type: Object as PropType<ThreadAuthor>, required: true },
    assistant: { type: Object as PropType<ThreadAuthor>, default: undefined },
    onReply: {
      type: Function as PropType<
        (text: string) => ThreadMessage | void | Promise<ThreadMessage | void>
      >,
      default: undefined,
    },
    onClose: { type: Function as PropType<() => void>, default: undefined },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const list = shallowRef<ThreadMessage[]>(props.messages);
    const delayed = new Set(
      props.messages.filter((message) => message.author.assistant).map((message) => message.id),
    );
    const open = shallowRef<Set<string>>(new Set());
    const draft = shallowRef("");
    const thinking = shallowRef(false);
    const now = shallowRef(Date.now());
    const scrollRef = shallowRef<HTMLElement | null>(null);
    const morphRef = shallowRef<HTMLDivElement | null>(null);

    onMounted(() => {
      const timer = window.setInterval(() => {
        now.value = Date.now();
      }, 30000);
      onScopeDispose(() => window.clearInterval(timer));
      const wrapper = morphRef.value;
      const inner = scrollRef.value;
      if (!wrapper || !inner) return;
      const sync = () => {
        wrapper.style.height = `${inner.offsetHeight}px`;
      };
      sync();
      const observer = new ResizeObserver(sync);
      observer.observe(inner);
      const frame = requestAnimationFrame(() => wrapper.setAttribute("data-smooth", ""));
      onScopeDispose(() => {
        observer.disconnect();
        cancelAnimationFrame(frame);
      });
    });

    watch(
      [() => list.value.length, thinking],
      () => {
        scrollRef.value?.scrollTo({
          top: scrollRef.value.scrollHeight,
          behavior: "smooth",
        });
      },
      { flush: "post" },
    );

    const lockScroll = (locked: boolean) => {
      const scroll = scrollRef.value;
      if (!scroll) return;
      scroll.style.maxHeight = locked ? `${scroll.offsetHeight}px` : "";
    };

    const toggleDetails = (id: string) => {
      lockScroll(false);
      const next = new Set(open.value);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      open.value = next;
    };

    const send = async () => {
      const text = draft.value.trim();
      if (!text || thinking.value) return;
      draft.value = "";
      now.value = Date.now();
      lockScroll(true);
      list.value = [
        ...list.value,
        { id: `m-${Date.now()}`, author: props.currentUser, createdAt: Date.now(), text },
      ];
      const reply = props.onReply?.(text);
      if (reply) {
        thinking.value = true;
        try {
          const message = await reply;
          if (message) {
            list.value = [...list.value, { ...message, createdAt: Date.now() }];
          }
        } finally {
          thinking.value = false;
          now.value = Date.now();
        }
      }
    };

    const submit = (event: Event) => {
      event.preventDefault();
      void send();
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const openSet = open.value;
      const articleNodes = list.value.map((message) => {
        const expanded = openSet.has(message.id);
        const isEdit = /^\/edit\b/i.test(message.text.trim());
        return h(
          "article",
          {
            class: "ui-ctc__msg",
            "data-delayed": delayed.has(message.id) || undefined,
            key: message.id,
          },
          [
            h("div", { class: "ui-ctc__meta" }, [
              h(Avatar, { author: message.author }),
              h(
                "span",
                { class: "ui-ctc__name", title: message.author.name, dir: "auto" },
                message.author.name,
              ),
              h(
                "time",
                {
                  class: "ui-ctc__time",
                  dateTime: new Date(message.createdAt).toISOString(),
                },
                relativeTime(Number(message.createdAt), now.value),
              ),
            ]),
            message.text
              ? h("p", { class: "ui-ctc__text", dir: "auto" }, [
                  isEdit
                    ? [
                        h("span", { class: "ui-ctc__command" }, "/edit"),
                        " ",
                        message.text.trim().replace(/^\/edit\s*/i, ""),
                      ]
                    : message.text,
                ])
              : null,
            message.status
              ? h("div", { class: "ui-ctc__status" }, [
                  h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-ctc__status-btn",
                      "aria-expanded": expanded,
                      disabled: !message.details?.length,
                      onClick: () => toggleDetails(message.id),
                    },
                    () => [
                      h(
                        "svg",
                        { viewBox: "0 0 16 16", class: "ui-ctc__check", "aria-hidden": "true" },
                        [
                          h("path", {
                            d: "M1.5 8a6.5 6.5 0 1 1 13 0 6.5 6.5 0 0 1-13 0Zm8.9-1.2a.5.5 0 0 0-.8-.6L7.44 9.23 6.35 8.15a.5.5 0 1 0-.7.7l1.5 1.5a.5.5 0 0 0 .76-.06l2.5-3.5Z",
                          }),
                        ],
                      ),
                      h(
                        "span",
                        { class: "ui-ctc__status-text", title: message.status, dir: "auto" },
                        message.status,
                      ),
                      message.details?.length
                        ? h("span", { class: "ui-ctc__chevron" }, [Glyph({ d: "m5 6.5 3 3 3-3" })])
                        : null,
                    ],
                  ),
                  message.details?.length
                    ? h(
                        "div",
                        {
                          class: "ui-ctc__details",
                          "data-open": expanded || undefined,
                          inert: !expanded ? "" : undefined,
                        },
                        [
                          h("ul", {}, [
                            message.details.map((detail, index) =>
                              h("li", { dir: "auto", style: { "--i": index }, key: index }, detail),
                            ),
                          ]),
                        ],
                      )
                    : null,
                ])
              : null,
          ],
        );
      });

      const thinkingNode =
        thinking.value && props.assistant
          ? h(
              "article",
              { class: "ui-ctc__msg", "aria-label": `${props.assistant.name} is thinking` },
              [
                h("div", { class: "ui-ctc__meta" }, [
                  h(Avatar, { author: props.assistant }),
                  h("span", { class: "ui-ctc__name" }, props.assistant.name),
                ]),
                h("p", { class: "ui-ctc__text" }, [
                  h("span", { class: "ui-ctc__thinking", "data-text": "Thinking…" }, "Thinking…"),
                ]),
              ],
            )
          : null;

      return h(
        "section",
        {
          class: cn("ui-ctc", props.className, attrClass as string | undefined),
          "aria-label": props.title,
          ...rest,
        },
        [
          h("header", { class: "ui-ctc__head" }, [
            h("h3", { class: "ui-ctc__title", title: props.title, dir: "auto" }, props.title),
            h(
              "span",
              { class: "ui-ctc__count" },
              `${numberFormat.format(list.value.length)} ${list.value.length === 1 ? "message" : "messages"}`,
            ),
            props.onClose
              ? h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-ctc__icon-btn",
                    "aria-label": "Close comment",
                    onClick: props.onClose,
                  },
                  () => [Glyph({ d: "m4.5 4.5 7 7M11.5 4.5l-7 7" })],
                )
              : null,
          ]),
          h("div", { class: "ui-ctc__morph", ref: morphRef }, [
            h("div", { class: "ui-ctc__scroll", ref: scrollRef, "aria-live": "polite" }, [
              ...articleNodes,
              thinkingNode,
            ]),
          ]),
          h("form", { class: "ui-ctc__composer", onSubmit: submit }, [
            h(Input, {
              unstyled: true,
              className: "ui-ctc__input",
              value: draft.value,
              onInput: (event: Event) => {
                draft.value = (event.target as HTMLInputElement).value;
              },
              placeholder: props.assistant
                ? `Reply, or ask @${props.assistant.name}…`
                : "Add comment…",
              "aria-label": "Reply",
            }),
            h(
              Button,
              {
                unstyled: true,
                type: "submit",
                className: "ui-ctc__send",
                "aria-label": "Send reply",
                disabled: !draft.value.trim() || thinking.value,
              },
              () => [
                h("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" }, [
                  h("path", { d: "M8 12.5v-9M4.25 7.25 8 3.5l3.75 3.75" }),
                ]),
              ],
            ),
          ]),
        ],
      );
    };
  },
});
