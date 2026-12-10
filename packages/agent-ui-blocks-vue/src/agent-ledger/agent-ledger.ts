import { computed, defineComponent, h, shallowRef, useId, type PropType, type VNode } from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import { useNow } from "../lib/now";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-ledger/agent-ledger.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type RecordNode = VNode | string | number | null | undefined;

export interface RecordEntry {
  id: string;
  action: string;
  target?: string;
  system: string;
  icon?: RecordNode;
  at: number;
  change?: [string, string];
  detail?: string;
  reversible?: boolean;
  dependsOn?: string[];
}

export interface AgentLedgerProps {
  entries: RecordEntry[];
  agent?: string;
  now?: number;
  reverted?: string[];
  defaultReverted?: string[];
  onUndo?: (ids: string[]) => void;
  onRedo?: (ids: string[]) => void;
  focusEntry?: string | null;
  title?: string;
  className?: string;
}

const NO_REVERTED: string[] = [];

/** The chunk's clock: "just now", then s/m/h/d, and a short date past 30 days. */
function relTime(at: number, now: number): string {
  const gap = now - at;
  if (gap > -60_000 && gap < 2_592_000_000) {
    const total = Math.max(0, Math.round(gap / 1_000));
    if (total < 10) return "just now";
    if (total < 60) return `${total}s ago`;
    const minutes = Math.floor(total / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`;
  }
  const sameYear = new Date(at).getFullYear() === new Date(now).getFullYear();
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: sameYear ? undefined : "numeric",
  }).format(at);
}

function dependentsOf(entries: RecordEntry[], id: string): RecordEntry[] {
  const out: RecordEntry[] = [];
  const seen = new Set([id]);
  const queue = [id];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const entry of entries) {
      if (seen.has(entry.id) || !entry.dependsOn?.includes(current)) continue;
      seen.add(entry.id);
      out.push(entry);
      queue.push(entry.id);
    }
  }
  return out;
}

function whatOf(entry: RecordEntry): string {
  return entry.target ? `${entry.action} ${entry.target}` : entry.action;
}

export const AgentLedger = defineComponent({
  name: "AgentLedger",
  inheritAttrs: false,
  props: {
    entries: { type: Array as PropType<RecordEntry[]>, required: true },
    agent: { type: String, default: undefined },
    now: { type: Number, default: undefined },
    reverted: { type: Array as PropType<string[]>, default: undefined },
    defaultReverted: { type: Array as PropType<string[]>, default: () => NO_REVERTED },
    onUndo: { type: Function as PropType<(ids: string[]) => void>, default: undefined },
    onRedo: { type: Function as PropType<(ids: string[]) => void>, default: undefined },
    focusEntry: { type: String as PropType<string | null>, default: undefined },
    title: { type: String, default: "Ledger" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const titleId = useId();
    const [local, setLocal] = useChange(() => props.reverted, props.defaultReverted);
    const pointed = shallowRef<string | null>(null);
    const clock = useNow(
      () => true,
      () => props.now,
      15_000,
    );
    const initial = new Set(props.entries.map((entry) => entry.id));
    const order = shallowRef<Record<string, number>>({});

    const ordered = computed(() =>
      [...props.entries].toSorted((left, right) => right.at - left.at),
    );
    const revertedSet = computed(() => new Set(local()));
    const active = computed(() => props.focusEntry ?? pointed.value);

    const chainOf = (id: string): RecordEntry[] =>
      dependentsOf(props.entries, id).filter((entry) => !revertedSet.value.has(entry.id));

    const chainKind = computed(() => {
      const kinds = new Map<string, "also" | "kept">();
      if (active.value === null) return kinds;
      for (const dependent of chainOf(active.value)) {
        kinds.set(dependent.id, dependent.reversible === false ? "kept" : "also");
      }
      return kinds;
    });

    const undo = (entry: RecordEntry) => {
      const dependents = chainOf(entry.id);
      const ids = [
        entry.id,
        ...dependents.filter((item) => item.reversible !== false).map((item) => item.id),
      ];
      order.value = Object.fromEntries(ids.map((id, index) => [id, index]));
      const current = local();
      setLocal([...current, ...ids.filter((id) => !current.includes(id))]);
      pointed.value = null;
      props.onUndo?.(ids);
    };

    const redo = (entry: RecordEntry) => {
      const ids = [
        entry.id,
        ...dependentsOf(props.entries, entry.id)
          .filter((item) => revertedSet.value.has(item.id))
          .map((item) => item.id),
      ];
      order.value = {};
      setLocal(local().filter((id) => !ids.includes(id)));
      props.onRedo?.(ids);
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = cn("ui-ldgc", props.className, attrClass as string | undefined);
      const revertedCount = revertedSet.value.size;
      return h("div", { ...rest, class: classValue }, [
        h("header", { class: "ui-ldgc__bar" }, [
          h("span", { class: "ui-ldgc__mark" }, [
            h(
              "svg",
              {
                width: "16",
                height: "16",
                viewBox: "0 0 16 16",
                fill: "none",
                "aria-hidden": "true",
              },
              [
                h("rect", {
                  x: "2",
                  y: "1.8",
                  width: "12",
                  height: "12.4",
                  rx: "2.6",
                  stroke: "currentColor",
                  "stroke-width": "1.3",
                }),
                h("path", {
                  d: "M5 5.4h6M5 8h6M5 10.6h3.6",
                  stroke: "currentColor",
                  "stroke-width": "1.3",
                  "stroke-linecap": "round",
                }),
              ],
            ),
          ]),
          h("span", { class: "ui-ldgc__title", id: titleId }, props.title),
          props.agent ? h("span", { class: "ui-ldgc__agent" }, props.agent) : null,
          h("span", { class: "ui-ldgc__sum" }, [
            h("span", null, [
              h("b", null, ordered.value.length),
              ` ${ordered.value.length === 1 ? "change" : "changes"}`,
            ]),
            revertedCount > 0
              ? h("span", { class: "ui-ldgc__sum-undone" }, [
                  h("b", null, revertedCount),
                  " undone",
                ])
              : null,
          ]),
        ]),
        h(
          "ol",
          { class: "ui-ldgc__panel", "aria-labelledby": titleId },
          ordered.value.map((entry) => {
            const isReverted = revertedSet.value.has(entry.id);
            const reversible = entry.reversible !== false;
            const preview = active.value === entry.id;
            const kind = preview ? undefined : chainKind.value.get(entry.id);
            const dependents = isReverted || !reversible ? 0 : chainOf(entry.id).length;
            const change =
              entry.change && (entry.change[0].trim() || entry.change[1].trim())
                ? entry.change
                : undefined;
            return h(
              "li",
              {
                class: "ui-ldgc__row",
                key: entry.id,
                "data-initial": initial.has(entry.id) ? "" : undefined,
                "data-undone": isReverted ? "" : undefined,
                "data-preview": preview ? "" : undefined,
                "data-chain": kind ?? undefined,
                style: withVars({ "--o": order.value[entry.id] ?? 0 }),
              },
              [
                h("span", { class: "ui-ldgc__icon", "aria-hidden": "true" }, [
                  entry.icon ?? entry.system.slice(0, 1).toUpperCase(),
                ]),
                h("div", { class: "ui-ldgc__main" }, [
                  h("span", { class: "ui-ldgc__what", title: whatOf(entry) }, [
                    h("span", { class: "ui-ldgc__action", dir: "auto" }, entry.action),
                    entry.target
                      ? h("span", { class: "ui-ldgc__target", dir: "auto" }, entry.target)
                      : null,
                    h("span", { class: "ui-ldgc__strike", "aria-hidden": "true" }),
                  ]),
                  h(
                    "span",
                    {
                      class: "ui-ldgc__change",
                      title: change ? `${change[0]} → ${change[1]}` : entry.detail,
                    },
                    [
                      change
                        ? [
                            h("span", { class: "ui-ldgc__before", dir: "auto" }, change[0]),
                            h("span", { class: "ui-ldgc__arrow", "aria-label": "to" }, "→"),
                            h("span", { class: "ui-ldgc__after", dir: "auto" }, change[1]),
                          ]
                        : h("span", { class: "ui-ldgc__detail", dir: "auto" }, entry.detail),
                    ],
                  ),
                ]),
                h("div", { class: "ui-ldgc__end" }, [
                  kind
                    ? h("span", { class: "ui-ldgc__flag", "data-kind": kind }, [
                        kind === "kept"
                          ? [
                              h(
                                "svg",
                                {
                                  width: "12",
                                  height: "12",
                                  viewBox: "0 0 24 24",
                                  fill: "none",
                                  "aria-hidden": "true",
                                },
                                [
                                  h("path", {
                                    d: "M4.26781 18.8447C4.49269 20.515 5.87613 21.8235 7.55966 21.9009C8.97627 21.966 10.4153 22 12 22C13.5847 22 15.0237 21.966 16.4403 21.9009C18.1239 21.8235 19.5073 20.515 19.7322 18.8447C19.879 17.7547 20 16.6376 20 15.5C20 14.3624 19.879 13.2453 19.7322 12.1553C19.5073 10.485 18.1239 9.17649 16.4403 9.09909C15.0237 9.03397 13.5847 9 12 9C10.4153 9 8.97627 9.03397 7.55966 9.09909C5.87613 9.17649 4.49269 10.485 4.26781 12.1553C4.12104 13.2453 4 14.3624 4 15.5C4 16.6376 4.12104 17.7547 4.26781 18.8447Z",
                                    stroke: "currentColor",
                                    "stroke-width": "1.8",
                                  }),
                                  h("path", {
                                    d: "M7.5 9V6.5C7.5 4.01472 9.51472 2 12 2C14.4853 2 16.5 4.01472 16.5 6.5V9",
                                    stroke: "currentColor",
                                    "stroke-linecap": "round",
                                    "stroke-linejoin": "round",
                                    "stroke-width": "1.8",
                                  }),
                                ],
                              ),
                              "Can't undo",
                            ]
                          : "Also undone",
                      ])
                    : [
                        h(
                          "span",
                          {
                            class: "ui-ldgc__time",
                            "data-hide": isReverted || reversible ? "" : undefined,
                          },
                          [
                            isReverted
                              ? "Undone"
                              : [
                                  relTime(entry.at, clock()),
                                  h("span", { class: "ui-ldgc__sys" }, [` · ${entry.system}`]),
                                ],
                          ],
                        ),
                        reversible
                          ? h(
                              Button,
                              {
                                unstyled: true,
                                type: "button",
                                className: "ui-ldgc__act",
                                "aria-label": isReverted
                                  ? `Redo: ${whatOf(entry)}`
                                  : `Undo: ${whatOf(entry)}${
                                      dependents > 0 ? ` – and ${dependents} that build on it` : ""
                                    }`,
                                onMouseenter: () => {
                                  pointed.value = entry.id;
                                },
                                onMouseleave: () => {
                                  if (pointed.value === entry.id) pointed.value = null;
                                },
                                onFocusin: () => {
                                  pointed.value = entry.id;
                                },
                                onFocusout: () => {
                                  if (pointed.value === entry.id) pointed.value = null;
                                },
                                onClick: () => (isReverted ? redo(entry) : undo(entry)),
                              },
                              () => [
                                isReverted
                                  ? h(
                                      "svg",
                                      {
                                        width: "13",
                                        height: "13",
                                        viewBox: "0 0 24 24",
                                        fill: "none",
                                        "aria-hidden": "true",
                                      },
                                      [
                                        h("path", {
                                          d: "M20 7H9C5.68629 7 3 9.68629 3 13C3 16.3137 5.68629 19 9 19H16",
                                          stroke: "currentColor",
                                          "stroke-linecap": "round",
                                          "stroke-linejoin": "round",
                                          "stroke-width": "1.8",
                                        }),
                                        h("path", {
                                          d: "M16 3L20 7L16 11",
                                          stroke: "currentColor",
                                          "stroke-linecap": "round",
                                          "stroke-linejoin": "round",
                                          "stroke-width": "1.8",
                                        }),
                                      ],
                                    )
                                  : h(
                                      "svg",
                                      {
                                        width: "13",
                                        height: "13",
                                        viewBox: "0 0 24 24",
                                        fill: "none",
                                        "aria-hidden": "true",
                                      },
                                      [
                                        h("path", {
                                          d: "M4 7H15C18.3137 7 21 9.68629 21 13C21 16.3137 18.3137 19 15 19H8",
                                          stroke: "currentColor",
                                          "stroke-linecap": "round",
                                          "stroke-linejoin": "round",
                                          "stroke-width": "1.8",
                                        }),
                                        h("path", {
                                          d: "M8 3L4 7L8 11",
                                          stroke: "currentColor",
                                          "stroke-linecap": "round",
                                          "stroke-linejoin": "round",
                                          "stroke-width": "1.8",
                                        }),
                                      ],
                                    ),
                                h("span", { class: "ui-ldgc__act-label" }, [
                                  isReverted ? "Redo" : "Undo",
                                ]),
                              ],
                            )
                          : null,
                      ],
                ]),
              ],
            );
          }),
        ),
      ]);
    };
  },
});
