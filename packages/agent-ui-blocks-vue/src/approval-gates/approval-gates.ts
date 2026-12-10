import {
  computed,
  defineComponent,
  h,
  shallowRef,
  useId,
  watch,
  type ComponentPublicInstance,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { GateMark } from "./approval-gates-icons";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/approval-gates/approval-gates.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Textarea } from "@danzatsu/agent-ui-vue/textarea";

export type ApprovalGateKind = "tool" | "file" | "agent" | "message";
export type ApprovalGateStatus = "open" | "approved" | "edited" | "rejected";
export type ApprovalDecisionKind = "approved" | "edited" | "rejected";

export interface ApprovalDiffLine {
  type: "add" | "del" | "same";
  text: string;
}

export interface ApprovalDiffFile {
  file: string;
  lines: ApprovalDiffLine[];
}

export interface ApprovalGate {
  id: string;
  agent: string;
  avatar?: string;
  logo?: string;
  kind: ApprovalGateKind;
  action: string;
  reason: string;
  status: ApprovalGateStatus;
  at?: string;
  input?: string;
  diff?: ApprovalDiffFile[];
  files?: string[];
  context?: string[];
  holds?: string[];
  note?: string;
}

export interface ApprovalGatesProps {
  gates: ApprovalGate[];
  task?: string;
  live?: boolean;
  onDecide?: (id: string, decision: ApprovalDecisionKind, value?: string) => void;
  title?: string;
  className?: string;
}

const KIND_WORD: Record<ApprovalGateKind, string> = {
  tool: "Tool call",
  file: "File change",
  agent: "Sub-agent",
  message: "Message",
};

const INPUT_LABEL: Record<ApprovalGateKind, string> = {
  tool: "Arguments",
  file: "Changes",
  agent: "Instructions",
  message: "Message",
};

const STATUS_WORD: Record<ApprovalGateStatus, string> = {
  open: "Waiting for you",
  approved: "Approved",
  edited: "Approved with changes",
  rejected: "Rejected",
};

const STATUS_PHRASE: Record<ApprovalGateStatus, string> = {
  open: "waiting for you",
  approved: "approved",
  edited: "edited, then approved",
  rejected: "stopped the run",
};

const PILL_WORD = {
  waiting: "Waiting on you",
  running: "Running",
  done: "Done",
  stopped: "Stopped",
} as const;

type GateState = keyof typeof PILL_WORD;

type LocalDecision = { status: ApprovalGateStatus; note?: string; order: number };

const plural = (value: number, singular: string): string =>
  `${value.toLocaleString("en-US")} ${value === 1 ? singular : `${singular}s`}`;

const avatarSrc = (url: string): string | undefined =>
  /^(https?:|data:|\/)/.test(url) ? url : undefined;

function instanceElement(node: Element | ComponentPublicInstance | null): HTMLElement | null {
  if (!node) return null;
  if (node instanceof Element) return node as HTMLElement;
  return (node as ComponentPublicInstance).$el as HTMLElement;
}

function Chevron(open: boolean): VNode {
  return h(
    "svg",
    { width: "12", height: "12", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "1.8",
        "data-open": open ? "" : undefined,
      }),
    ],
  );
}

function LockIcon(size = 11): VNode {
  return h(
    "svg",
    { width: size, height: size, viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M4.27 18.84C4.49 20.52 5.88 21.82 7.56 21.9C8.98 21.97 10.42 22 12 22C13.58 22 15.02 21.97 16.44 21.9C18.12 21.82 19.51 20.52 19.73 18.84C19.88 17.75 20 16.64 20 15.5C20 14.36 19.88 13.25 19.73 12.16C19.51 10.49 18.12 9.18 16.44 9.1C15.02 9.03 13.58 9 12 9C10.42 9 8.98 9.03 7.56 9.1C5.88 9.18 4.49 10.49 4.27 12.16C4.12 13.25 4 14.36 4 15.5C4 16.64 4.12 17.75 4.27 18.84Z",
        stroke: "currentColor",
        "stroke-width": "2",
      }),
      h("path", {
        d: "M7.5 9V6.5C7.5 4.01 9.51 2 12 2C14.49 2 16.5 4.01 16.5 6.5V9",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "2",
      }),
    ],
  );
}

function CheckIcon(size = 10): VNode {
  return h(
    "svg",
    { width: size, height: size, viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M5 14.5C5 14.5 6.5 14.5 8.5 18C8.5 18 14.06 8.83 19 7",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "3",
      }),
    ],
  );
}

function CrossIcon(size = 10): VNode {
  return h(
    "svg",
    { width: size, height: size, viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M7 7L17 17M17 7L7 17",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "3",
      }),
    ],
  );
}

function runText(
  open: ApprovalGate[],
  holds: number,
  live: boolean,
  stoppedBy: ApprovalGate | undefined,
  total: number,
): string {
  if (stoppedBy) return `Stopped at “${stoppedBy.action}”`;
  if (open.length > 0) {
    const steps =
      holds > 0 ? `${plural(holds, "step")} ${holds === 1 ? "waits" : "wait"}` : "the run waits";
    return `Paused – ${steps} on ${plural(open.length, "gate")}`;
  }
  if (live) return "Running – nothing waits";
  return total > 0 ? "Every gate is through" : "No approvals in this run";
}

export const ApprovalGates = defineComponent({
  name: "ApprovalGates",
  inheritAttrs: false,
  props: {
    gates: { type: Array as PropType<ApprovalGate[]>, required: true },
    task: { type: String, default: undefined },
    live: { type: Boolean, default: false },
    onDecide: {
      type: Function as PropType<
        (id: string, decision: ApprovalDecisionKind, value?: string) => void
      >,
      default: undefined,
    },
    title: { type: String, default: "Approvals" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const decided = shallowRef<Record<string, LocalDecision>>({});
    const selectedId = shallowRef<string | null>(null);
    const editing = shallowRef(false);
    const draft = shallowRef("");
    const expanded = shallowRef<Record<string, boolean>>({});
    const leaving = shallowRef<{ gate: ApprovalGate; decision: ApprovalDecisionKind } | null>(null);
    const fresh = shallowRef<string[]>([]);
    const message = shallowRef("");
    const frontH = shallowRef(0);
    const floor = shallowRef(0);
    const rid = useId();
    const approveRef = shallowRef<HTMLButtonElement | ComponentPublicInstance | null>(null);
    const editRef = shallowRef<HTMLButtonElement | ComponentPublicInstance | null>(null);
    const stackRef = shallowRef<HTMLDivElement | null>(null);
    const cardEl = shallowRef<HTMLElement | null>(null);
    const inputRef = shallowRef<HTMLTextAreaElement | ComponentPublicInstance | null>(null);
    let wantFocus = false;
    let wantEdit = false;
    let previousTop: ApprovalGate | undefined;
    const heights = new Map<string, number>();
    let known: Set<string> | null = null;
    let leavingTimer: ReturnType<typeof setTimeout> | undefined;
    let freshTimer: ReturnType<typeof setTimeout> | undefined;

    const resolved = computed<ApprovalGate[]>(() =>
      props.gates.map((gate) => {
        const local = decided.value[gate.id];
        if (!local || gate.status !== "open") return gate;
        return {
          ...gate,
          status: local.status,
          note: local.note ?? gate.note,
          at: "just now",
        };
      }),
    );
    const open = computed(() => resolved.value.filter((gate) => gate.status === "open"));
    const done = computed(() =>
      resolved.value
        .filter((gate) => gate.status !== "open")
        .map((gate, at) => {
          const local = decided.value[gate.id];
          return { gate, rank: local ? 10_000 + local.order : at };
        })
        .toSorted((a, b) => b.rank - a.rank)
        .map((entry) => entry.gate),
    );
    const stoppedBy = computed(() => done.value.find((gate) => gate.status === "rejected"));
    const state = computed<GateState>(() =>
      stoppedBy.value
        ? "stopped"
        : open.value.length > 0
          ? "waiting"
          : props.live
            ? "running"
            : "done",
    );
    const top = computed(
      () => open.value.find((gate) => gate.id === selectedId.value) ?? open.value[0],
    );
    const index = computed(() => (top.value ? open.value.indexOf(top.value) : -1));
    const queue = computed(() =>
      top.value ? [...open.value.slice(index.value), ...open.value.slice(0, index.value)] : [],
    );
    const behind = computed(() => queue.value.slice(1, 3));
    const holds = computed(() =>
      open.value.reduce((total, gate) => total + (gate.holds?.length ?? 0), 0),
    );

    watch(
      [top, cardEl],
      () => {
        if (!top.value) {
          heights.clear();
          return undefined;
        }
        const el = cardEl.value;
        if (!el) return undefined;
        const current = top.value;
        const measure = () => {
          if (!current) return;
          // offsetHeight is the layout box: the card animates in with a scale transform,
          // which getBoundingClientRect would report smaller than the settled card.
          const height = el.offsetHeight;
          heights.set(current.id, height);
          const tallest = Math.max(...heights.values());
          frontH.value = height;
          floor.value = tallest;
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(el);
        return () => observer.disconnect();
      },
      { immediate: true, flush: "post" },
    );

    watch(
      [resolved, open],
      () => {
        const ids = resolved.value.map((gate) => gate.id);
        if (known === null) {
          known = new Set(ids);
          return undefined;
        }
        const added = open.value.filter((gate) => !known?.has(gate.id)).map((gate) => gate.id);
        known = new Set(ids);
        if (added.length === 0) return undefined;
        fresh.value = added;
        freshTimer = setTimeout(() => {
          fresh.value = [];
        }, 620);
        return () => clearTimeout(freshTimer);
      },
      { immediate: true, flush: "post" },
    );

    watch(
      editing,
      (value) => {
        if (!value) return;
        instanceElement(inputRef.value)?.focus();
      },
      { flush: "post" },
    );

    watch(
      [top, resolved, decided],
      () => {
        const previous = previousTop;
        previousTop = top.value;
        if (!previous || previous.id === top.value?.id || decided.value[previous.id]) return;
        const current = resolved.value.find((gate) => gate.id === previous.id);
        if (current && current.status !== "open") {
          leaving.value = { gate: previous, decision: current.status as ApprovalDecisionKind };
        }
      },
      { immediate: true, flush: "pre" },
    );

    watch(
      leaving,
      (value) => {
        if (!value) return undefined;
        leavingTimer = setTimeout(() => {
          leaving.value = null;
        }, 360);
        return () => clearTimeout(leavingTimer);
      },
      { flush: "post" },
    );

    const decide = (gate: ApprovalGate, decision: ApprovalDecisionKind, value?: string): void => {
      const note =
        decision === "edited" && value !== undefined
          ? gate.kind === "file"
            ? `Asked for: ${value}`
            : `Changed to: ${value}`
          : undefined;
      const left = open.value.length - 1;
      decided.value = {
        ...decided.value,
        [gate.id]: { status: decision, note, order: Object.keys(decided.value).length },
      };
      leaving.value = { gate, decision };
      editing.value = false;
      selectedId.value = null;
      props.onDecide?.(gate.id, decision, value);
      message.value = `${STATUS_WORD[decision]}: ${gate.action}. ${
        left > 0 ? `${plural(left, "request")} left` : "Nothing waits any more"
      }`;
      wantFocus = true;
    };

    const move = (step: number): void => {
      if (open.value.length < 2) return;
      const at = top.value ? open.value.indexOf(top.value) : 0;
      const next = open.value[(at + step + open.value.length) % open.value.length];
      if (!next) return;
      const hadFocus = stackRef.value?.contains(document.activeElement) ?? false;
      selectedId.value = next.id;
      editing.value = false;
      if (hadFocus) wantFocus = true;
    };

    const keys = (event: KeyboardEvent): void => {
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("textarea")) return;
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      if (open.value.length < 2) return;
      event.preventDefault();
      move(event.key === "ArrowRight" ? 1 : -1);
    };

    const stackStyle = computed(() =>
      withVars({
        "--ui-gatec-front-h": `${Math.round(frontH.value)}px`,
        "--ui-gatec-floor": `${Math.round(floor.value)}px`,
      }),
    );

    const renderDiff = (gate: ApprovalGate, full: boolean): VNode | null => {
      if (!gate.diff || gate.diff.length === 0) return null;
      return h("div", { class: "ui-gatec__section" }, [
        h("span", { class: "ui-gatec__label" }, INPUT_LABEL[gate.kind]),
        h(
          "div",
          {
            class: "ui-gatec__diff",
            tabindex: 0,
            "aria-label": INPUT_LABEL[gate.kind],
            "data-full": full ? "" : undefined,
          },
          gate.diff.map((file) =>
            h("div", { class: "ui-gatec__file", key: file.file }, [
              h("span", { class: "ui-gatec__file-name", dir: "auto", title: file.file }, file.file),
              h(
                "pre",
                null,
                file.lines.map((line, index2) =>
                  h(
                    "span",
                    {
                      class: "ui-gatec__dl",
                      "data-type": line.type === "same" ? "ctx" : line.type,
                      key: `${line.type}-${index2}`,
                    },
                    [
                      h("span", { "aria-hidden": "true" }, [
                        line.type === "add" ? "+" : line.type === "del" ? "−" : "",
                      ]),
                      line.type === "same"
                        ? null
                        : h(
                            "span",
                            { class: "ui-gatec__sr" },
                            line.type === "add" ? "Added:" : "Removed:",
                          ),
                      line.text,
                    ],
                  ),
                ),
              ),
            ]),
          ),
        ),
      ]);
    };

    const renderInput = (gate: ApprovalGate, full: boolean): VNode | null => {
      if (!gate.input) return null;
      return h("div", { class: "ui-gatec__section" }, [
        h("span", { class: "ui-gatec__label" }, INPUT_LABEL[gate.kind]),
        h(
          "pre",
          {
            class: "ui-gatec__data",
            "data-mono": "",
            "data-full": full ? "" : undefined,
            dir: "auto",
            tabindex: 0,
            "aria-label": INPUT_LABEL[gate.kind],
          },
          gate.input,
        ),
      ]);
    };

    const captureFocus = (slot: "approve" | "edit") => (node: unknown) => {
      const el = instanceElement(node as Element | ComponentPublicInstance | null);
      if (!el) return;
      if (slot === "approve" ? wantFocus : wantEdit) {
        if (slot === "approve") wantFocus = false;
        else wantEdit = false;
        el.focus();
      }
    };

    const renderCard = (
      gate: ApprovalGate,
      options: { full: boolean; draft: string; editing: boolean },
    ): VNode => {
      const isEditing = options.editing;
      const avatarUrl = gate.avatar ? avatarSrc(gate.avatar) : undefined;
      return h(
        "section",
        {
          class: "ui-gatec__card",
          "aria-label": `${gate.action} – ${STATUS_PHRASE[gate.status]}`,
          "data-fresh": fresh.value.includes(gate.id) ? "" : undefined,
          ref: (element: unknown) => {
            cardEl.value = instanceElement(element as Element | ComponentPublicInstance | null);
          },
        },
        [
          h("div", { class: "ui-gatec__card-top" }, [
            h("span", { class: "ui-gatec__avatar", "data-logo": gate.logo ? "" : undefined }, [
              gate.logo
                ? GateMark({ name: gate.logo })
                : avatarUrl
                  ? h("img", { src: avatarUrl, alt: "", width: 20, height: 20 })
                  : gate.agent.slice(0, 1),
            ]),
            h("span", { class: "ui-gatec__card-who", dir: "auto" }, [
              h("span", { class: "ui-gatec__card-agent" }, gate.agent),
              ` · ${KIND_WORD[gate.kind]}`,
              gate.at ? ` · ${gate.at}` : "",
            ]),
            h("span", { class: "ui-gatec__badge", "data-status": gate.status }, [
              LockIcon(11),
              "Blocking",
            ]),
          ]),
          h("div", { class: "ui-gatec__card-body" }, [
            h("h3", { class: "ui-gatec__card-action", dir: "auto" }, gate.action),
            h("p", { class: "ui-gatec__card-why", dir: "auto" }, gate.reason),
            isEditing
              ? h("div", { class: "ui-gatec__section" }, [
                  h(
                    "span",
                    { class: "ui-gatec__label" },
                    gate.kind === "file" ? "What should change?" : INPUT_LABEL[gate.kind],
                  ),
                  h(Textarea, {
                    unstyled: true,
                    className: "ui-gatec__edit",
                    "data-mono": gate.kind === "tool" ? "" : undefined,
                    ref: inputRef,
                    "aria-label":
                      gate.kind === "file"
                        ? "What should change"
                        : `Edit ${INPUT_LABEL[gate.kind].toLowerCase()}`,
                    placeholder:
                      gate.kind === "file"
                        ? "e.g. Keep the old price for existing customers"
                        : undefined,
                    spellCheck: gate.kind !== "tool",
                    value: options.draft,
                    onValueChange: (next: string) => {
                      draft.value = next;
                    },
                    onKeydown: (event: KeyboardEvent) => {
                      if (event.key === "Escape") {
                        event.stopPropagation();
                        editing.value = false;
                        wantEdit = true;
                        return;
                      }
                      if (
                        event.key === "Enter" &&
                        (event.metaKey || event.ctrlKey) &&
                        options.draft.trim().length > 0
                      ) {
                        event.preventDefault();
                        decide(gate, "edited", options.draft);
                      }
                    },
                    rows:
                      gate.kind === "file"
                        ? 3
                        : Math.min(9, Math.max(3, options.draft.split("\n").length + 1)),
                  }),
                ])
              : gate.diff && gate.diff.length > 0
                ? renderDiff(gate, options.full)
                : renderInput(gate, options.full),
            gate.context?.length || gate.files?.length
              ? h("div", { class: "ui-gatec__extra" }, [
                  h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-gatec__more",
                      "aria-expanded": options.full,
                      "aria-controls": `${rid}-${gate.id}-more`,
                      onClick: () => {
                        expanded.value = {
                          ...expanded.value,
                          [gate.id]: !options.full,
                        };
                      },
                    },
                    {
                      default: () => [
                        options.full ? "Less context" : "Full context",
                        h(
                          "span",
                          {
                            class: "ui-gatec__more-chev",
                            "data-open": options.full ? "" : undefined,
                          },
                          [Chevron(options.full)],
                        ),
                      ],
                    },
                  ),
                  h(
                    "div",
                    {
                      class: "ui-gatec__fold",
                      id: `${rid}-${gate.id}-more`,
                      "data-open": options.full ? "" : undefined,
                      inert: !options.full || undefined,
                    },
                    [
                      h("div", { class: "ui-gatec__fold-in" }, [
                        gate.context && gate.context.length > 0
                          ? h("div", { class: "ui-gatec__section" }, [
                              h("span", { class: "ui-gatec__label" }, "Before this"),
                              h(
                                "ol",
                                {
                                  class: "ui-gatec__context",
                                  tabindex: 0,
                                  "aria-label": "Steps before this",
                                },
                                gate.context.map((step) =>
                                  h("li", { dir: "auto", key: step }, step),
                                ),
                              ),
                            ])
                          : null,
                        gate.files && gate.files.length > 0
                          ? h("div", { class: "ui-gatec__section" }, [
                              h("span", { class: "ui-gatec__label" }, "Touches"),
                              h(
                                "ul",
                                { class: "ui-gatec__files" },
                                gate.files.map((file) =>
                                  h("li", { dir: "auto", title: file, key: file }, file),
                                ),
                              ),
                            ])
                          : null,
                      ]),
                    ],
                  ),
                ])
              : null,
          ]),
          h("div", { class: "ui-gatec__actions" }, [
            isEditing
              ? h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-gatec__btn",
                    "data-quiet": "",
                    onClick: () => {
                      editing.value = false;
                      wantEdit = true;
                    },
                    key: "cancel",
                  },
                  { default: () => "Cancel" },
                )
              : null,
            isEditing
              ? h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-gatec__btn",
                    "data-primary": "",
                    disabled: options.draft.trim().length === 0,
                    onClick: () => decide(gate, "edited", options.draft),
                    key: "save",
                  },
                  { default: () => "Approve with changes" },
                )
              : null,
            !isEditing
              ? h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-gatec__btn",
                    "data-quiet": "",
                    "data-edit": "",
                    ref: captureFocus("edit"),
                    onClick: () => {
                      draft.value = gate.kind === "file" ? "" : (gate.input ?? "");
                      editing.value = true;
                    },
                    key: "edit",
                  },
                  {
                    default: () => [
                      h(
                        "svg",
                        {
                          width: "14",
                          height: "14",
                          viewBox: "0 0 24 24",
                          fill: "none",
                          "aria-hidden": "true",
                        },
                        [
                          h("path", {
                            d: "M14.07 3.89C14.82 3.08 15.19 2.67 15.59 2.44C16.54 1.87 17.72 1.85 18.69 2.39C19.09 2.62 19.48 3.01 20.25 3.79C21.01 4.58 21.4 4.97 21.62 5.38C22.14 6.37 22.13 7.57 21.57 8.55C21.34 8.96 20.94 9.34 20.15 10.1L10.75 19.15C9.25 20.6 8.5 21.32 7.57 21.68C6.63 22.05 5.6 22.02 3.55 21.97L3.27 21.96C2.64 21.94 2.33 21.94 2.14 21.73C1.96 21.52 1.99 21.2 2.04 20.57L2.06 20.22C2.2 18.42 2.27 17.53 2.62 16.72C2.97 15.91 3.58 15.26 4.79 13.94L14.07 3.89Z",
                            stroke: "currentColor",
                            "stroke-width": "1.8",
                            "stroke-linejoin": "round",
                          }),
                          h("path", {
                            d: "M13 4L20 11",
                            stroke: "currentColor",
                            "stroke-width": "1.8",
                            "stroke-linejoin": "round",
                          }),
                        ],
                      ),
                      gate.kind === "file" ? "Ask for changes" : "Edit",
                    ],
                  },
                )
              : null,
            !isEditing ? h("span", { class: "ui-gatec__spacer", key: "spacer" }) : null,
            !isEditing
              ? h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-gatec__btn",
                    onClick: () => decide(gate, "rejected"),
                    key: "reject",
                  },
                  { default: () => "Reject" },
                )
              : null,
            !isEditing
              ? h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-gatec__btn",
                    "data-primary": "",
                    "data-approve": "",
                    ref: captureFocus("approve"),
                    onClick: () => decide(gate, "approved"),
                    key: "approve",
                  },
                  { default: () => "Approve" },
                )
              : null,
          ]),
        ],
      );
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const currentTop = top.value;
      const currentOpen = open.value;
      const currentDone = done.value;
      const currentState = state.value;
      const leavingValue = leaving.value;

      return h(
        "div",
        {
          ...rest,
          class: cn("ui-gatec", props.className, attrClass as string | undefined),
          "data-state": currentState,
          onKeydown: keys,
        },
        [
          h("div", { class: "ui-gatec__summary" }, [
            h("header", { class: "ui-gatec__bar" }, [
              h("span", { class: "ui-gatec__mark" }, [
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
                      x: "3.4",
                      y: "1.6",
                      width: "9.2",
                      height: "3",
                      rx: "1.2",
                      fill: "currentColor",
                      opacity: "0.3",
                    }),
                    h("rect", {
                      x: "2.2",
                      y: "3.6",
                      width: "11.6",
                      height: "3.4",
                      rx: "1.3",
                      fill: "currentColor",
                      opacity: "0.55",
                    }),
                    h("rect", {
                      x: "1",
                      y: "6.2",
                      width: "14",
                      height: "8.2",
                      rx: "2",
                      fill: "currentColor",
                    }),
                  ],
                ),
              ]),
              h("span", { class: "ui-gatec__title" }, props.title),
              props.task
                ? h("span", { class: "ui-gatec__task", dir: "auto", title: props.task }, props.task)
                : null,
              h("span", { class: "ui-gatec__pill", "data-state": currentState }, [
                currentState === "waiting" || currentState === "running"
                  ? h("span", { class: "ui-gatec__pulse", "aria-hidden": "true" })
                  : null,
                PILL_WORD[currentState],
              ]),
            ]),
            h("dl", { class: "ui-gatec__stats" }, [
              h("div", { class: "ui-gatec__stat" }, [
                h("dt", null, "Waiting on you"),
                h("dd", null, currentOpen.length),
              ]),
              h("div", { class: "ui-gatec__stat" }, [
                h("dt", null, "Decided"),
                h("dd", null, `${currentDone.length}/${resolved.value.length}`),
              ]),
              h("div", { class: "ui-gatec__stat", "data-wide": "" }, [
                h("dt", null, "Run"),
                h("dd", null, [
                  h(
                    "span",
                    {
                      class: "ui-gatec__run",
                      dir: "auto",
                      title: runText(
                        currentOpen,
                        holds.value,
                        props.live,
                        stoppedBy.value,
                        resolved.value.length,
                      ),
                    },
                    runText(
                      currentOpen,
                      holds.value,
                      props.live,
                      stoppedBy.value,
                      resolved.value.length,
                    ),
                  ),
                ]),
              ]),
            ]),
          ]),
          h("div", { class: "ui-gatec__body" }, [
            h(
              "div",
              {
                ref: stackRef,
                class: "ui-gatec__stack",
                tabindex: -1,
                role: "group",
                "aria-roledescription": "stack",
                "aria-label": currentTop
                  ? `${plural(currentOpen.length, "request")} waiting – ${index.value + 1} of ${currentOpen.length}`
                  : "Nothing waits",
                "data-count": Math.min(queue.value.length, 3),
                style: stackStyle.value,
              },
              [
                h("div", { class: "ui-gatec__pile" }, [
                  ...behind.value.map((gate, layer) => {
                    const k = layer + 1;
                    return h(
                      Button,
                      {
                        unstyled: true,
                        type: "button",
                        className: "ui-gatec__back",
                        key: gate.id,
                        tabindex: -1,
                        "aria-hidden": "true",
                        "data-fresh": fresh.value.includes(gate.id) ? "" : undefined,
                        style: withVars({ "--ui-gatec-k": k }),
                        onClick: () => {
                          selectedId.value = gate.id;
                        },
                      },
                      {
                        default: () => [
                          h("span", { class: "ui-gatec__back-text", dir: "auto" }, gate.action),
                        ],
                      },
                    );
                  }),
                  leavingValue
                    ? h(
                        "div",
                        {
                          class: "ui-gatec__card ui-gatec__card--leaving",
                          "data-decision": leavingValue.decision,
                          "aria-hidden": "true",
                          key: `${leavingValue.gate.id}~out`,
                        },
                        [
                          h("div", { class: "ui-gatec__card-top" }, [
                            h(
                              "span",
                              {
                                class: "ui-gatec__avatar",
                                "data-logo": leavingValue.gate.logo ? "" : undefined,
                              },
                              [
                                leavingValue.gate.logo
                                  ? GateMark({ name: leavingValue.gate.logo })
                                  : leavingValue.gate.avatar && avatarSrc(leavingValue.gate.avatar)
                                    ? h("img", {
                                        src: avatarSrc(leavingValue.gate.avatar),
                                        alt: "",
                                        width: 20,
                                        height: 20,
                                      })
                                    : leavingValue.gate.agent.slice(0, 1),
                              ],
                            ),
                            h("span", { class: "ui-gatec__card-who", dir: "auto" }, [
                              leavingValue.gate.agent,
                            ]),
                            h(
                              "span",
                              { class: "ui-gatec__badge", "data-status": leavingValue.decision },
                              [STATUS_WORD[leavingValue.decision]],
                            ),
                          ]),
                          h("div", { class: "ui-gatec__card-body" }, [
                            h(
                              "p",
                              { class: "ui-gatec__card-action", dir: "auto" },
                              leavingValue.gate.action,
                            ),
                          ]),
                        ],
                      )
                    : null,
                  currentTop
                    ? renderCard(currentTop, {
                        full: expanded.value[currentTop.id] ?? false,
                        draft: draft.value,
                        editing: editing.value,
                      })
                    : h("section", { class: "ui-gatec__card ui-gatec__card--empty" }, [
                        h(
                          "span",
                          {
                            class: "ui-gatec__empty-mark",
                            "data-state": currentState,
                            "aria-hidden": "true",
                          },
                          [stoppedBy.value ? CrossIcon(12) : CheckIcon(12)],
                        ),
                        h(
                          "p",
                          { class: "ui-gatec__empty-title" },
                          stoppedBy.value
                            ? "The run stopped"
                            : props.live
                              ? "Nothing waits for you"
                              : resolved.value.length > 0
                                ? "Every gate is through"
                                : "No approvals in this run",
                        ),
                        h(
                          "p",
                          { class: "ui-gatec__empty-sub" },
                          stoppedBy.value
                            ? `“${stoppedBy.value.action}” was rejected – nothing after it runs`
                            : props.live
                              ? "New requests show up here as the agents ask"
                              : "The run needed you for nothing else",
                        ),
                      ]),
                ]),
              ],
            ),
            currentTop
              ? h("div", { class: "ui-gatec__after" }, [
                  h(
                    "div",
                    {
                      class: "ui-gatec__pager",
                      "data-off": currentOpen.length < 2 ? "" : undefined,
                      inert: currentOpen.length < 2 || undefined,
                    },
                    [
                      h(
                        Button,
                        {
                          unstyled: true,
                          type: "button",
                          className: "ui-gatec__page",
                          "aria-label": "Previous request",
                          onClick: () => move(-1),
                          key: "prev",
                        },
                        {
                          default: () => [
                            h(
                              "svg",
                              {
                                width: "12",
                                height: "12",
                                viewBox: "0 0 24 24",
                                fill: "none",
                                "aria-hidden": "true",
                                style: { transform: "rotate(90deg)" },
                              },
                              [
                                h("path", {
                                  d: "M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9",
                                  stroke: "currentColor",
                                  "stroke-linecap": "round",
                                  "stroke-linejoin": "round",
                                  "stroke-width": "1.8",
                                }),
                              ],
                            ),
                          ],
                        },
                      ),
                      h(
                        "span",
                        { class: "ui-gatec__page-n", "aria-hidden": "true" },
                        `${index.value + 1} of ${currentOpen.length}`,
                      ),
                      h(
                        Button,
                        {
                          unstyled: true,
                          type: "button",
                          className: "ui-gatec__page",
                          "aria-label": "Next request",
                          onClick: () => move(1),
                          key: "next",
                        },
                        {
                          default: () => [
                            h(
                              "svg",
                              {
                                width: "12",
                                height: "12",
                                viewBox: "0 0 24 24",
                                fill: "none",
                                "aria-hidden": "true",
                                style: { transform: "rotate(-90deg)" },
                              },
                              [
                                h("path", {
                                  d: "M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9",
                                  stroke: "currentColor",
                                  "stroke-linecap": "round",
                                  "stroke-linejoin": "round",
                                  "stroke-width": "1.8",
                                }),
                              ],
                            ),
                          ],
                        },
                      ),
                    ],
                  ),
                  currentTop.holds && currentTop.holds.length > 0
                    ? h("p", { class: "ui-gatec__holds", title: currentTop.holds.join(", ") }, [
                        LockIcon(11),
                        h("span", null, [
                          `Holds ${currentTop.holds.length} ${currentTop.holds.length === 1 ? "step" : "steps"}: `,
                          h("span", { class: "ui-gatec__held" }, currentTop.holds.join(", ")),
                        ]),
                      ])
                    : null,
                ])
              : null,
            currentDone.length > 0
              ? h("div", { class: "ui-gatec__done" }, [
                  h("span", { class: "ui-gatec__label" }, "Decided"),
                  h(
                    "ol",
                    { class: "ui-gatec__rows" },
                    currentDone.map((gate) => {
                      const isOpen = expanded.value[gate.id] ?? false;
                      return h(
                        "li",
                        {
                          class: "ui-gatec__row",
                          key: gate.id,
                          "data-status": gate.status,
                          "data-open": isOpen ? "" : undefined,
                          "data-fresh": fresh.value.includes(gate.id) ? "" : undefined,
                        },
                        [
                          h(
                            Button,
                            {
                              unstyled: true,
                              type: "button",
                              className: "ui-gatec__row-head",
                              "aria-expanded": isOpen,
                              "aria-controls": `${rid}-${gate.id}-row`,
                              onClick: () => {
                                expanded.value = {
                                  ...expanded.value,
                                  [gate.id]: !isOpen,
                                };
                              },
                            },
                            {
                              default: () => [
                                h(
                                  "span",
                                  {
                                    class: "ui-gatec__row-mark",
                                    "data-status": gate.status,
                                    "aria-hidden": "true",
                                  },
                                  [gate.status === "rejected" ? CrossIcon() : CheckIcon()],
                                ),
                                h(
                                  "span",
                                  {
                                    class: "ui-gatec__row-action",
                                    dir: "auto",
                                    title: gate.action,
                                  },
                                  gate.action,
                                ),
                                h("span", { class: "ui-gatec__row-who", dir: "auto" }, gate.agent),
                                h(
                                  "span",
                                  { class: "ui-gatec__row-outcome", "data-status": gate.status },
                                  [
                                    gate.status === "rejected"
                                      ? h("span", { class: "ui-gatec__row-tag" }, "Stopped the run")
                                      : STATUS_WORD[gate.status],
                                    gate.at
                                      ? h("span", { class: "ui-gatec__row-at" }, ` · ${gate.at}`)
                                      : null,
                                  ],
                                ),
                                h(
                                  "span",
                                  {
                                    class: "ui-gatec__row-chev",
                                    "data-open": isOpen ? "" : undefined,
                                  },
                                  [Chevron(isOpen)],
                                ),
                              ],
                            },
                          ),
                          h(
                            "div",
                            {
                              class: "ui-gatec__fold",
                              id: `${rid}-${gate.id}-row`,
                              "data-open": isOpen ? "" : undefined,
                              inert: !isOpen || undefined,
                            },
                            [
                              h("div", { class: "ui-gatec__fold-in ui-gatec__row-body" }, [
                                h("p", { class: "ui-gatec__card-why", dir: "auto" }, gate.reason),
                                gate.note
                                  ? h(
                                      "p",
                                      {
                                        class: "ui-gatec__note",
                                        "data-status": gate.status,
                                        dir: "auto",
                                      },
                                      gate.note,
                                    )
                                  : null,
                                gate.input
                                  ? h("div", { class: "ui-gatec__section" }, [
                                      h(
                                        "span",
                                        { class: "ui-gatec__label" },
                                        INPUT_LABEL[gate.kind],
                                      ),
                                      h(
                                        "pre",
                                        {
                                          class: "ui-gatec__data",
                                          "data-mono": "",
                                          dir: "auto",
                                          tabindex: 0,
                                          "aria-label": INPUT_LABEL[gate.kind],
                                        },
                                        gate.input,
                                      ),
                                    ])
                                  : gate.diff && gate.diff.length > 0
                                    ? renderDiff(gate, false)
                                    : null,
                              ]),
                            ],
                          ),
                        ],
                      );
                    }),
                  ),
                ])
              : null,
          ]),
          h(
            "span",
            { class: "ui-gatec__sr", role: "status", "aria-live": "polite" },
            message.value,
          ),
        ],
      );
    };
  },
});
