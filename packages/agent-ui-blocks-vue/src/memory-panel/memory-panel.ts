import {
  cloneVNode,
  computed,
  defineComponent,
  h,
  isVNode,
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
import { Radio as UIRadio, RadioGroup as UIRadioGroup } from "@ui-sdk/vue/radio";
import { Switch as UISwitch } from "@ui-sdk/vue/switch";
import { useChange } from "../lib/use-change";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/memory-panel/memory-panel.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Input } from "@danzatsu/agent-ui-vue/input";
import { Textarea } from "@danzatsu/agent-ui-vue/textarea";

export interface Memory {
  id: string;
  text: string;
  category: string;
  source?: string;
  date?: string;
  paused?: boolean;
}

export interface MemoryPanelProps {
  memories: Memory[];
  onChange?: (memories: Memory[]) => void;
  onAdd?: (memory: Memory) => void;
  onEdit?: (id: string, text: string) => void;
  onPause?: (id: string, paused: boolean) => void;
  onForget?: (id: string) => void;
  onRestore?: (memory: Memory) => void;
  enabled?: boolean;
  defaultEnabled?: boolean;
  onEnabledChange?: (enabled: boolean) => void;
  categories?: string[];
  title?: string;
  maxHeight?: number;
  undoFor?: number;
  addedSource?: string;
  action?: { label: string; onClick: () => void };
  className?: string;
}

const LEAVE_MS = 320;

const today = () =>
  new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(Date.now());

const newMemoryId = (count: number) => `mem-${Date.now()}-${count}`;

function Glyph(children: VNode | VNode[], solid = false): VNode {
  return h(
    "svg",
    {
      viewBox: "0 0 16 16",
      class: "ui-mpc__glyph",
      "data-solid": solid ? "" : undefined,
      "aria-hidden": "true",
    },
    children,
  );
}

function InfoGlyph(solid?: boolean): VNode {
  return Glyph(
    h("path", {
      d: "M8 1.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13Zm0 5.4a.6.6 0 0 0-.6.6v3.6a.6.6 0 0 0 1.2 0V7.5a.6.6 0 0 0-.6-.6Zm0-2.3a.8.8 0 1 0 0 1.6.8.8 0 0 0 0-1.6Z",
      fillRule: "evenodd",
    }),
    solid,
  );
}

function SearchGlyph(): VNode {
  return Glyph(
    h("path", {
      d: "M7.2 11.9a4.7 4.7 0 1 0 0-9.4 4.7 4.7 0 0 0 0 9.4ZM10.6 10.6l2.9 2.9",
      fillRule: "evenodd",
    }),
  );
}

function CloseGlyph(): VNode {
  return Glyph(h("path", { d: "m4.5 4.5 7 7m0-7-7 7", fillRule: "evenodd" }));
}

function EditGlyph(): VNode {
  return Glyph(
    h("path", {
      d: "M9.8 3.7l2.5 2.5M3 13l.6-3 6.9-6.9a1.4 1.4 0 0 1 2 0l.4.4a1.4 1.4 0 0 1 0 2L6 12.4 3 13Z",
      fillRule: "evenodd",
    }),
  );
}

function PauseGlyph(): VNode {
  return Glyph(
    h("path", {
      d: "M4.5 3.5a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-9Zm4 0a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-9Z",
      fillRule: "evenodd",
    }),
    true,
  );
}

function PlayGlyph(): VNode {
  return Glyph(
    h("path", {
      d: "M4.8 2.9a.8.8 0 0 1 1.2-.7l7 5.1a.8.8 0 0 1 0 1.4l-7 5.1a.8.8 0 0 1-1.2-.7V2.9Z",
      fillRule: "evenodd",
    }),
    true,
  );
}

function TrashGlyph(): VNode {
  return Glyph(
    h("path", {
      d: "M2.5 4.5h11M6.5 4.5V3.2a.7.7 0 0 1 .7-.7h1.6a.7.7 0 0 1 .7.7v1.3M4 4.5l.6 8a1.1 1.1 0 0 0 1.1 1h4.6a1.1 1.1 0 0 0 1.1-1l.6-8M6.8 7.2v3.6M9.2 7.2v3.6",
      fillRule: "evenodd",
    }),
  );
}

function PlusGlyph(): VNode {
  return Glyph(h("path", { d: "M8 3.5v9M3.5 8h9", fillRule: "evenodd" }));
}

function UndoGlyph(): VNode {
  return Glyph(
    h("path", {
      d: "M6.3 3.4 3.1 6.6l3.2 3.2M3.4 6.6h4.9a4.1 4.1 0 0 1 0 8.2H5.6",
      fillRule: "evenodd",
    }),
  );
}

function ArrowGlyph(): VNode {
  return Glyph(h("path", { d: "M3.5 8h9M9 4.5 12.5 8 9 11.5", fillRule: "evenodd" }));
}

function cloneTree(node: unknown): VNode | VNode[] | string | number | null {
  if (Array.isArray(node)) return node.map(cloneTree) as VNode[];
  if (isVNode(node)) return cloneVNode(node, null, true);
  return node as string | number | null;
}

export const MemoryPanel = defineComponent({
  name: "MemoryPanel",
  inheritAttrs: false,
  props: {
    memories: { type: Array as PropType<Memory[]>, required: true },
    onChange: { type: Function as PropType<(memories: Memory[]) => void>, default: undefined },
    onAdd: { type: Function as PropType<(memory: Memory) => void>, default: undefined },
    onEdit: { type: Function as PropType<(id: string, text: string) => void>, default: undefined },
    onPause: {
      type: Function as PropType<(id: string, paused: boolean) => void>,
      default: undefined,
    },
    onForget: { type: Function as PropType<(id: string) => void>, default: undefined },
    onRestore: { type: Function as PropType<(memory: Memory) => void>, default: undefined },
    enabled: { type: Boolean, default: undefined },
    defaultEnabled: { type: Boolean, default: true },
    onEnabledChange: { type: Function as PropType<(enabled: boolean) => void>, default: undefined },
    categories: { type: Array as PropType<string[]>, default: undefined },
    title: { type: String, default: "Memory" },
    maxHeight: { type: Number, default: 360 },
    undoFor: { type: Number, default: 5000 },
    addedSource: { type: String, default: "You added" },
    action: {
      type: Object as PropType<{ label: string; onClick: () => void }>,
      default: undefined,
    },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const id = useId();
    const local = ref<Memory[]>(props.memories.map((memory) => ({ ...memory })));
    const [enabledNow, setEnabled] = useChange<boolean>(
      () => props.enabled,
      props.defaultEnabled,
      props.onEnabledChange,
    );
    const list = computed(() => (props.onChange ? props.memories : local.value));

    const groups = computed(() => {
      const next = [...(props.categories ?? [])];
      for (const memory of list.value) {
        if (!next.includes(memory.category)) next.push(memory.category);
      }
      return next;
    });
    const catOptions = computed(() => (groups.value.length > 0 ? groups.value : ["General"]));

    const filterIndex = ref<number | null>(null);
    const active = computed(() =>
      filterIndex.value !== null && filterIndex.value < groups.value.length
        ? filterIndex.value
        : null,
    );
    const editing = ref<string | null>(null);
    const draft = ref("");
    const adding = ref(false);
    const newText = ref("");
    const newHeight = ref(20);
    const addCategory = ref(catOptions.value[0] ?? "");
    const query = ref("");
    const searching = ref(false);
    const hot = ref<string | null>(null);
    const leaving = ref<Memory | null>(null);
    const forgotten = ref<{ memory: Memory; index: number } | null>(null);
    const outNode = shallowRef<VNode | VNode[] | string | number | null>(null);
    const chipsMore = ref(false);
    const catsMore = ref(false);

    const chipsRef = ref<HTMLElement | null>(null);
    const catsRef = ref<HTMLElement | null>(null);
    const panelRef = ref<HTMLElement | null>(null);
    let leaveTimer: ReturnType<typeof setTimeout> | undefined;
    let undoWindow: ReturnType<typeof setTimeout> | undefined;
    let restoredId: string | null = null;
    const editRef = ref<HTMLTextAreaElement | null>(null);
    const newRef = ref<HTMLTextAreaElement | null>(null);

    const focusIn = (selector: string) => {
      window.requestAnimationFrame(() => {
        panelRef.value?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
      });
    };

    const commit = (next: Memory[]) => {
      if (!props.onChange) local.value = next;
      props.onChange?.(next);
    };

    onScopeDispose(() => {
      clearTimeout(leaveTimer);
      clearTimeout(undoWindow);
    });

    let observer: ResizeObserver | undefined;
    let mutations: MutationObserver | undefined;
    const checkOverflow = () => {
      const chips = chipsRef.value;
      if (chips) chipsMore.value = chips.scrollWidth > chips.clientWidth + 1;
      const cats = catsRef.value;
      if (cats) catsMore.value = cats.scrollWidth > cats.clientWidth + 1;
    };
    onMounted(() => {
      checkOverflow();
      if (typeof ResizeObserver !== "undefined") observer = new ResizeObserver(checkOverflow);
      mutations = new MutationObserver(checkOverflow);
      for (const node of [chipsRef.value, catsRef.value]) {
        if (!node) continue;
        observer?.observe(node);
        mutations?.observe(node, {
          attributes: true,
          characterData: true,
          childList: true,
          subtree: true,
        });
      }
    });
    onScopeDispose(() => {
      observer?.disconnect();
      mutations?.disconnect();
    });

    watch(
      editing,
      (value) => {
        const field = editRef.value;
        if (value === null || !field) return;
        field.focus({ preventScroll: true });
        field.setSelectionRange(field.value.length, field.value.length);
      },
      { flush: "post" },
    );
    watch(
      adding,
      (value) => {
        if (value) newRef.value?.focus({ preventScroll: true });
      },
      { flush: "post" },
    );

    const beginEdit = (memory: Memory) => {
      adding.value = false;
      editing.value = memory.id;
      draft.value = memory.text;
    };

    const cancelEdit = () => {
      const closed = editing.value;
      editing.value = null;
      draft.value = "";
      if (closed !== null) {
        focusIn(`[data-memory="${CSS.escape(closed)}"] [data-act="edit"]`);
      }
    };

    const saveEdit = () => {
      if (editing.value === null) return;
      const text = draft.value.trim().replace(/\s+/g, " ");
      const current = list.value.find((memory) => memory.id === editing.value);
      editing.value = null;
      draft.value = "";
      if (!current || text.length === 0 || text === current.text) return;
      commit(list.value.map((memory) => (memory.id === current.id ? { ...memory, text } : memory)));
      props.onEdit?.(current.id, text);
      focusIn(`[data-memory="${CSS.escape(current.id)}"] [data-act="edit"]`);
    };

    const saveNew = () => {
      const text = newText.value.trim().replace(/\s+/g, " ");
      if (text.length === 0) return;
      const memory: Memory = {
        id: newMemoryId(list.value.length + 1),
        text,
        category: addCategory.value || "General",
        source: props.addedSource,
        date: today(),
      };
      commit([...list.value, memory]);
      props.onAdd?.(memory);
      if (active.value !== null && groups.value[active.value] !== memory.category)
        filterIndex.value = null;
      if (needle.value !== "") query.value = "";
      adding.value = false;
      newText.value = "";
      newHeight.value = 20;
      focusIn(".ui-mpc__add");
    };

    const cancelNew = () => {
      adding.value = false;
      newText.value = "";
      newHeight.value = 20;
      focusIn(".ui-mpc__add");
    };

    const pause = (memory: Memory) => {
      commit(
        list.value.map((candidate) =>
          candidate.id === memory.id ? { ...candidate, paused: !memory.paused } : candidate,
        ),
      );
      props.onPause?.(memory.id, !memory.paused);
    };

    const forget = (memory: Memory) => {
      if (leaving.value?.id === memory.id) return;
      const index = list.value.findIndex((candidate) => candidate.id === memory.id);
      props.onForget?.(memory.id);
      leaving.value = memory;
      clearTimeout(leaveTimer);
      clearTimeout(undoWindow);
      leaveTimer = setTimeout(() => {
        commit(list.value.filter((candidate) => candidate.id !== memory.id));
        leaving.value = null;
        forgotten.value = { memory, index };
        undoWindow = setTimeout(() => {
          forgotten.value = null;
        }, props.undoFor);
      }, LEAVE_MS);
    };

    const restore = () => {
      if (!forgotten.value) return;
      const next = list.value.some((memory) => memory.id === forgotten.value!.memory.id)
        ? list.value
        : [
            ...list.value.slice(0, forgotten.value.index),
            forgotten.value.memory,
            ...list.value.slice(forgotten.value.index),
          ];
      commit(next);
      props.onRestore?.(forgotten.value.memory);
      restoredId = forgotten.value.memory.id;
      if (active.value !== null && groups.value[active.value] !== forgotten.value.memory.category)
        filterIndex.value = null;
      clearTimeout(undoWindow);
      forgotten.value = null;
    };

    const needle = computed(() => query.value.trim().toLowerCase());
    const matches = (memory: Memory) =>
      needle.value === "" ||
      memory.text.toLowerCase().includes(needle.value) ||
      memory.category.toLowerCase().includes(needle.value);
    const visibleCount = computed(
      () =>
        list.value.filter(
          (memory) =>
            (active.value === null || groups.value[active.value] === memory.category) &&
            matches(memory) &&
            memory.id !== leaving.value?.id &&
            memory.id !== forgotten.value?.memory.id,
        ).length,
    );
    const total = computed(() => list.value.length);
    const pausedCount = computed(() => list.value.filter((memory) => memory.paused).length);
    const hotMemory = computed(() =>
      hot.value === null ? null : (list.value.find((memory) => memory.id === hot.value) ?? null),
    );

    const linkedCategory = computed(() => (hotMemory.value ? hotMemory.value.category : null));
    const chipGroups = computed(() =>
      groups.value.filter((group) => list.value.some((memory) => memory.category === group)),
    );
    const closeSearch = () => {
      searching.value = false;
      query.value = "";
      focusIn(".ui-mpc__search-open");
    };

    let lastCaption = { key: "", node: null as unknown };

    watch(
      outNode,
      (value, _, onCleanup) => {
        if (value === null) return;
        const timer = setTimeout(() => {
          outNode.value = null;
        }, 260);
        onCleanup(() => clearTimeout(timer));
      },
      { flush: "post" },
    );

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const on = enabledNow();
      const activeIndex = active.value;
      const hotValue = hotMemory.value;
      const leavingValue = leaving.value;
      const forgottenValue = forgotten.value;

      let caption: VNodeChild;
      let captionKey: string;
      if (forgottenValue) {
        caption = h("span", { class: "ui-mpc__forgot" }, [
          h("span", { class: "ui-mpc__flat" }, "Forgot "),
          h("span", { class: "ui-mpc__quote" }, `“${forgottenValue.memory.text}”`),
        ]);
        captionKey = `f:${forgottenValue.memory.id}`;
      } else if (editing.value !== null) {
        caption = "Enter to save · Esc to cancel";
        captionKey = "editing";
      } else if (adding.value) {
        caption = "Pick a category · Enter to save";
        captionKey = "adding";
      } else if (hotValue) {
        caption = [
          h("b", null, hotValue.category || "Other"),
          " · ",
          on
            ? hotValue.paused
              ? "paused, not used in answers"
              : "used in answers"
            : "memory is off",
        ];
        captionKey = `hot-${hotValue.id}-${hotValue.paused ? 1 : 0}-${on ? 1 : 0}`;
      } else if (!on) {
        caption = "Memory is off";
        captionKey = "off";
      } else {
        caption = [
          h("b", null, total.value),
          ` ${total.value === 1 ? "memory" : "memories"}`,
          pausedCount.value > 0 ? [" · ", `${pausedCount.value} paused`] : null,
        ];
        captionKey = `c:${total.value}-${pausedCount.value}`;
      }

      let out: VNode | VNode[] | string | number | null = null;
      if (lastCaption.key !== captionKey) {
        outNode.value = lastCaption.node as VNode | VNode[] | string | number | null;
        lastCaption = { key: captionKey, node: cloneTree(caption) };
      }
      out = outNode.value;

      const visibleRows = visibleCount.value;
      const needleValue = needle.value;

      return h(
        "div",
        {
          ...rest,
          ref: panelRef,
          role: "group",
          "aria-labelledby": `${id}-title`,
          class: cn("ui-mpc", props.className, attrClass as string | undefined),
          style: withVars({ "--ui-mpc-max": `${props.maxHeight}px` }),
          "data-off": on ? undefined : "",
        },
        [
          h("div", { class: "ui-mpc__card" }, [
            h("div", { class: "ui-mpc__head" }, [
              h(
                "span",
                { id: `${id}-title`, class: "ui-mpc__title", title: props.title },
                props.title,
              ),
              h("span", { class: "ui-mpc__count", "aria-hidden": "true" }, total.value),
              h(
                UISwitch,
                {
                  checked: on,
                  onCheckedChange: setEnabled,
                  "aria-controls": `${id}-note`,
                },
                {
                  default: () => [
                    h("span", { class: "ui-mpc__switch-label" }, "Use memory"),
                    h("span", { class: "ui-mpc__track", "aria-hidden": "true" }, [
                      h("span", { class: "ui-mpc__knob" }),
                    ]),
                  ],
                  render: ({
                    props: partProps,
                    children,
                  }: {
                    props: Record<string, unknown>;
                    children: VNode | VNode[] | null;
                  }) =>
                    h(
                      Button,
                      { ...partProps, unstyled: true, type: "button", className: "ui-mpc__switch" },
                      children as never,
                    ),
                },
              ),
            ]),
            h(
              "div",
              {
                id: `${id}-note`,
                class: "ui-mpc__fold",
                "data-open": on ? undefined : "",
                inert: on ? "" : undefined,
              },
              [
                h("div", { class: "ui-mpc__clip" }, [
                  h("p", { class: "ui-mpc__note" }, [
                    InfoGlyph(true),
                    h(
                      "span",
                      null,
                      "The assistant won't use or save memories in new chats. Nothing here is deleted.",
                    ),
                  ]),
                ]),
              ],
            ),
            h(
              "div",
              { class: "ui-mpc__filters", "data-searching": searching.value ? "" : undefined },
              [
                h(
                  UIRadioGroup,
                  {
                    value: activeIndex === null ? "all" : String(activeIndex),
                    onValueChange: (next: string | null) => {
                      filterIndex.value = next === "all" ? null : Number(next);
                    },
                  },
                  {
                    default: () => [
                      h(
                        UIRadio,
                        { value: "all" },
                        {
                          default: () => [
                            "All",
                            h("span", { class: "ui-mpc__chip-count" }, total.value),
                          ],
                          render: ({
                            props: partProps,
                            children,
                          }: {
                            props: Record<string, unknown>;
                            children: VNode | VNode[] | null;
                          }) =>
                            h(
                              Button,
                              {
                                ...partProps,
                                unstyled: true,
                                type: "button",
                                className: "ui-mpc__chip",
                              },
                              children as never,
                            ),
                        },
                      ),
                      ...chipGroups.value.map((group) => {
                        const index = groups.value.indexOf(group);
                        return h(
                          UIRadio,
                          { value: String(index), key: group },
                          {
                            default: () => [
                              group || "Other",
                              h(
                                "span",
                                { class: "ui-mpc__chip-count" },
                                list.value.filter((memory) => memory.category === group).length,
                              ),
                            ],
                            render: ({
                              props: partProps,
                              children,
                            }: {
                              props: Record<string, unknown>;
                              children: VNode | VNode[] | null;
                            }) =>
                              h(
                                Button,
                                {
                                  ...partProps,
                                  unstyled: true,
                                  type: "button",
                                  className: "ui-mpc__chip",
                                  "data-linked": linkedCategory.value === group ? "" : undefined,
                                },
                                children as never,
                              ),
                          },
                        );
                      }),
                    ],
                    render: ({
                      props: partProps,
                      children,
                    }: {
                      props: Record<string, unknown>;
                      children: VNode | VNode[] | null;
                    }) =>
                      h(
                        "div",
                        {
                          ...partProps,
                          ref: chipsRef,
                          class: cn("ui-mpc__chips", partProps.class as string | undefined),
                          "aria-label": "Category",
                          "data-more": chipsMore.value ? "" : undefined,
                          inert: searching.value ? "" : undefined,
                        },
                        children as never,
                      ),
                  },
                ),
                h("div", { class: "ui-mpc__search", inert: searching.value ? undefined : "" }, [
                  SearchGlyph(),
                  h(Input, {
                    unstyled: true,
                    className: "ui-mpc__input",
                    placeholder: "Search memories",
                    "aria-label": "Search memories",
                    type: "text",
                    value: query.value,
                    onInput: (event: Event) => {
                      query.value = (event.target as HTMLInputElement).value;
                    },
                    onKeydown: (event: KeyboardEvent) => {
                      if (event.key === "Escape") {
                        event.stopPropagation();
                        closeSearch();
                      }
                    },
                  }),
                  h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-mpc__icon",
                      "aria-label": "Close search",
                      onClick: closeSearch,
                    },
                    () => [CloseGlyph()],
                  ),
                ]),
                h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-mpc__icon ui-mpc__search-open",
                    "aria-label": "Search memories",
                    "aria-expanded": searching.value,
                    onClick: () => {
                      searching.value = true;
                      focusIn(".ui-mpc__input");
                    },
                  },
                  () => [SearchGlyph()],
                ),
              ],
            ),
            h("div", { class: "ui-mpc__list" }, [
              ...groups.value.map((group, groupIndex) => {
                const open = activeIndex === null || activeIndex === groupIndex;
                return h(
                  "section",
                  {
                    class: "ui-mpc__fold",
                    key: group,
                    "data-open": open ? "" : undefined,
                    inert: open ? undefined : "",
                    "aria-label": group || "Other",
                  },
                  [
                    h("div", { class: "ui-mpc__clip" }, [
                      h("h3", { class: "ui-mpc__group", dir: "auto" }, group || "Other"),
                      h(
                        "ul",
                        { class: "ui-mpc__items" },
                        list.value
                          .filter((memory) => memory.category === group)
                          .map((memory) => {
                            const isLeaving = leavingValue?.id === memory.id;
                            const gone = isLeaving || forgottenValue?.memory.id === memory.id;
                            const rowOpen = !gone && matches(memory);
                            const isEditing = editing.value === memory.id;
                            return h(
                              "li",
                              {
                                class: "ui-mpc__fold ui-mpc__fold--row",
                                key: memory.id,
                                "data-open": rowOpen ? "" : undefined,
                                "data-leaving": isLeaving ? "" : undefined,
                                inert: rowOpen ? undefined : "",
                                ref: (element: unknown) => {
                                  const node = element as HTMLElement | null;
                                  if (node && restoredId === memory.id) {
                                    restoredId = null;
                                    node.scrollIntoView({ block: "nearest" });
                                  }
                                },
                              },
                              [
                                h("div", { class: "ui-mpc__clip" }, [
                                  h(
                                    "div",
                                    {
                                      class: "ui-mpc__item",
                                      "data-memory": memory.id,
                                      "data-paused": memory.paused ? "" : undefined,
                                      "data-editing": isEditing ? "" : undefined,
                                      "data-hot": hot.value === memory.id ? "" : undefined,
                                      onPointerenter: (event: PointerEvent) => {
                                        if (event.pointerType === "mouse") hot.value = memory.id;
                                      },
                                      onFocusin: () => {
                                        hot.value = memory.id;
                                      },
                                      onFocusout: (event: FocusEvent) => {
                                        const current = event.currentTarget as HTMLElement;
                                        if (
                                          !event.relatedTarget ||
                                          !current.contains(event.relatedTarget as Node)
                                        ) {
                                          if (hot.value === memory.id) hot.value = null;
                                        }
                                      },
                                    },
                                    [
                                      isEditing
                                        ? h(Textarea, {
                                            unstyled: true,
                                            ref: (node: unknown) => {
                                              const instance = node as {
                                                $el?: HTMLTextAreaElement;
                                              } | null;
                                              editRef.value =
                                                instance?.$el ??
                                                (node as HTMLTextAreaElement | null);
                                            },
                                            className: "ui-mpc__edit",
                                            rows: 1,
                                            dir: "auto",
                                            "aria-label": "Edit memory",
                                            value: draft.value,
                                            onInput: (event: Event) => {
                                              draft.value = (
                                                event.target as HTMLTextAreaElement
                                              ).value;
                                            },
                                            onKeydown: (event: KeyboardEvent) => {
                                              if (event.key === "Enter" && !event.shiftKey) {
                                                event.preventDefault();
                                                saveEdit();
                                              } else if (event.key === "Escape") {
                                                event.preventDefault();
                                                cancelEdit();
                                              }
                                            },
                                          })
                                        : h(
                                            "p",
                                            { class: "ui-mpc__text", dir: "auto" },
                                            memory.text,
                                          ),
                                      h("div", { class: "ui-mpc__meta" }, [
                                        memory.source || memory.date
                                          ? h("span", { class: "ui-mpc__source" }, [
                                              memory.source
                                                ? h(
                                                    "span",
                                                    {
                                                      class: "ui-mpc__source-name",
                                                      dir: "auto",
                                                      title: memory.source,
                                                    },
                                                    memory.source,
                                                  )
                                                : null,
                                              memory.source && memory.date
                                                ? h("span", { class: "ui-mpc__dot" }, " · ")
                                                : null,
                                              memory.date
                                                ? h("span", { class: "ui-mpc__date" }, memory.date)
                                                : null,
                                            ])
                                          : null,
                                        isEditing
                                          ? h(
                                              "span",
                                              { class: "ui-mpc__acts ui-mpc__acts--edit" },
                                              [
                                                h(
                                                  Button,
                                                  {
                                                    unstyled: true,
                                                    type: "button",
                                                    className: "ui-mpc__text-btn",
                                                    onClick: cancelEdit,
                                                  },
                                                  () => "Cancel",
                                                ),
                                                h(
                                                  Button,
                                                  {
                                                    unstyled: true,
                                                    type: "button",
                                                    className:
                                                      "ui-mpc__text-btn ui-mpc__text-btn--main",
                                                    disabled: draft.value.trim().length === 0,
                                                    onClick: saveEdit,
                                                  },
                                                  () => "Save",
                                                ),
                                              ],
                                            )
                                          : [
                                              h(
                                                "span",
                                                {
                                                  class: "ui-mpc__tag",
                                                  "aria-hidden": !memory.paused,
                                                  "data-on": memory.paused ? "" : undefined,
                                                },
                                                "Paused",
                                              ),
                                              h("span", { class: "ui-mpc__acts" }, [
                                                h(
                                                  Button,
                                                  {
                                                    unstyled: true,
                                                    type: "button",
                                                    className: "ui-mpc__icon",
                                                    "data-act": "edit",
                                                    "aria-label": `Edit “${memory.text}”`,
                                                    title: "Edit",
                                                    onClick: () => beginEdit(memory),
                                                  },
                                                  () => [EditGlyph()],
                                                ),
                                                h(
                                                  Button,
                                                  {
                                                    unstyled: true,
                                                    type: "button",
                                                    className: "ui-mpc__icon",
                                                    "data-act": "pause",
                                                    "aria-label": `${memory.paused ? "Resume" : "Pause"} “${memory.text}”`,
                                                    title: memory.paused ? "Resume" : "Pause",
                                                    onClick: () => pause(memory),
                                                  },
                                                  () => [
                                                    h("span", { class: "ui-mpc__icon-swap" }, [
                                                      memory.paused ? PlayGlyph() : PauseGlyph(),
                                                    ]),
                                                  ],
                                                ),
                                                h(
                                                  Button,
                                                  {
                                                    unstyled: true,
                                                    type: "button",
                                                    className: "ui-mpc__icon ui-mpc__icon--forget",
                                                    "data-act": "forget",
                                                    "aria-label": `Forget “${memory.text}”`,
                                                    title: "Forget",
                                                    onClick: () => forget(memory),
                                                  },
                                                  () => [TrashGlyph()],
                                                ),
                                              ]),
                                            ],
                                      ]),
                                    ],
                                  ),
                                ]),
                              ],
                            );
                          }),
                      ),
                    ]),
                  ],
                );
              }),
              h(
                "div",
                {
                  class: "ui-mpc__fold",
                  "data-open": visibleRows === 0 ? "" : undefined,
                  inert: visibleRows !== 0 ? "" : undefined,
                },
                [
                  h("div", { class: "ui-mpc__clip" }, [
                    h(
                      "p",
                      { class: "ui-mpc__empty", dir: "auto" },
                      total.value === 0
                        ? "Nothing remembered yet"
                        : needleValue !== ""
                          ? `No memory mentions “${query.value.trim()}”`
                          : "No memories here",
                    ),
                  ]),
                ],
              ),
            ]),
            h("div", { class: "ui-mpc__bottom" }, [
              h(
                "div",
                {
                  class: "ui-mpc__fold",
                  "data-open": adding.value ? undefined : "",
                  inert: adding.value ? "" : undefined,
                },
                [
                  h("div", { class: "ui-mpc__clip" }, [
                    h(
                      Button,
                      {
                        unstyled: true,
                        type: "button",
                        className: "ui-mpc__add",
                        "aria-expanded": adding.value,
                        "aria-controls": `${id}-new`,
                        onClick: () => {
                          adding.value = true;
                          editing.value = null;
                          newText.value = "";
                          newHeight.value = 20;
                          addCategory.value =
                            groups.value[activeIndex ?? 0] ?? catOptions.value[0] ?? "General";
                        },
                      },
                      () => [PlusGlyph(), "New memory"],
                    ),
                  ]),
                ],
              ),
              h(
                "div",
                {
                  id: `${id}-new`,
                  class: "ui-mpc__fold",
                  "data-open": adding.value ? "" : undefined,
                  inert: adding.value ? undefined : "",
                },
                [
                  h("div", { class: "ui-mpc__clip" }, [
                    h("div", { class: "ui-mpc__new" }, [
                      h(Textarea, {
                        unstyled: true,
                        ref: (node: unknown) => {
                          const instance = node as { $el?: HTMLTextAreaElement } | null;
                          newRef.value = instance?.$el ?? (node as HTMLTextAreaElement | null);
                        },
                        className: "ui-mpc__edit ui-mpc__edit--new",
                        rows: 1,
                        placeholder: "Something the assistant should remember…",
                        dir: "auto",
                        "aria-label": "New memory",
                        style: { height: `${newHeight.value}px` },
                        value: newText.value,
                        onInput: (event: Event) => {
                          const target = event.target as HTMLTextAreaElement;
                          newText.value = target.value;
                          newHeight.value = Math.max(20, target.scrollHeight);
                        },
                        onKeydown: (event: KeyboardEvent) => {
                          if (event.key === "Enter" && !event.shiftKey) {
                            event.preventDefault();
                            saveNew();
                          } else if (event.key === "Escape") {
                            event.preventDefault();
                            cancelNew();
                          }
                        },
                      }),
                      h("div", { class: "ui-mpc__new-row" }, [
                        h(
                          UIRadioGroup,
                          {
                            value: String(Math.max(0, catOptions.value.indexOf(addCategory.value))),
                            onValueChange: (next: string | null) => {
                              addCategory.value = catOptions.value[Number(next)] ?? "";
                            },
                          },
                          {
                            default: () =>
                              catOptions.value.map((group, index) =>
                                h(
                                  UIRadio,
                                  { value: String(index), key: group },
                                  {
                                    default: () => [
                                      h(
                                        "span",
                                        { class: "ui-mpc__cat-label", dir: "auto" },
                                        group || "Other",
                                      ),
                                    ],
                                    render: ({
                                      props: partProps,
                                      children,
                                    }: {
                                      props: Record<string, unknown>;
                                      children: VNode | VNode[] | null;
                                    }) =>
                                      h(
                                        Button,
                                        {
                                          ...partProps,
                                          unstyled: true,
                                          type: "button",
                                          className: "ui-mpc__cat",
                                          title: group || "Other",
                                        },
                                        children as never,
                                      ),
                                  },
                                ),
                              ),
                            render: ({
                              props: partProps,
                              children,
                            }: {
                              props: Record<string, unknown>;
                              children: VNode | VNode[] | null;
                            }) =>
                              h(
                                "div",
                                {
                                  ...partProps,
                                  ref: catsRef,
                                  class: cn("ui-mpc__cats", partProps.class as string | undefined),
                                  "aria-label": "Category of the new memory",
                                  "data-more": catsMore.value ? "" : undefined,
                                },
                                children as never,
                              ),
                          },
                        ),
                        h("span", { class: "ui-mpc__acts ui-mpc__acts--edit" }, [
                          h(
                            Button,
                            {
                              unstyled: true,
                              type: "button",
                              className: "ui-mpc__text-btn",
                              onClick: cancelNew,
                            },
                            () => "Cancel",
                          ),
                          h(
                            Button,
                            {
                              unstyled: true,
                              type: "button",
                              className: "ui-mpc__text-btn ui-mpc__text-btn--main",
                              disabled: newText.value.trim().length === 0,
                              onClick: saveNew,
                            },
                            () => "Save",
                          ),
                        ]),
                      ]),
                    ]),
                  ]),
                ],
              ),
            ]),
            h("div", { class: "ui-mpc__foot" }, [
              h("span", { class: "ui-mpc__caption", "aria-live": "polite" }, [
                h("span", { class: "ui-mpc__swap" }, [
                  out
                    ? h("span", { class: "ui-mpc__swap-item", "data-out": "" }, [
                        out as VNode | VNode[] | string | number,
                      ])
                    : null,
                  h("span", { class: "ui-mpc__swap-item", key: captionKey }, [caption]),
                ]),
              ]),
              forgottenValue
                ? h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-mpc__action ui-mpc__action--undo",
                      onClick: restore,
                    },
                    () => [UndoGlyph(), "Undo"],
                  )
                : props.action
                  ? h(
                      Button,
                      {
                        unstyled: true,
                        type: "button",
                        className: "ui-mpc__action",
                        onClick: props.action.onClick,
                      },
                      () => [
                        h("span", { class: "ui-mpc__action-label" }, props.action!.label),
                        ArrowGlyph(),
                      ],
                    )
                  : null,
            ]),
          ]),
        ],
      );
    };
  },
});
