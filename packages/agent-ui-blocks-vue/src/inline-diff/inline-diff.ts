import {
  computed,
  defineComponent,
  h,
  shallowRef,
  watch,
  type CSSProperties,
  type PropType,
  type VNode,
} from "vue";
import { announce } from "@ui-sdk/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/inline-diff/inline-diff.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type DiffSegment =
  | { type: "equal"; text: string }
  | { type: "change"; remove: string; insert: string };

export type DiffDecision = "accepted" | "rejected";

export interface InlineDiffHandle {
  highlight: (index: number | null) => void;
  accept: (index: number) => void;
  reject: (index: number) => void;
  acceptAll: () => void;
  rejectAll: () => void;
  undo: () => void;
  reset: () => void;
}

export interface InlineDiffProps {
  original?: string;
  suggested?: string;
  changes?: DiffSegment[];
  onChange?: (text: string) => void;
  onDone?: (text: string) => void;
  label?: string;
  className?: string;
}

const TOKEN = /\S+\s*/g;

export function diffWords(original: string, suggested: string): DiffSegment[] {
  const left = original.match(TOKEN) ?? [];
  const right = suggested.match(TOKEN) ?? [];
  const rows = left.length;
  const cols = right.length;
  const table: number[][] = Array.from({ length: rows + 1 }, () =>
    Array.from({ length: cols + 1 }, () => 0),
  );

  for (let row = rows - 1; row >= 0; row -= 1) {
    for (let column = cols - 1; column >= 0; column -= 1) {
      table[row]![column] =
        left[row] === right[column]
          ? (table[row + 1]?.[column + 1] ?? 0) + 1
          : Math.max(table[row + 1]?.[column] ?? 0, table[row]?.[column + 1] ?? 0);
    }
  }

  const segments: DiffSegment[] = [];
  let remove = "";
  let insert = "";

  const flush = () => {
    if (remove.length > 0 || insert.length > 0) {
      segments.push({ type: "change", remove, insert });
      remove = "";
      insert = "";
    }
  };

  const equal = (text: string) => {
    flush();
    const last = segments.at(-1);
    if (last?.type === "equal") last.text += text;
    else segments.push({ type: "equal", text });
  };

  let row = 0;
  let column = 0;
  while (row < rows && column < cols) {
    if (left[row] === right[column]) {
      equal(left[row] ?? "");
      row += 1;
      column += 1;
    } else if ((table[row + 1]?.[column] ?? 0) >= (table[row]?.[column + 1] ?? 0)) {
      remove += left[row] ?? "";
      row += 1;
    } else {
      insert += right[column] ?? "";
      column += 1;
    }
  }
  while (row < rows) {
    remove += left[row] ?? "";
    row += 1;
  }
  while (column < cols) {
    insert += right[column] ?? "";
    column += 1;
  }
  flush();

  return liftSpaces(segments);
}

/** Tokens carry their trailing whitespace, so move it into the neighbouring equal run. */
function liftSpaces(segments: DiffSegment[]): DiffSegment[] {
  const result: DiffSegment[] = [];
  segments.forEach((segment, index) => {
    if (segment.type === "equal") {
      result.push({ ...segment });
      return;
    }
    const remove = segment.remove.replace(/\s+$/, "");
    const insert = segment.insert.replace(/\s+$/, "");
    const space = /\s+$/.exec(segment.remove)?.[0] ?? /\s+$/.exec(segment.insert)?.[0] ?? "";
    result.push({ type: "change", remove, insert });
    if (space.length > 0) {
      const following = segments[index + 1];
      if (following?.type === "equal") following.text = space + following.text.replace(/^\s+/, "");
      else result.push({ type: "equal", text: space });
    }
  });
  return result;
}

function pendingIndexes(changes: DiffSegment[], decisions: Record<number, DiffDecision>): number[] {
  const pending: number[] = [];
  changes.forEach((change, index) => {
    if (change.type === "change" && decisions[index] === undefined) pending.push(index);
  });
  return pending;
}

function labelOf(segment: { remove: string; insert: string }): string {
  const remove = segment.remove.trim();
  const insert = segment.insert.trim();
  if (remove.length > 0 && insert.length > 0) return `replace “${remove}” with “${insert}”`;
  if (remove.length > 0) return `remove “${remove}”`;
  return `add “${insert}”`;
}

const reducedMotion = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function SparkIcon(): VNode {
  return h("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" }, [
    h("path", {
      d: "M8 1.75c.3 2.9 1.35 3.95 4.25 4.25-2.9.3-3.95 1.35-4.25 4.25C7.7 7.35 6.65 6.3 3.75 6 6.65 5.7 7.7 4.65 8 1.75Z",
    }),
    h("path", {
      d: "M12.5 10.25c.15 1.25.6 1.7 1.75 1.75-1.15.15-1.6.6-1.75 1.75-.15-1.15-.6-1.6-1.75-1.75 1.15-.05 1.6-.5 1.75-1.75Z",
    }),
  ]);
}

const unwrapElement = (value: unknown): HTMLElement | null => {
  if (!value) return null;
  const candidate = value as { $el?: unknown };
  const element = (candidate.$el ?? value) as HTMLElement | undefined;
  return element && typeof (element as HTMLElement).nodeType === "number" ? element : null;
};

export const InlineDiff = defineComponent({
  name: "InlineDiff",
  inheritAttrs: false,
  props: {
    original: { type: String, default: "" },
    suggested: { type: String, default: "" },
    changes: { type: Array as PropType<DiffSegment[]>, default: undefined },
    onChange: { type: Function as PropType<(text: string) => void>, default: undefined },
    onDone: { type: Function as PropType<(text: string) => void>, default: undefined },
    label: { type: String, default: undefined },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs, expose }) {
    const segments: DiffSegment[] = props.changes ?? diffWords(props.original, props.suggested);
    const decisions = shallowRef<Record<number, DiffDecision>>({});
    const highlight = shallowRef<number | null>(null);
    const history = shallowRef<number[][]>([]);
    const message = shallowRef("");
    const placement = shallowRef<{ left: number; top: number; below: boolean } | null>(null);
    const snap = shallowRef(true);
    const focusTick = shallowRef(0);
    const wasOpen = { value: null as number | null };
    const pendingFocus = { value: null as "undo" | number | null };
    const changeRefs: Array<HTMLSpanElement | null> = [];
    const cardRef = shallowRef<HTMLElement | null>(null);
    const drawerRef = shallowRef<HTMLDivElement | null>(null);
    const undoRef = shallowRef<HTMLElement | null>(null);

    const pending = computed(() => pendingIndexes(segments, decisions.value));
    const total = computed(() => segments.filter((segment) => segment.type === "change").length);
    const changeIndexes = computed(() => {
      const list: number[] = [];
      segments.forEach((segment, index) => {
        if (segment.type === "change") list.push(index);
      });
      return list;
    });
    const ordinals = computed(() => {
      const result: number[] = [];
      let count = 0;
      for (const segment of segments) {
        result.push(segment.type === "change" ? (count += 1) : count);
      }
      return result;
    });
    const reviewed = computed(() => total.value > 0 && pending.value.length === 0);

    const textOf = (next: Record<number, DiffDecision>) =>
      segments
        .map((segment, index) => {
          if (segment.type === "equal") return segment.text;
          return next[index] === "accepted" ? segment.insert : segment.remove;
        })
        .join("");

    const emit = (next: Record<number, DiffDecision>) => {
      props.onChange?.(textOf(next));
      if (pendingIndexes(segments, next).length === 0) props.onDone?.(textOf(next));
    };

    const speak = (text: string) => {
      message.value = text;
      announce(text);
    };

    const decide = (index: number, decision: DiffDecision) => {
      const segment = segments[index];
      if (!segment || segment.type !== "change") return;
      const next = { ...decisions.value, [index]: decision };
      decisions.value = next;
      history.value = [...history.value, [index]];
      highlight.value = null;
      const left = pendingIndexes(segments, next).length;
      speak(
        `${decision === "accepted" ? "Accepted" : "Rejected"} ${labelOf(segment)}. ${
          left === 0 ? "Nothing left." : `${left} left.`
        }`,
      );
      emit(next);
      if (left === 0) {
        pendingFocus.value = "undo";
        focusTick.value += 1;
        return;
      }
      const after = pendingIndexes(segments, next).find((candidate) => candidate > index);
      const target = after ?? pendingIndexes(segments, next)[0];
      pendingFocus.value = target ?? "undo";
      focusTick.value += 1;
    };

    const undo = () => {
      const last = history.value.at(-1);
      if (!last || last.length === 0) return;
      const next = { ...decisions.value };
      for (const index of last) delete next[index];
      decisions.value = next;
      history.value = history.value.slice(0, -1);
      pendingFocus.value = Math.min(...last);
      focusTick.value += 1;
      const left = pendingIndexes(segments, next).length;
      speak(`Undone. ${left === 0 ? "Nothing left." : `${left} left.`}`);
      props.onChange?.(textOf(next));
    };

    const decideAll = (decision: DiffDecision) => {
      const targets = pendingIndexes(segments, decisions.value);
      if (targets.length === 0) return;
      const next = { ...decisions.value };
      for (const index of targets) next[index] = decision;
      decisions.value = next;
      history.value = [...history.value, targets];
      highlight.value = null;
      pendingFocus.value = "undo";
      focusTick.value += 1;
      speak(`${decision === "accepted" ? "Accepted" : "Rejected"} all. Nothing left.`);
      emit(next);
    };

    expose({
      highlight: (index: number | null) =>
        (highlight.value = index === null ? null : (changeIndexes.value[index] ?? null)),
      accept: (index: number) => {
        const change = changeIndexes.value[index];
        if (change !== undefined) decide(change, "accepted");
      },
      reject: (index: number) => {
        const change = changeIndexes.value[index];
        if (change !== undefined) decide(change, "rejected");
      },
      acceptAll: () => decideAll("accepted"),
      rejectAll: () => decideAll("rejected"),
      undo,
      reset: () => {
        decisions.value = {};
        history.value = [];
        highlight.value = null;
        message.value = "";
      },
    } satisfies InlineDiffHandle);

    watch(
      focusTick,
      () => {
        if (focusTick.value === 0) return;
        const target = pendingFocus.value;
        if (target === null) return;
        pendingFocus.value = null;
        if (target === "undo") undoRef.value?.focus();
        else changeRefs[target]?.focus();
      },
      { flush: "post" },
    );

    watch(
      highlight,
      () => {
        const card = cardRef.value;
        const drawer = drawerRef.value;
        const change = highlight.value === null ? null : changeRefs[highlight.value];
        if (highlight.value === null || !card || !drawer || !change) {
          if (highlight.value === null) {
            wasOpen.value = null;
          }
          return;
        }
        if (wasOpen.value === null) {
          const width = drawer.offsetWidth;
          const height = drawer.offsetHeight;
          const cardBox = card.getBoundingClientRect();
          const changeBox = change.getBoundingClientRect();
          let left = changeBox.left - cardBox.left + changeBox.width / 2 - width / 2;
          left = Math.max(4, Math.min(left, cardBox.width - width - 4));
          const above = changeBox.top - cardBox.top - height - 6;
          const below = above < 0;
          placement.value = {
            left,
            top: below ? changeBox.bottom - cardBox.top + 6 : above,
            below,
          };
          snap.value = true;
        } else {
          snap.value = false;
        }
        wasOpen.value = highlight.value;
      },
      { flush: "post" },
    );

    const step = (delta: number) => {
      if (pending.value.length === 0) return;
      const current = highlight.value === null ? -1 : pending.value.indexOf(highlight.value);
      const base = current === -1 ? (delta > 0 ? -1 : 0) : current;
      const index = pending.value[(base + delta + pending.value.length) % pending.value.length];
      if (index === undefined) return;
      const active = document.activeElement;
      const inChange = active instanceof HTMLElement && active.classList.contains("ui-dfc__chg");
      highlight.value = index;
      if (inChange) changeRefs[index]?.focus();
      const change = changeRefs[index];
      if (change && typeof change.scrollIntoView === "function") {
        change.scrollIntoView({
          block: "nearest",
          behavior: reducedMotion() ? "auto" : "smooth",
        });
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      const inChange = target instanceof HTMLElement && target.classList.contains("ui-dfc__chg");
      if (event.key === "Escape") {
        highlight.value = null;
        if (inChange) target.blur();
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        step(-1);
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        step(1);
        return;
      }
      if (highlight.value === null) return;
      if (event.key === "y" || event.key === "Y" || event.key === "Enter") {
        event.preventDefault();
        decide(highlight.value, "accepted");
        return;
      }
      if (event.key === "n" || event.key === "N" || event.key === "Backspace") {
        event.preventDefault();
        decide(highlight.value, "rejected");
      }
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const open = highlight.value !== null;
      const drawerStyle: CSSProperties | undefined = placement.value
        ? { left: `${placement.value.left}px`, top: `${placement.value.top}px` }
        : undefined;

      const items = segments.map((segment, index) => ({
        segment,
        index,
        key: `${segment.type}-${index}`,
      }));

      return h(
        "div",
        {
          class: cn("ui-dfc", props.className, attrClass as string | undefined),
          "data-done": reviewed.value ? "true" : undefined,
          ...rest,
        },
        [
          h(
            "div",
            {
              class: "ui-dfc__card",
              ref: cardRef,
              onKeydown: onKeyDown,
            },
            [
              h("div", { class: "ui-dfc__body" }, [
                props.label
                  ? h("div", { class: "ui-dfc__label" }, [
                      SparkIcon(),
                      h("span", { dir: "auto", title: props.label }, props.label),
                    ])
                  : null,
                h(
                  "p",
                  { class: "ui-dfc__text", dir: "auto" },
                  items.map(({ segment, index, key }) => {
                    if (segment.type === "equal") {
                      return h("span", { key }, segment.text);
                    }
                    const decision = decisions.value[index];
                    return h(
                      "span",
                      {
                        key,
                        class: "ui-dfc__chg",
                        "data-state": decision ?? "pending",
                        "data-active": highlight.value === index ? "true" : undefined,
                        role: decision === undefined ? "button" : undefined,
                        tabindex: decision === undefined ? 0 : -1,
                        "aria-label":
                          decision === undefined
                            ? `Suggestion ${ordinals.value[index]} of ${total.value}: ${labelOf(segment)}. Press Y to accept, N to reject`
                            : undefined,
                        ref: (element: unknown) => {
                          changeRefs[index] = element as HTMLSpanElement | null;
                        },
                        onFocus: () => {
                          highlight.value = index;
                        },
                        onClick: () => {
                          highlight.value = index;
                        },
                        onKeydown: (event: KeyboardEvent) => {
                          if (event.key !== " " && event.key !== "Spacebar") return;
                          event.preventDefault();
                          highlight.value = index;
                        },
                      },
                      [
                        h(
                          "del",
                          {
                            class: "ui-dfc__del",
                            "aria-hidden": decision === "accepted" ? true : undefined,
                          },
                          segment.remove,
                        ),
                        segment.insert.length > 0
                          ? h(
                              "ins",
                              {
                                class: "ui-dfc__ins",
                                "aria-hidden": decision === "rejected" ? true : undefined,
                              },
                              segment.insert,
                            )
                          : null,
                      ],
                    );
                  }),
                ),
              ]),
              h("div", { class: "ui-dfc__foot" }, [
                h("div", { class: "ui-dfc__bar" }, [
                  h(
                    "div",
                    {
                      class: "ui-dfc__layer",
                      "data-show": reviewed.value ? undefined : "true",
                      inert: reviewed.value ? "" : undefined,
                      "aria-hidden": reviewed.value ? "true" : undefined,
                    },
                    [
                      h("span", { class: "ui-dfc__count" }, [
                        h("span", { class: "ui-dfc__num" }, pending.value.length),
                        h(
                          "span",
                          { class: "ui-dfc__word" },
                          pending.value.length === 1 ? "suggestion" : "suggestions",
                        ),
                      ]),
                      h("span", { class: "ui-dfc__actions" }, [
                        h("span", { class: "ui-dfc__nav" }, [
                          h(
                            Button,
                            {
                              unstyled: true,
                              type: "button",
                              className: "ui-dfc__icon",
                              "aria-label": "Previous suggestion",
                              onClick: () => step(-1),
                              disabled: pending.value.length === 0,
                            },
                            () => [
                              h("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" }, [
                                h("path", { d: "M10 12.5 5.5 8 10 3.5" }),
                              ]),
                            ],
                          ),
                          h(
                            Button,
                            {
                              unstyled: true,
                              type: "button",
                              className: "ui-dfc__icon",
                              "aria-label": "Next suggestion",
                              onClick: () => step(1),
                              disabled: pending.value.length === 0,
                            },
                            () => [
                              h("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" }, [
                                h("path", { d: "M6 3.5 10.5 8 6 12.5" }),
                              ]),
                            ],
                          ),
                        ]),
                        h(
                          Button,
                          {
                            unstyled: true,
                            type: "button",
                            className: "ui-dfc__btn",
                            onClick: () => decideAll("rejected"),
                            disabled: pending.value.length === 0,
                          },
                          () => "Reject all",
                        ),
                        h(
                          Button,
                          {
                            unstyled: true,
                            type: "button",
                            className: "ui-dfc__btn ui-dfc__btn--primary",
                            onClick: () => decideAll("accepted"),
                            disabled: pending.value.length === 0,
                          },
                          () => "Accept all",
                        ),
                      ]),
                    ],
                  ),
                  h(
                    "div",
                    {
                      class: "ui-dfc__layer",
                      "data-show": reviewed.value ? "true" : undefined,
                      inert: reviewed.value ? undefined : "",
                      "aria-hidden": reviewed.value ? undefined : "true",
                    },
                    [
                      h("span", { class: "ui-dfc__count ui-dfc__count--done" }, [
                        h(
                          "svg",
                          { class: "ui-dfc__ok", viewBox: "0 0 16 16", "aria-hidden": "true" },
                          [h("path", { d: "M3.75 8.4 6.6 11.1 12.25 5", pathLength: 1 })],
                        ),
                        "All changes reviewed",
                      ]),
                      h(
                        Button,
                        {
                          unstyled: true,
                          type: "button",
                          className: "ui-dfc__btn",
                          ref: (value: unknown) => {
                            undoRef.value = unwrapElement(value) as HTMLElement | null;
                          },
                          disabled: history.value.length === 0,
                          onClick: undo,
                        },
                        () => [
                          h("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" }, [
                            h("path", { d: "M5.5 4 2.75 6.75 5.5 9.5" }),
                            h("path", { d: "M3 6.75h6.5a3.75 3.75 0 0 1 0 7.5H7.5" }),
                          ]),
                          "Undo",
                        ],
                      ),
                    ],
                  ),
                ]),
              ]),
              h(
                "div",
                {
                  class: "ui-dfc__pop",
                  role: "group",
                  "aria-label": "Review suggestion",
                  "aria-hidden": open ? undefined : "true",
                  "data-open": open ? "true" : undefined,
                  "data-below": open && placement.value?.below ? "true" : undefined,
                  "data-snap": snap.value && open ? "true" : undefined,
                  ref: drawerRef,
                  style: open ? drawerStyle : undefined,
                },
                [
                  h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      tabindex: -1,
                      className: "ui-dfc__pbtn ui-dfc__pbtn--primary",
                      "aria-label": "Accept suggestion",
                      onMousedown: (event: MouseEvent) => event.preventDefault(),
                      onClick: () => {
                        if (highlight.value !== null) decide(highlight.value, "accepted");
                      },
                    },
                    () => [
                      h("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" }, [
                        h("path", { d: "M3.75 8.4 6.6 11.1 12.25 5" }),
                      ]),
                      "Accept",
                      h("kbd", {}, "Y"),
                    ],
                  ),
                  h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      tabindex: -1,
                      className: "ui-dfc__pbtn",
                      "aria-label": "Reject suggestion",
                      onMousedown: (event: MouseEvent) => event.preventDefault(),
                      onClick: () => {
                        if (highlight.value !== null) decide(highlight.value, "rejected");
                      },
                    },
                    () => [
                      h("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" }, [
                        h("path", { d: "M4.5 4.5l7 7M11.5 4.5l-7 7" }),
                      ]),
                      "Reject",
                      h("kbd", {}, "N"),
                    ],
                  ),
                ],
              ),
            ],
          ),
          h("span", { class: "ui-dfc__sr", role: "status", "aria-live": "polite" }, message.value),
        ],
      );
    };
  },
});
