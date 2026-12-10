import {
  computed,
  defineComponent,
  h,
  onMounted,
  onScopeDispose,
  ref,
  shallowRef,
  type PropType,
  type VNode,
  type VNodeChild,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/comments-panel/comments-panel.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Input } from "@danzatsu/agent-ui-vue/input";
import { Popover, PopoverContent, PopoverTrigger } from "@danzatsu/agent-ui-vue/popover";

export interface CommentAuthor {
  name: string;
  /** An image URL; falls back to initials when missing or broken */
  avatar?: string;
}

export interface PanelComment {
  id: string;
  author: CommentAuthor;
  createdAt: number;
  text: string;
}

export type EditRunState = "idle" | "running" | "done";

export interface CommentsPanelProps {
  comments: PanelComment[];
  currentUser: CommentAuthor;
  title?: string;
  /** Runs an /edit comment; defaults to a short fake run */
  onRunEdit?: (comment: PanelComment) => Promise<unknown> | void;
  onAdd?: (comment: PanelComment) => void;
  onClose?: () => void;
  className?: string;
}

const ICONS = {
  close: "M4.5 4.5l7 7M11.5 4.5l-7 7",
  sort: "M2.5 4.5h11M4.5 8h7M6.5 11.5h3",
  check: "m3.5 8.5 3 3 6-7",
  resolve: "M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12ZM5.5 8.2l1.7 1.7 3.3-3.8",
  checkSolid:
    "M1.5 8a6.5 6.5 0 1 1 13 0 6.5 6.5 0 0 1-13 0Zm8.9-1.2a.5.5 0 0 0-.8-.6L7.44 9.23 6.35 8.15a.5.5 0 1 0-.7.7l1.5 1.5a.5.5 0 0 0 .76-.06l2.5-3.5Z",
  play: "M5 3.6a.8.8 0 0 1 1.2-.7l6.3 3.9a1.4 1.4 0 0 1 0 2.4l-6.3 3.9a.8.8 0 0 1-1.2-.7V3.6Z",
  up: "M8 12.5v-9M4 7.5l4-4 4 4",
};

const TAB_LABELS = { all: "All", questions: "Questions", edits: "Edits" } as const;
type Filter = keyof typeof TAB_LABELS;

const numberFormat = new Intl.NumberFormat("en");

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

const isEdit = (comment: PanelComment): boolean => /^\/edit\b\s*\S/i.test(comment.text.trim());
const isQuestion = (comment: PanelComment): boolean =>
  !isEdit(comment) && comment.text.trim().endsWith("?");

function Glyph({ d, solid, className }: { d: string; solid?: boolean; className?: string }): VNode {
  return h(
    "svg",
    {
      viewBox: "0 0 16 16",
      class: cn("ui-cpc__glyph", className),
      "data-solid": solid || undefined,
      "aria-hidden": "true",
    },
    [h("path", { d })],
  );
}

const Avatar = defineComponent({
  name: "Avatar",
  props: { author: { type: Object as PropType<CommentAuthor>, required: true } },
  setup(props) {
    const failed = ref(false);
    return () => {
      const initials = props.author.name
        .trim()
        .split(/\s+/)
        .map((word) => word.match(/[\p{L}\p{N}]/u)?.[0] ?? "")
        .filter(Boolean)
        .slice(0, 2)
        .join("")
        .toUpperCase();
      if (props.author.avatar && !failed.value) {
        return h("img", {
          class: "ui-cpc__avatar",
          src: props.author.avatar,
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
        { class: "ui-cpc__avatar ui-cpc__avatar--initials", "aria-hidden": "true" },
        [initials],
      );
    };
  },
});

export const CommentsPanel = defineComponent({
  name: "CommentsPanel",
  inheritAttrs: false,
  props: {
    comments: { type: Array as PropType<PanelComment[]>, required: true },
    currentUser: { type: Object as PropType<CommentAuthor>, required: true },
    title: { type: String, default: "Comments" },
    onRunEdit: {
      type: Function as PropType<(comment: PanelComment) => Promise<unknown> | void>,
      default: undefined,
    },
    onAdd: { type: Function as PropType<(comment: PanelComment) => void>, default: undefined },
    onClose: { type: Function as PropType<() => void>, default: undefined },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const list = shallowRef<PanelComment[]>(props.comments);
    const filter = shallowRef<Filter>("all");
    const newestFirst = ref(true);
    const menuOpen = ref(false);
    const runs = shallowRef<Record<string, EditRunState>>({});
    const resolved = shallowRef<Set<string>>(new Set());
    const draft = ref("");
    const now = ref(Date.now());
    const listRef = shallowRef<HTMLUListElement | null>(null);
    const morphRef = shallowRef<HTMLDivElement | null>(null);

    const interval = window.setInterval(() => {
      now.value = Date.now();
    }, 30_000);
    onScopeDispose(() => window.clearInterval(interval));

    onMounted(() => {
      const target = listRef.value;
      const wrapper = morphRef.value;
      if (!target || !wrapper) return;
      const sync = () => {
        wrapper.style.height = `${target.offsetHeight}px`;
      };
      sync();
      const observer = new ResizeObserver(sync);
      observer.observe(target);
      const frame = requestAnimationFrame(() => wrapper.setAttribute("data-smooth", ""));
      onScopeDispose(() => {
        observer.disconnect();
        cancelAnimationFrame(frame);
      });
    });

    const open = computed(() => list.value.filter((comment) => !resolved.value.has(comment.id)));
    const pendingEdits = computed(
      () =>
        open.value.filter((comment) => isEdit(comment) && runs.value[comment.id] !== "done").length,
    );
    const counts = computed(() => ({
      all: open.value.length,
      questions: open.value.filter(isQuestion).length,
      edits: pendingEdits.value,
    }));

    const visible = computed(() =>
      [
        ...list.value.filter(
          (comment) =>
            filter.value === "all" ||
            (filter.value === "questions" ? isQuestion(comment) : isEdit(comment)),
        ),
      ].sort((left, right) => (+right.createdAt - +left.createdAt) * (newestFirst.value ? 1 : -1)),
    );

    const runEdit = async (comment: PanelComment) => {
      runs.value = { ...runs.value, [comment.id]: "running" };
      try {
        if (!props.onRunEdit) {
          const { promise, resolve } = Promise.withResolvers<unknown>();
          setTimeout(resolve, 1100);
          await promise;
        } else {
          await props.onRunEdit(comment);
        }
        runs.value = { ...runs.value, [comment.id]: "done" };
      } catch {
        runs.value = { ...runs.value, [comment.id]: "idle" };
      }
    };

    const add = () => {
      const text = draft.value.trim();
      if (!text) return;
      const comment: PanelComment = {
        id: `c-${Date.now()}`,
        author: props.currentUser,
        createdAt: Date.now(),
        text,
      };
      list.value = [comment, ...list.value];
      draft.value = "";
      filter.value = "all";
      newestFirst.value = true;
      now.value = Date.now();
      props.onAdd?.(comment);
      requestAnimationFrame(() => listRef.value?.scrollTo({ top: 0, behavior: "smooth" }));
    };

    const submit = (event: Event) => {
      event.preventDefault();
      add();
    };

    const toggleResolve = (id: string) => {
      const next = new Set(resolved.value);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      resolved.value = next;
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const setMenuOpen = (value: boolean) => {
        menuOpen.value = value;
      };

      return h(
        "section",
        {
          ...rest,
          class: cn("ui-cpc", props.className, attrClass as string | undefined),
          "aria-label": props.title,
        },
        [
          h("header", { class: "ui-cpc__head" }, [
            h("h3", { class: "ui-cpc__title", title: props.title, dir: "auto" }, [props.title]),
            props.onClose
              ? h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-cpc__icon-btn",
                    "aria-label": `Close ${props.title.toLowerCase()}`,
                    onClick: props.onClose,
                  },
                  { default: () => [Glyph({ d: ICONS.close })] },
                )
              : null,
          ]),
          h("div", { class: "ui-cpc__bar" }, [
            h(
              "div",
              { class: "ui-cpc__tabs", role: "tablist", "aria-label": "Filter comments" },
              (["all", "questions", "edits"] as Filter[]).map((key) =>
                h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    role: "tab",
                    "aria-selected": filter.value === key,
                    className: "ui-cpc__tab",
                    key,
                    onClick: () => {
                      filter.value = key;
                    },
                  },
                  {
                    default: () => [
                      TAB_LABELS[key],
                      key === "edits" && counts.value.edits > 0
                        ? h("span", { key: counts.value.edits, class: "ui-cpc__count" }, [
                            numberFormat.format(counts.value.edits),
                          ])
                        : null,
                    ],
                  },
                ),
              ),
            ),
            h("div", { class: "ui-cpc__sort" }, [
              h(
                Popover,
                {
                  open: menuOpen.value,
                  onOpenChange: setMenuOpen,
                },
                {
                  default: () => [
                    h(
                      PopoverTrigger,
                      {},
                      {
                        render: ({ props: partProps }: { props: Record<string, unknown> }) =>
                          h(
                            Button,
                            {
                              ...partProps,
                              unstyled: true,
                              type: "button",
                              // The trigger's own class has to survive: React merges
                              // `ui-popover__trigger` into the button through asChild, so
                              // overriding it here would drop the anchor the gate matches.
                              className: cn(
                                partProps.class as string | undefined,
                                "ui-cpc__icon-btn",
                              ),
                              "aria-label": "Sort comments",
                              "aria-haspopup": "menu",
                            },
                            { default: () => [Glyph({ d: ICONS.sort })] },
                          ),
                      },
                    ),
                    h(
                      PopoverContent,
                      {
                        unstyled: true,
                        inline: true,
                        className: "ui-cpc__menu",
                        role: "menu",
                        initialFocus: ".ui-cpc__menu-item[aria-checked='true']" as never,
                      },
                      {
                        default: () =>
                          [
                            { label: "Newest first", value: true },
                            { label: "Oldest first", value: false },
                          ].map((option) =>
                            h(
                              Button,
                              {
                                unstyled: true,
                                key: option.label,
                                type: "button",
                                role: "menuitemradio",
                                "aria-checked": newestFirst.value === option.value,
                                className: "ui-cpc__menu-item",
                                onClick: () => {
                                  newestFirst.value = option.value;
                                  menuOpen.value = false;
                                },
                              },
                              {
                                default: () => [
                                  option.label,
                                  newestFirst.value === option.value
                                    ? Glyph({ d: ICONS.check, className: "ui-cpc__menu-check" })
                                    : null,
                                ],
                              },
                            ),
                          ),
                      },
                    ),
                  ],
                },
              ),
            ]),
          ]),
          h("div", { class: "ui-cpc__morph", ref: morphRef }, [
            h("ul", { class: "ui-cpc__list", ref: listRef, "aria-live": "polite" }, [
              visible.value.length === 0
                ? h("li", { class: "ui-cpc__empty" }, [
                    filter.value === "questions"
                      ? "No open questions."
                      : filter.value === "edits"
                        ? "No edits to run."
                        : "No comments yet.",
                  ])
                : null,
              visible.value.map((comment) => {
                const edit = isEdit(comment);
                const run = runs.value[comment.id] ?? "idle";
                const done = resolved.value.has(comment.id);
                return h(
                  "li",
                  {
                    class: "ui-cpc__item",
                    "data-resolved": done ? "true" : undefined,
                    key: comment.id,
                  },
                  [
                    h("div", { class: "ui-cpc__meta" }, [
                      h(Avatar, { author: comment.author }),
                      h(
                        "span",
                        { class: "ui-cpc__name", title: comment.author.name, dir: "auto" },
                        [comment.author.name],
                      ),
                      h(
                        "time",
                        {
                          class: "ui-cpc__time",
                          dateTime: new Date(comment.createdAt).toISOString(),
                        },
                        [relativeTime(+comment.createdAt, now.value)],
                      ),
                      h(
                        Button,
                        {
                          unstyled: true,
                          type: "button",
                          className: "ui-cpc__resolve",
                          "aria-pressed": done,
                          "aria-label": done ? "Reopen comment" : "Resolve comment",
                          title: done ? "Reopen" : "Resolve",
                          onClick: () => toggleResolve(comment.id),
                        },
                        { default: () => [Glyph({ d: ICONS.resolve })] },
                      ),
                    ]),
                    h("p", { class: "ui-cpc__text", dir: "auto" }, [
                      edit
                        ? [
                            h("span", { class: "ui-cpc__command" }, ["/Edit"]),
                            " ",
                            comment.text.trim().replace(/^\/edit\s*/i, ""),
                          ]
                        : comment.text,
                    ]),
                    edit && !done
                      ? h("div", { class: "ui-cpc__actions" }, [
                          run === "done"
                            ? [
                                h("span", { class: "ui-cpc__done", role: "status" }, [
                                  Glyph({ d: ICONS.checkSolid, solid: true }),
                                  "Edit applied",
                                ]),
                                h(
                                  Button,
                                  {
                                    unstyled: true,
                                    type: "button",
                                    className: "ui-cpc__link",
                                    onClick: () => {
                                      runs.value = { ...runs.value, [comment.id]: "idle" };
                                    },
                                  },
                                  { default: () => ["Undo"] },
                                ),
                              ]
                            : h(
                                Button,
                                {
                                  unstyled: true,
                                  type: "button",
                                  className: "ui-cpc__btn",
                                  disabled: run === "running",
                                  onClick: () => void runEdit(comment),
                                },
                                {
                                  default: () =>
                                    run === "running"
                                      ? [
                                          h("span", {
                                            class: "ui-cpc__spinner",
                                            "aria-hidden": "true",
                                          }),
                                          h(
                                            "span",
                                            {
                                              class: "ui-cpc__shimmer",
                                              "data-text": "Running…",
                                            },
                                            ["Running…"],
                                          ),
                                        ]
                                      : [Glyph({ d: ICONS.play, solid: true }), "Run edit"],
                                },
                              ),
                        ])
                      : null,
                  ],
                );
              }),
            ]),
          ]),
          h("form", { class: "ui-cpc__composer", onSubmit: submit }, [
            h(Avatar, { author: props.currentUser }),
            h(Input, {
              unstyled: true,
              className: "ui-cpc__input",
              value: draft.value,
              onValueChange: (value: string) => {
                draft.value = value;
              },
              placeholder: "Add a comment or /edit…",
              "aria-label": "Add a comment",
            }),
            h(
              Button,
              {
                unstyled: true,
                type: "submit",
                className: "ui-cpc__send",
                "aria-label": "Send comment",
                disabled: !draft.value.trim(),
              },
              { default: () => [Glyph({ d: ICONS.up })] },
            ),
          ]),
        ],
      );
    };
  },
});
