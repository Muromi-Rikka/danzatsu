import {
  computed,
  defineComponent,
  h,
  onScopeDispose,
  shallowRef,
  useId,
  watch,
  type PropType,
  type VNodeChild,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/away-summary/away-summary.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type AwayKind = "needs-you" | "failed" | "done";

export interface AwayItem {
  id: string;
  title: string;
  kind: AwayKind;
  detail?: string;
  action?: string | false;
}

export interface AwaySummaryLabels {
  title: string;
  since: (clock: string) => string;
  done: (count: number) => string;
  attention: (count: number) => string;
  failed: (count: number) => string;
  action: Record<AwayKind, string>;
  showMore: (count: number) => string;
  showLess: string;
  gotIt: string;
  collapsed: (head: string, count: number) => string;
  empty: string;
}

/** Overrides are shallow except `action`, which merges per kind. */
export type AwaySummaryLabelOverrides = Partial<Omit<AwaySummaryLabels, "action">> & {
  action?: Partial<Record<AwayKind, string>>;
};

export interface AwaySummaryProps {
  since?: Date | number | string;
  items?: AwayItem[];
  onAction?: (id: string, item: AwayItem) => void | Promise<void>;
  onDismiss?: () => void;
  collapsed?: boolean;
  defaultCollapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  limit?: number;
  timeStyle?: "duration" | "clock";
  now?: Date | number;
  locale?: string;
  labels?: AwaySummaryLabelOverrides;
  className?: string;
}

const LABELS: AwaySummaryLabels = {
  title: "While you were away",
  since: (clock) => `since ${clock}`,
  done: (count) => `${count} done`,
  attention: (count) => `${count} need${count === 1 ? "s" : ""} you`,
  failed: (count) => `${count} failed`,
  action: { "needs-you": "Decide", failed: "Retry", done: "Open" },
  showMore: (count) => `Show ${count} more`,
  showLess: "Show less",
  gotIt: "Got it",
  collapsed: (head, count) => `You were away ${head} · ${count} update${count === 1 ? "" : "s"}`,
  empty: "Nothing happened while you were away",
};

function timeOf(value: Date | number | string | undefined): number | undefined {
  if (value === undefined) return undefined;
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? undefined : parsed;
}

/** The header: a moment, 14m, 2h 14m, 3d 12h. */
function awayDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 60_000));
  if (total < 1) return "a moment";
  if (total < 60) return `${total}m`;
  const hours = Math.floor(total / 60);
  if (hours < 24) return total % 60 ? `${hours}h ${total % 60}m` : `${hours}h`;
  const days = Math.floor(hours / 24);
  return hours % 24 ? `${days}d ${hours % 24}h` : `${days}d`;
}

function motionAllowed(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  if (document.documentElement.dataset.motion === "off") return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const NO_ITEMS: AwayItem[] = [];
const ORDER: AwayKind[] = ["needs-you", "failed", "done"];

function countLabel(kind: AwayKind, count: number, text: AwaySummaryLabels): string {
  if (kind === "needs-you") return text.attention(count);
  if (kind === "failed") return text.failed(count);
  return text.done(count);
}

function kindState(kind: AwayKind): string {
  if (kind === "needs-you") return "needs you";
  return kind;
}

function ChevronIcon(up = false) {
  return h(
    "svg",
    {
      width: 12,
      height: 12,
      viewBox: "0 0 24 24",
      fill: "none",
      "aria-hidden": "true",
      style: up ? { transform: "rotate(180deg)" } : undefined,
    },
    [
      h("path", {
        d: "M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": 1.8,
      }),
    ],
  );
}

function CheckIcon() {
  return h(
    "svg",
    { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M5 14L8.5 17.5L19 6.5",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": 1.8,
      }),
    ],
  );
}

function MarkIcon(kind: AwayKind) {
  if (kind === "needs-you") {
    return h("svg", { width: 14, height: 14, viewBox: "0 0 14 14", "aria-hidden": "true" }, [
      h("circle", {
        class: "ui-awc__halo",
        cx: 7,
        cy: 7,
        r: 5.25,
        fill: "var(--ui-awc-needs)",
      }),
      h("circle", {
        cx: 7,
        cy: 7,
        r: 5.25,
        fill: "none",
        stroke: "var(--ui-awc-needs)",
        "stroke-width": 1.5,
      }),
      h("circle", { cx: 7, cy: 7, r: 2.25, fill: "var(--ui-awc-needs)" }),
    ]);
  }
  if (kind === "failed") {
    return h("svg", { width: 14, height: 14, viewBox: "0 0 14 14", "aria-hidden": "true" }, [
      h("circle", { cx: 7, cy: 7, r: 6, fill: "var(--ui-awc-failed)" }),
      h("path", { d: "M7 4v3.4", stroke: "#fff", "stroke-width": 1.5, "stroke-linecap": "round" }),
      h("circle", { cx: 7, cy: 9.8, r: 0.85, fill: "#fff" }),
    ]);
  }
  return h("svg", { width: 14, height: 14, viewBox: "0 0 14 14", "aria-hidden": "true" }, [
    h("circle", { cx: 7, cy: 7, r: 6, fill: "var(--ui-awc-done)" }),
    h("path", {
      class: "ui-awc__tick",
      d: "M4.3 7.2 6.1 9 9.7 5.2",
      fill: "none",
      stroke: "#fff",
      "stroke-width": 1.5,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      pathLength: 1,
    }),
  ]);
}

const unwrapElement = (value: unknown): HTMLElement | null => {
  if (!value) return null;
  const candidate = value as { $el?: unknown };
  const element = (candidate.$el ?? value) as HTMLElement | undefined;
  return element && typeof (element as HTMLElement).nodeType === "number" ? element : null;
};

export const AwaySummary = defineComponent({
  name: "AwaySummary",
  inheritAttrs: false,
  props: {
    since: {
      type: [Object, Number, String] as PropType<Date | number | string>,
      default: undefined,
    },
    items: { type: Array as PropType<AwayItem[]>, default: () => NO_ITEMS },
    onAction: {
      type: Function as PropType<(id: string, item: AwayItem) => void | Promise<void>>,
      default: undefined,
    },
    onDismiss: { type: Function as PropType<() => void>, default: undefined },
    collapsed: { type: Boolean, default: undefined },
    defaultCollapsed: { type: Boolean, default: false },
    onCollapsedChange: {
      type: Function as PropType<(collapsed: boolean) => void>,
      default: undefined,
    },
    limit: { type: Number, default: 5 },
    timeStyle: { type: String as PropType<"duration" | "clock">, default: "duration" },
    now: { type: [Object, Number] as PropType<Date | number>, default: undefined },
    locale: { type: String, default: undefined },
    labels: { type: Object as PropType<AwaySummaryLabelOverrides>, default: undefined },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const text = computed<AwaySummaryLabels>(() => ({
      ...LABELS,
      ...props.labels,
      action: { ...LABELS.action, ...props.labels?.action },
    }));
    const [folded, setFolded] = useChange<boolean>(
      () => props.collapsed,
      props.defaultCollapsed,
      (next) => props.onCollapsedChange?.(next),
    );
    const expanded = shallowRef(false);
    const busyIds = shallowRef<ReadonlySet<string>>(new Set());
    const settled = shallowRef(!folded());
    const motion = motionAllowed();
    const announce = shallowRef("");
    const tick = useNow(
      () => props.now === undefined,
      () => undefined,
      30_000,
    );
    const cardId = `${useId()}-card`;

    const folderRef = shallowRef<HTMLElement | null>(null);
    const dividerRef = shallowRef<HTMLElement | null>(null);
    const actionRefs = new Map<string, HTMLElement>();
    let lastAction: string | null = null;
    const wanted = { value: null as "divider" | "action" | null };
    let revealing = false;
    let seenKinds: Map<string, string> | null = null;

    const clock = computed(() =>
      props.now === undefined
        ? tick()
        : typeof props.now === "number"
          ? props.now
          : props.now.getTime(),
    );
    const sinceMs = computed(() => timeOf(props.since) ?? clock.value);
    const sorted = computed(() =>
      props.items.toSorted((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)),
    );
    const counts = computed(() => ({
      "needs-you": props.items.filter((item) => item.kind === "needs-you").length,
      failed: props.items.filter((item) => item.kind === "failed").length,
      done: props.items.filter((item) => item.kind === "done").length,
    }));
    const total = computed(() => props.items.length);
    const shownKinds = computed(() => ORDER.filter((kind) => counts.value[kind] > 0));
    const visible = computed(() => sorted.value.slice(0, props.limit));
    const revealed = computed(() => sorted.value.slice(props.limit));
    const hidden = computed(() => revealed.value.length);
    const firstActionId = computed(() => sorted.value[0]?.id);
    const firstRevealedId = computed(() => revealed.value[0]?.id);

    const head = computed(() =>
      props.timeStyle === "clock"
        ? text.value.since(
            new Intl.DateTimeFormat(props.locale, {
              hour: "numeric",
              minute: "2-digit",
            }).format(sinceMs.value),
          )
        : awayDuration(clock.value - sinceMs.value),
    );
    const dividerText = computed(() => text.value.collapsed(head.value, total.value));
    const moreLabel = computed(() => text.value.showMore(hidden.value));
    const countsLabel = computed(() =>
      shownKinds.value.map((kind) => countLabel(kind, counts.value[kind], text.value)).join(", "),
    );

    watch(
      [folded, firstActionId],
      () => {
        if (!folded()) {
          if (wanted.value === "action") {
            const target =
              (lastAction ? actionRefs.get(lastAction) : undefined) ??
              (firstActionId.value ? actionRefs.get(firstActionId.value) : undefined);
            target?.focus();
          }
          wanted.value = null;
          return;
        }
        if (wanted.value === "divider") {
          dividerRef.value?.focus();
        } else {
          const active = document.activeElement;
          if (active && folderRef.value?.contains(active)) dividerRef.value?.focus();
        }
        wanted.value = null;
      },
      { flush: "post" },
    );

    let lastFolded = folded();
    watch(
      folded,
      () => {
        if (lastFolded === folded()) return;
        lastFolded = folded();
        settled.value = false;
      },
      { flush: "pre" },
    );
    watch(
      [folded, () => motion],
      () => {
        if (motion || folded()) return;
        settled.value = true;
      },
      { flush: "post" },
    );

    watch(
      [expanded, firstRevealedId],
      () => {
        if (!expanded.value || !revealing) return;
        revealing = false;
        if (firstRevealedId.value) actionRefs.get(firstRevealedId.value)?.focus();
      },
      { flush: "post" },
    );

    watch(
      () => props.items,
      (items) => {
        const next = new Map(items.map((item) => [item.id, item.kind]));
        const before = seenKinds;
        seenKinds = next;
        if (!before) return;
        const changed = items.filter(
          (item) => before.has(item.id) && before.get(item.id) !== item.kind,
        );
        const added = items.filter((item) => !before.has(item.id));
        if (changed.length === 0 && added.length === 0) return;
        const parts = [...changed, ...added]
          .map((item) => `${item.title}: ${kindState(item.kind)}`)
          .join(". ");
        const needs = items.filter((item) => item.kind === "needs-you").length;
        announce.value = `${parts}. ${
          needs > 0 ? text.value.attention(needs) : "Nothing needs you"
        }`;
      },
      { immediate: true, flush: "post" },
    );

    const fold = (target: "divider" | "action") => {
      wanted.value = target;
      settled.value = false;
      if (target === "divider") props.onDismiss?.();
      setFolded(target === "divider");
    };

    const openFromDivider = () => {
      fold("action");
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || folded()) return;
      event.preventDefault();
      fold("divider");
    };

    const row = (item: AwayItem) => {
      const action = item.action === false ? null : (item.action ?? text.value.action[item.kind]);
      const working = busyIds.value.has(item.id);
      return h(
        "li",
        {
          key: item.id,
          class: "ui-awc__row",
          "data-kind": item.kind,
          "data-row": item.id,
          "data-detail": item.detail ? "" : undefined,
        },
        [
          h("span", { class: "ui-awc__mark", "data-pop": motion ? "" : undefined }, [
            MarkIcon(item.kind),
            h("span", { class: "ui-awc__sr" }, `${kindState(item.kind)}:`),
          ]),
          h("span", { class: "ui-awc__text" }, [
            h("span", { class: "ui-awc__name", dir: "auto", title: item.title }, item.title),
            item.detail
              ? h(
                  "span",
                  {
                    class: "ui-awc__detail",
                    dir: "auto",
                    title: item.detail,
                    "data-pop": motion ? "" : undefined,
                  },
                  item.detail,
                )
              : null,
          ]),
          action !== null
            ? h(
                Button,
                {
                  unstyled: true,
                  type: "button",
                  className: "ui-awc__act",
                  "data-kind": item.kind,
                  "aria-label": `${action}: ${item.title}`,
                  title: typeof item.action === "string" ? action : undefined,
                  "aria-busy": working ? true : undefined,
                  "aria-disabled": working ? true : undefined,
                  ref: (element: unknown) => {
                    const button = unwrapElement(element);
                    if (button) actionRefs.set(item.id, button);
                    else actionRefs.delete(item.id);
                  },
                  onFocus: () => {
                    lastAction = item.id;
                  },
                  onClick: () => {
                    if (working) return;
                    const result = props.onAction?.(item.id, item);
                    if (!result || typeof result.then !== "function") return;
                    const clear = () => {
                      const next = new Set(busyIds.value);
                      next.delete(item.id);
                      busyIds.value = next;
                    };
                    busyIds.value = new Set(busyIds.value).add(item.id);
                    result.then(clear, clear);
                  },
                },
                [
                  h("span", { class: "ui-awc__act-label" }, action),
                  working ? h("span", { class: "ui-awc__spin", "aria-hidden": "true" }) : null,
                ],
              )
            : null,
        ],
      );
    };

    return () => {
      const { class: attrClass, ...restAttrs } = attrs;
      const currentText = text.value;
      const currentFolded = folded();
      const needs = counts.value["needs-you"];
      const extraChildren: VNodeChild[] = [];
      if (hidden.value > 0) {
        extraChildren.push(
          h("div", { class: "ui-awc__extra", "data-open": expanded.value ? "" : undefined }, [
            h("div", { class: "ui-awc__extra-in", inert: expanded.value ? undefined : true }, [
              h("ul", { class: "ui-awc__list" }, revealed.value.map(row)),
            ]),
          ]),
        );
      }

      return h(
        "section",
        {
          ...restAttrs,
          class: cn("ui-awc", props.className, attrClass as string | undefined) || undefined,
          "aria-label": currentText.title,
          "data-collapsed": currentFolded ? "" : undefined,
          onKeydown: onKeyDown,
        },
        [
          h("span", { class: "ui-awc__sr", role: "status", "aria-live": "polite" }, announce.value),
          h("div", { class: "ui-awc__fold", "data-open": currentFolded ? "" : undefined }, [
            h("div", { class: "ui-awc__fold-in", inert: currentFolded ? undefined : true }, [
              h("div", { class: "ui-awc__divider" }, [
                h("span", { class: "ui-awc__rule", "aria-hidden": "true" }),
                h(
                  Button,
                  {
                    unstyled: true,
                    ref: (element: unknown) => {
                      dividerRef.value = unwrapElement(element);
                    },
                    type: "button",
                    className: "ui-awc__divider-btn",
                    "aria-expanded": false,
                    "aria-controls": cardId,
                    onClick: openFromDivider,
                  },
                  [
                    needs > 0
                      ? h("span", {
                          class: "ui-awc__dot",
                          "data-kind": "needs-you",
                          "aria-hidden": "true",
                        })
                      : null,
                    h(
                      "span",
                      { class: "ui-awc__divider-text", title: dividerText.value },
                      dividerText.value,
                    ),
                    needs > 0
                      ? h("span", { class: "ui-awc__sr" }, `, ${currentText.attention(needs)}`)
                      : null,
                    ChevronIcon(),
                  ],
                ),
                h("span", { class: "ui-awc__rule", "aria-hidden": "true" }),
              ]),
            ]),
          ]),
          h(
            "div",
            {
              ref: folderRef,
              class: "ui-awc__fold",
              "data-open": currentFolded ? undefined : "",
              "data-settled": settled.value && !currentFolded ? "" : undefined,
              onTransitionend: (event: TransitionEvent) => {
                if (
                  event.target !== folderRef.value ||
                  event.propertyName !== "grid-template-rows"
                ) {
                  return;
                }
                settled.value = true;
              },
            },
            [
              h("div", { class: "ui-awc__fold-in", inert: currentFolded }, [
                h("div", { id: cardId, class: "ui-awc__card" }, [
                  h("header", { class: "ui-awc__head" }, [
                    h("h3", { class: "ui-awc__title" }, [
                      currentText.title,
                      h("span", { class: "ui-awc__when" }, [
                        h("span", { "aria-hidden": "true" }, " · "),
                        h("span", { class: "ui-awc__sr" }, ", "),
                        head.value,
                      ]),
                    ]),
                    shownKinds.value.length > 0
                      ? h(
                          "p",
                          { class: "ui-awc__counts", "aria-label": countsLabel.value },
                          shownKinds.value.map((kind, position) =>
                            h(
                              "span",
                              { key: kind, class: "ui-awc__count", "aria-hidden": "true" },
                              [
                                position > 0 ? h("span", { class: "ui-awc__sep" }, "·") : null,
                                h("span", { class: "ui-awc__dot", "data-kind": kind }),
                                h(
                                  "span",
                                  { class: "ui-awc__n" },
                                  countLabel(kind, counts.value[kind], currentText),
                                ),
                              ],
                            ),
                          ),
                        )
                      : null,
                  ]),
                  props.items.length === 0
                    ? h("p", { class: "ui-awc__empty" }, currentText.empty)
                    : h("div", { class: "ui-awc__rows" }, [
                        h("ul", { class: "ui-awc__list" }, visible.value.map(row)),
                        extraChildren,
                      ]),
                  h("footer", { class: "ui-awc__foot" }, [
                    revealed.value.length > 0
                      ? h(
                          Button,
                          {
                            unstyled: true,
                            type: "button",
                            className: "ui-awc__more",
                            "aria-expanded": expanded.value,
                            onClick: () => {
                              if (expanded.value) {
                                expanded.value = false;
                                return;
                              }
                              revealing = true;
                              expanded.value = true;
                            },
                          },
                          [
                            expanded.value ? currentText.showLess : moreLabel.value,
                            ChevronIcon(expanded.value),
                          ],
                        )
                      : null,
                    h(
                      Button,
                      {
                        unstyled: true,
                        type: "button",
                        className: "ui-awc__done-btn",
                        "aria-expanded": true,
                        "aria-controls": cardId,
                        onClick: () => fold("divider"),
                      },
                      [CheckIcon(), currentText.gotIt],
                    ),
                  ]),
                ]),
              ]),
            ],
          ),
        ],
      );
    };
  },
});
