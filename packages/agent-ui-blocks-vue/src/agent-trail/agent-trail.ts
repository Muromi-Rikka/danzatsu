import {
  computed,
  defineComponent,
  h,
  onMounted,
  onUnmounted,
  ref,
  shallowRef,
  useId,
  watch,
  type PropType,
  type VNodeChild,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import { useNow } from "../lib/now";
import { useChange } from "../lib/use-change";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-trail/agent-trail.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type TrackStepState = "done" | "running" | "pending" | "waiting" | "failed" | "declined";

export interface TrackSubstep {
  id?: string;
  title: string;
  state?: "done" | "running" | "pending";
  detail?: string;
}

export interface TrackStep {
  id: string;
  title: string;
  state: TrackStepState;
  duration?: number | string;
  status?: string;
  startedAt?: number;
  gate?: boolean;
  tool?: { logo: VNodeChild; name: string };
  substeps?: TrackSubstep[];
  ask?: string;
}

export interface AgentTrailLabels {
  title: string;
  running: string;
  approval: string;
  waiting: string;
  failed: string;
  declined: string;
  done: string;
  pending: string;
  empty: string;
  untitled: string;
  earlier: string;
  more: string;
  fewer: string;
  approve: string;
  decline: string;
}

export interface AgentTrailProps {
  steps: TrackStep[];
  title?: string;
  agent?: { name: string; logo?: VNodeChild };
  expanded?: string[];
  onExpandedChange?: (ids: string[]) => void;
  onApprove?: (step: TrackStep) => void;
  onDecline?: (step: TrackStep) => void;
  /** A fixed clock for tests and demos; the live timer stops while it is set. */
  now?: number;
  labels?: Partial<AgentTrailLabels>;
  className?: string;
}

const LABELS: AgentTrailLabels = {
  title: "Trail",
  running: "Running",
  approval: "Approval",
  waiting: "Needs you",
  failed: "Failed",
  declined: "Declined",
  done: "Done",
  pending: "Up next",
  empty: "No steps yet",
  untitled: "Untitled step",
  earlier: "earlier",
  more: "more",
  fewer: "fewer",
  approve: "Approve",
  decline: "Decline",
};

/** The branch: out of the row, across 12px, and down into the sub-steps. */
const BEND = "M9 0 C9 8 21 6 21 14";
const BEND_OUT = "M21 0 C21 8 9 6 9 14";
const BEND_HEAD = 14;
/** How long the fading light is, and the spacing of its slices along the branch. */
const LIGHT = 28;
const SLICE = 2;
const SUB_ROW_LIMIT = 5;
const FOLD_AT = 6;

const BEND_PATH = "M9 0 C9 8 21 6 21 14 L21 ";

const Chevron = defineComponent({
  name: "Chevron",
  props: { className: { type: String, default: undefined } },
  setup(props) {
    return () =>
      h(
        "svg",
        {
          class: props.className,
          viewBox: "0 0 24 24",
          width: "12",
          height: "12",
          fill: "none",
          stroke: "currentColor",
          "stroke-width": "1.8",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          "aria-hidden": "true",
        },
        [h("path", { d: "M18 9C18 9 13.58 15 12 15C10.42 15 6 9 6 9" })],
      );
  },
});

const Mark = defineComponent({
  name: "Mark",
  props: { kind: { type: String, required: true } },
  setup(props) {
    return () => {
      const kind = props.kind;
      if (kind === "pending")
        return h("span", { className: "ui-atrc__mark", "data-kind": "pending" });
      return h("span", { className: "ui-atrc__mark", "data-kind": kind, "aria-hidden": "true" }, [
        kind === "done"
          ? h("svg", { viewBox: "0 0 16 16", width: "16", height: "16" }, [
              h("path", { d: "M5 8.3L7 10.2L11 6", pathLength: 1 }),
            ])
          : null,
        kind === "running"
          ? h("svg", { viewBox: "0 0 16 16", width: "16", height: "16" }, [
              h("circle", { class: "ui-atrc__track", cx: "8", cy: "8", r: "6.25" }),
              h("circle", {
                class: "ui-atrc__arc",
                cx: "8",
                cy: "8",
                r: "6.25",
                pathLength: 40,
              }),
            ])
          : null,
        kind === "gate"
          ? h("svg", { viewBox: "0 0 16 16", width: "16", height: "16" }, [
              h("circle", { cx: "8", cy: "8", r: "6.25" }),
            ])
          : null,
        kind === "waiting"
          ? h("svg", { viewBox: "0 0 16 16", width: "16", height: "16" }, [
              h("path", { d: "M6.4 5.7v4.6M9.6 5.7v4.6" }),
            ])
          : null,
        kind === "failed"
          ? h("svg", { viewBox: "0 0 16 16", width: "16", height: "16" }, [
              h("path", { d: "M5.9 5.9l4.2 4.2M10.1 5.9l-4.2 4.2" }),
            ])
          : null,
        kind === "declined"
          ? h("svg", { viewBox: "0 0 16 16", width: "16", height: "16" }, [
              h("path", { d: "M5.2 8h5.6" }),
            ])
          : null,
      ]);
    };
  },
});

export const AgentTrail = defineComponent({
  name: "AgentTrail",
  inheritAttrs: false,
  props: {
    steps: { type: Array as PropType<TrackStep[]>, required: true },
    title: { type: String, default: undefined },
    agent: { type: Object as PropType<{ name: string; logo?: VNodeChild }>, default: undefined },
    expanded: { type: Array as PropType<string[]>, default: undefined },
    onExpandedChange: { type: Function as PropType<(ids: string[]) => void>, default: undefined },
    onApprove: { type: Function as PropType<(step: TrackStep) => void>, default: undefined },
    onDecline: { type: Function as PropType<(step: TrackStep) => void>, default: undefined },
    now: { type: Number, default: undefined },
    labels: { type: Object as PropType<Partial<AgentTrailLabels>>, default: undefined },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const text = computed(() => ({ ...LABELS, ...props.labels }));
    const uid = useId();
    const doneCount = computed(() => props.steps.filter((step) => step.state === "done").length);
    const runningId = computed(() => props.steps.find((step) => step.state === "running")?.id);
    const [open, setOpen] = useChange<string[]>(
      () => props.expanded,
      runningId.value ? [runningId.value] : [],
      (ids) => props.onExpandedChange?.(ids),
    );
    const showing = shallowRef<Record<string, boolean>>({});
    const answering = shallowRef<string | null>(null);
    const announce = shallowRef("");
    const lights = shallowRef<Record<string, { height: number; len: number }>>({});
    const rootRef = ref<HTMLDivElement | null>(null);
    const foldFocus: { current: number | null } = { current: null };
    const statesRef: { current: Record<string, TrackStepState> } = { current: {} };

    const live = computed(() =>
      props.steps.some((step) => step.state === "running" && step.startedAt !== undefined),
    );
    const now = useNow(
      () => live.value,
      () => props.now,
    );

    let observer: ResizeObserver | undefined;
    const measure = () => {
      const root = rootRef.value;
      if (!root) return;
      const items = root.querySelectorAll<HTMLElement>(".ui-atrc__list > .ui-atrc__step");
      const next: Record<string, { height: number; len: number }> = {};
      const openSet = new Set(open());
      items.forEach((item, index) => {
        const step = props.steps[index];
        if (!step || !openSet.has(step.id)) return;
        const row = item.querySelector<HTMLElement>(".ui-atrc__row");
        const dot = item.querySelector<HTMLElement>('.ui-atrc__sub[data-state="running"]');
        if (!row || !dot || dot.offsetHeight === 0) return;
        const top = row.offsetHeight / 2 + 8;
        const end = dot.offsetTop + dot.offsetHeight / 2 - top;
        if (!(end > BEND_HEAD)) return;
        const height = Math.round(end) + 2;
        const probe = document.createElementNS("http://www.w3.org/2000/svg", "path");
        probe.setAttribute("d", `${BEND_PATH}${height - 2}`);
        const total = typeof probe.getTotalLength === "function" ? probe.getTotalLength() : 0;
        if (!(total > 0)) return;
        next[step.id] = { height, len: Math.round(total) };
      });
      const keys = Object.keys(next);
      const previous = lights.value;
      const same =
        keys.length === Object.keys(previous).length &&
        keys.every((key) => {
          const before = previous[key];
          const after = next[key];
          return (
            before !== undefined &&
            after !== undefined &&
            before.height === after.height &&
            before.len === after.len
          );
        });
      if (!same) lights.value = next;
    };
    onMounted(() => {
      measure();
      const root = rootRef.value;
      if (!root) return;
      observer = new ResizeObserver(measure);
      observer.observe(root);
    });
    onUnmounted(() => observer?.disconnect());
    watch([() => props.steps, open], measure, { flush: "post" });

    watch(
      showing,
      () => {
        const index = foldFocus.current;
        if (index === null) return;
        foldFocus.current = null;
        rootRef.value?.querySelector<HTMLButtonElement>(`[data-fold="${index}"]`)?.focus();
      },
      { flush: "post" },
    );

    watch(
      [() => props.steps, text],
      () => {
        const previous = statesRef.current;
        const next: Record<string, TrackStepState> = {};
        let message = "";
        for (const step of props.steps) {
          next[step.id] = step.state;
          const before = previous[step.id];
          if (before === undefined || before === step.state) continue;
          if (step.state !== "done" && step.state !== "failed" && step.state !== "waiting")
            continue;
          const label =
            step.state === "failed"
              ? text.value.failed
              : step.state === "waiting"
                ? text.value.waiting
                : text.value.done;
          message = `${step.title || text.value.untitled} – ${label}`;
        }
        statesRef.current = next;
        if (message) announce.value = message;
      },
      { immediate: true, flush: "post" },
    );

    const toggle = (id: string) => {
      const current = open();
      setOpen(current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]);
    };

    const toggleFold = (id: string, index: number) => {
      foldFocus.current = index;
      showing.value = { ...showing.value, [id]: !showing.value[id] };
    };

    const focusNeeds = (id: string) => {
      rootRef.value?.querySelector<HTMLElement>(`[data-needs="${id}"]`)?.focus();
    };

    const focusApprove = (index: number) => {
      rootRef.value?.querySelector<HTMLElement>(`#${uid}-${index}-ask [data-approve]`)?.focus();
    };

    const slices: number[] = [];
    for (let k = LIGHT; k >= SLICE; k -= SLICE) slices.push(k);

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = cn("ui-atrc", props.className, attrClass as string | undefined);
      return h("div", { ...rest, ref: rootRef, className: classValue }, [
        props.title || props.agent
          ? h("div", { className: "ui-atrc__head" }, [
              props.title
                ? h(
                    "span",
                    { className: "ui-atrc__task", dir: "auto", title: props.title },
                    props.title,
                  )
                : null,
              props.agent
                ? h("span", { className: "ui-atrc__agent", title: props.agent.name }, [
                    props.agent.logo
                      ? h(
                          "span",
                          { className: "ui-atrc__logo", "aria-hidden": "true" },
                          props.agent.logo,
                        )
                      : null,
                    h("span", { className: "ui-atrc__agent-name", dir: "auto" }, props.agent.name),
                  ])
                : null,
              h(
                "span",
                {
                  className: "ui-atrc__count",
                  "aria-label": `${doneCount.value} of ${props.steps.length} steps done`,
                },
                `${doneCount.value}/${props.steps.length}`,
              ),
            ])
          : null,
        h(
          "ol",
          {
            className: "ui-atrc__list",
            "aria-label": props.title ?? text.value.title,
            hidden: props.steps.length === 0,
          },
          props.steps.map((step, index) => {
            const sub = step.substeps ?? [];
            const hasSubs = sub.length > 0;
            const isOpen = open().includes(step.id);
            const previous = props.steps[index - 1];
            const next = props.steps[index + 1];
            const previousOpen = previous
              ? open().includes(previous.id) && (previous.substeps?.length ?? 0) > 0
              : false;
            const runningIndex = sub.findIndex((entry) => (entry.state ?? "done") === "running");
            const expandedAll = showing.value[step.id] ?? false;
            const folding = hasSubs && !expandedAll && sub.length > FOLD_AT;
            let start = 0;
            if (folding) {
              const anchor = runningIndex < 0 ? 0 : runningIndex;
              start = Math.min(Math.max(0, anchor - 2), sub.length - SUB_ROW_LIMIT);
            }
            const visible = folding ? sub.slice(start, start + SUB_ROW_LIMIT) : sub;
            const hiddenBefore = start;
            const hiddenAfter = sub.length - start - visible.length;
            const kind = step.state === "pending" ? (step.gate ? "gate" : "pending") : step.state;
            const durationText =
              step.duration === undefined
                ? ""
                : typeof step.duration === "number"
                  ? formatDuration(step.duration)
                  : step.duration;
            const statusText =
              step.state === "running"
                ? (step.status ?? text.value.running)
                : step.state === "waiting"
                  ? text.value.waiting
                  : step.state === "failed"
                    ? text.value.failed
                    : step.state === "declined"
                      ? text.value.declined
                      : step.state === "done"
                        ? text.value.done
                        : step.gate
                          ? text.value.approval
                          : text.value.pending;
            const clock =
              step.state === "running" && step.startedAt !== undefined
                ? formatDuration(Math.max(0, now() - step.startedAt))
                : "";
            const label = `${step.title || text.value.untitled}${
              step.tool ? ` (${step.tool.name})` : ""
            } – ${statusText}${step.state === "done" && durationText ? `, ${durationText}` : ""}`;
            const answerable =
              step.state === "waiting" && Boolean(props.onApprove || props.onDecline);
            const askOpen = answering.value === step.id;
            const light = lights.value[step.id];
            const sparkVars = light ? withVars({ "--len": light.len, "--tail": LIGHT }) : undefined;

            const meta: VNodeChild =
              step.state === "running"
                ? h("span", { className: "ui-atrc__live" }, [
                    step.status
                      ? h(
                          "span",
                          { className: "ui-atrc__status", dir: "auto", title: step.status },
                          step.status,
                        )
                      : null,
                    clock ? h("span", { className: "ui-atrc__clock", dir: "auto" }, clock) : null,
                  ])
                : step.state === "done"
                  ? durationText
                    ? h("span", { className: "ui-atrc__time", dir: "auto" }, durationText)
                    : null
                  : step.state === "failed"
                    ? [
                        h("span", { className: "ui-atrc__fail", dir: "auto" }, text.value.failed),
                        durationText
                          ? h("span", { className: "ui-atrc__time", dir: "auto" }, durationText)
                          : null,
                      ]
                    : step.state === "declined"
                      ? h(
                          "span",
                          { className: "ui-atrc__declined", dir: "auto" },
                          text.value.declined,
                        )
                      : step.state === "waiting"
                        ? answerable
                          ? h(
                              Button,
                              {
                                unstyled: true,
                                "data-needs": step.id,
                                type: "button",
                                className: "ui-atrc__needs ui-atrc__badge",
                                "aria-expanded": askOpen,
                                "aria-controls": `${uid}-${index}-ask`,
                                onClick: () => {
                                  if (askOpen) {
                                    answering.value = null;
                                    return;
                                  }
                                  answering.value = step.id;
                                  focusApprove(index);
                                },
                              },
                              {
                                default: () => [
                                  text.value.waiting,
                                  h(Chevron, { className: undefined }),
                                ],
                              },
                            )
                          : h(
                              "span",
                              {
                                className: "ui-atrc__badge",
                                dir: "auto",
                                title: text.value.waiting,
                              },
                              text.value.waiting,
                            )
                        : step.gate
                          ? h(
                              "span",
                              {
                                className: "ui-atrc__badge",
                                dir: "auto",
                                title: text.value.approval,
                              },
                              text.value.approval,
                            )
                          : null;

            return h(
              "li",
              {
                key: step.id,
                className: "ui-atrc__step",
                "data-state": step.state,
                "data-open": hasSubs && isOpen ? "true" : undefined,
                "data-in": previous
                  ? step.state === "done" || step.state === "running" || step.state === "failed"
                    ? "on"
                    : "off"
                  : undefined,
                "data-out": next
                  ? isOpen
                    ? "off"
                    : next.state === "done" || next.state === "running" || next.state === "failed"
                      ? "on"
                      : "off"
                  : undefined,
                "data-after-branch": previousOpen ? "true" : undefined,
                "data-gate": step.gate ? "true" : undefined,
                "aria-current": step.state === "running" ? "step" : undefined,
              },
              [
                hasSubs
                  ? h(
                      Button,
                      {
                        unstyled: true,
                        type: "button",
                        className: "ui-atrc__row",
                        "aria-expanded": isOpen,
                        "aria-controls": `${uid}-${index}`,
                        "aria-label": label,
                        onClick: () => toggle(step.id),
                      },
                      {
                        default: () => [
                          h(Mark, { kind }),
                          step.tool
                            ? h(
                                "span",
                                {
                                  className: "ui-atrc__tool ui-atrc__logo",
                                  title: step.tool.name,
                                  "aria-hidden": "true",
                                },
                                step.tool.logo as never,
                              )
                            : null,
                          h(
                            "span",
                            {
                              className: "ui-atrc__title",
                              dir: "auto",
                              title: step.title || text.value.untitled,
                              "data-untitled": step.title ? undefined : true,
                            },
                            step.title || text.value.untitled,
                          ),
                          h(Chevron, { className: "ui-atrc__chev" }),
                          h("span", { className: "ui-atrc__meta" }, [meta]),
                        ],
                      },
                    )
                  : h(
                      "div",
                      {
                        className: "ui-atrc__row",
                        role: "group",
                        "aria-label": label,
                        tabindex: -1,
                      },
                      [
                        h(Mark, { kind }),
                        step.tool
                          ? h(
                              "span",
                              {
                                className: "ui-atrc__tool ui-atrc__logo",
                                title: step.tool.name,
                                "aria-hidden": "true",
                              },
                              step.tool.logo as never,
                            )
                          : null,
                        h(
                          "span",
                          {
                            className: "ui-atrc__title",
                            dir: "auto",
                            title: step.title || text.value.untitled,
                            "data-untitled": step.title ? undefined : true,
                          },
                          step.title || text.value.untitled,
                        ),
                        h("span", { className: "ui-atrc__meta" }, [meta]),
                      ],
                    ),
                hasSubs
                  ? h("span", { className: "ui-atrc__wire", "aria-hidden": "true" }, [
                      h(
                        "svg",
                        {
                          class: "ui-atrc__bend",
                          viewBox: "0 0 28 14",
                          width: "28",
                          height: "14",
                        },
                        [h("path", { d: BEND })],
                      ),
                      h("span", { className: "ui-atrc__spine" }),
                      h(
                        "svg",
                        {
                          class: "ui-atrc__bend ui-atrc__bend--out",
                          viewBox: "0 0 28 14",
                          width: "28",
                          height: "14",
                        },
                        [h("path", { d: BEND_OUT })],
                      ),
                    ])
                  : null,
                hasSubs && isOpen && runningIndex >= 0 && light
                  ? h(
                      "svg",
                      {
                        class: "ui-atrc__spark",
                        viewBox: `0 0 28 ${light.height}`,
                        width: 28,
                        height: light.height,
                        "aria-hidden": "true",
                        style: sparkVars,
                      },
                      [
                        h("path", {
                          class: "ui-atrc__probe",
                          d: `${BEND_PATH}${light.height - 2}`,
                        }),
                        ...slices.map((k) =>
                          h("path", {
                            key: k,
                            class: "ui-atrc__slice",
                            d: `${BEND_PATH}${light.height - 2}`,
                            style: withVars({
                              "--k": k,
                              opacity: (LIGHT - k + SLICE) / LIGHT,
                              strokeDasharray: "2, 9999",
                            }),
                          }),
                        ),
                      ],
                    )
                  : null,
                hasSubs
                  ? h(
                      "div",
                      {
                        className: "ui-atrc__subs",
                        id: `${uid}-${index}`,
                        "data-open": isOpen ? "true" : undefined,
                        inert: !isOpen ? "" : undefined,
                      },
                      [
                        h("ul", { className: "ui-atrc__sublist" }, [
                          ...(folding && hiddenBefore > 0
                            ? [
                                h(
                                  "li",
                                  {
                                    className: "ui-atrc__sub ui-atrc__sub--fold",
                                  },
                                  [
                                    h(
                                      Button,
                                      {
                                        unstyled: true,
                                        type: "button",
                                        className: "ui-atrc__fold",
                                        "data-fold": index,
                                        onClick: () => toggleFold(step.id, index),
                                      },
                                      {
                                        default: () => [
                                          h("span", {
                                            className: "ui-atrc__dot",
                                            "aria-hidden": "true",
                                          }),
                                          h("span", {}, `+${hiddenBefore} ${text.value.earlier}`),
                                        ],
                                      },
                                    ),
                                  ],
                                ),
                              ]
                            : []),
                          ...visible.map((entry, offset) =>
                            h(
                              "li",
                              {
                                key: entry.id ?? `${step.id}-${start + offset}`,
                                className: "ui-atrc__sub",
                                "data-state": entry.state ?? "done",
                                "aria-current": entry.state === "running" ? "step" : undefined,
                              },
                              [
                                h("span", {
                                  className: "ui-atrc__dot",
                                  "aria-hidden": "true",
                                }),
                                h(
                                  "span",
                                  {
                                    className: "ui-atrc__subtitle",
                                    dir: "auto",
                                    title: entry.title || text.value.untitled,
                                    "data-untitled": entry.title ? undefined : true,
                                  },
                                  entry.title || text.value.untitled,
                                ),
                                entry.detail
                                  ? h(
                                      "span",
                                      {
                                        className: "ui-atrc__detail",
                                        dir: "auto",
                                        title: entry.detail,
                                      },
                                      entry.detail,
                                    )
                                  : null,
                              ],
                            ),
                          ),
                          ...(folding && hiddenAfter > 0
                            ? [
                                h(
                                  "li",
                                  {
                                    className: "ui-atrc__sub ui-atrc__sub--fold",
                                  },
                                  [
                                    h(
                                      Button,
                                      {
                                        unstyled: true,
                                        type: "button",
                                        className: "ui-atrc__fold",
                                        "data-fold": index,
                                        onClick: () => toggleFold(step.id, index),
                                      },
                                      {
                                        default: () => [
                                          h("span", {
                                            className: "ui-atrc__dot",
                                            "aria-hidden": "true",
                                          }),
                                          h("span", {}, `+${hiddenAfter} ${text.value.more}`),
                                        ],
                                      },
                                    ),
                                  ],
                                ),
                              ]
                            : []),
                          ...(expandedAll && sub.length > FOLD_AT
                            ? [
                                h(
                                  "li",
                                  {
                                    className: "ui-atrc__sub ui-atrc__sub--fold",
                                  },
                                  [
                                    h(
                                      Button,
                                      {
                                        unstyled: true,
                                        type: "button",
                                        className: "ui-atrc__fold",
                                        "data-fold": index,
                                        "aria-expanded": "true",
                                        onClick: () => toggleFold(step.id, index),
                                      },
                                      {
                                        default: () => [
                                          h("span", {
                                            className: "ui-atrc__dot",
                                            "aria-hidden": "true",
                                          }),
                                          h("span", {}, `Show ${text.value.fewer}`),
                                        ],
                                      },
                                    ),
                                  ],
                                ),
                              ]
                            : []),
                        ]),
                      ],
                    )
                  : null,
                answerable
                  ? h(
                      "div",
                      {
                        className: "ui-atrc__ask",
                        id: `${uid}-${index}-ask`,
                        "data-open": askOpen ? "true" : undefined,
                        onKeydown: (event: KeyboardEvent) => {
                          if (event.key !== "Escape") return;
                          event.stopPropagation();
                          answering.value = null;
                          focusNeeds(step.id);
                        },
                      },
                      [
                        h("div", { className: "ui-atrc__ask-in" }, [
                          step.ask ? h("p", { className: "ui-atrc__ask-text" }, step.ask) : null,
                          h("div", { className: "ui-atrc__ask-actions" }, [
                            h(
                              Button,
                              {
                                unstyled: true,
                                type: "button",
                                className: "ui-atrc__ask-btn",
                                "data-approve": "",
                                onClick: () => {
                                  answering.value = null;
                                  props.onApprove?.(step);
                                },
                              },
                              { default: () => text.value.approve },
                            ),
                            h(
                              Button,
                              {
                                unstyled: true,
                                type: "button",
                                className: "ui-atrc__ask-btn",
                                onClick: () => {
                                  answering.value = null;
                                  props.onDecline?.(step);
                                },
                              },
                              { default: () => text.value.decline },
                            ),
                          ]),
                        ]),
                      ],
                    )
                  : null,
              ],
            );
          }),
        ),
        props.steps.length === 0 ? h("p", { className: "ui-atrc__empty" }, text.value.empty) : null,
        h(
          "span",
          { className: "ui-atrc__sr", role: "status", "aria-live": "polite" },
          announce.value,
        ),
      ]);
    };
  },
});
