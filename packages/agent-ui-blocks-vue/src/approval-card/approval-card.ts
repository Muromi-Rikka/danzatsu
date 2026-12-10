import {
  computed,
  defineComponent,
  h,
  onMounted,
  onScopeDispose,
  shallowRef,
  useId,
  watch,
  type PropType,
  type ShallowRef,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/approval-card/approval-card.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Checkbox } from "@danzatsu/agent-ui-vue/checkbox";

export type ApprovalStatus = "pending" | "approved" | "denied";
export type ApprovalRisk = "low" | "medium" | "high";
export type ApprovalDenyReason = "user" | "timeout";

export interface ApprovalDetail {
  label: string;
  value: VNode | string | number | null;
}

export interface ApprovalCardProps {
  title: string;
  description?: VNode | string | number | null;
  risk?: ApprovalRisk;
  icon?: VNode | string | number | null;
  details?: ApprovalDetail[];
  preview?: VNode | string | number | null;
  status?: ApprovalStatus;
  defaultStatus?: ApprovalStatus;
  onApprove?: (options: { always: boolean }) => void | Promise<void>;
  onDeny?: (options: { reason: ApprovalDenyReason }) => void;
  onEdit?: () => void;
  expiresIn?: number;
  onExpire?: () => void;
  allowAlways?: boolean;
  alwaysLabel?: string;
  approveLabel?: string;
  denyLabel?: string;
  editLabel?: string;
  shortcuts?: boolean;
  label?: VNode | string | number | null;
  actions?: "tray" | "card";
  className?: string;
}

const RISK_WORD: Record<ApprovalRisk, string> = { low: "Low", medium: "Medium", high: "High" };

function shieldIcon(): VNode {
  return h("svg", { viewBox: "0 0 24 24" }, [
    h("path", { d: "M12 3 5 5.8v5.4c0 4.3 2.9 8.2 7 9.8 4.1-1.6 7-5.5 7-9.8V5.8L12 3Z" }),
    h("path", { d: "m9.2 12.2 2 2 3.8-4" }),
  ]);
}

function checkIcon(): VNode {
  return h("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" }, [
    h("path", { pathLength: 1, d: "m3.4 8.4 3 3 6.2-6.6" }),
  ]);
}

function crossIcon(): VNode {
  return h("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" }, [
    h("path", { pathLength: 1, d: "m4 4 8 8M12 4l-8 8" }),
  ]);
}

function clockOf(seconds: number) {
  const safe = Math.max(0, seconds);
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

function timeOf(date: Date | null) {
  if (!date) return "";
  return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function describeSeconds(seconds: number) {
  const value = Math.max(0, seconds);
  const [amount, unit] =
    value < 120
      ? [value, "second"]
      : value < 7200
        ? [Math.round(value / 60), "minute"]
        : [Math.round(value / 3600), "hour"];
  return `${amount} ${unit}${amount === 1 ? "" : "s"}`;
}

interface CountdownProps {
  seconds: number;
  paused: boolean;
  countdownId: string;
  onDone: () => void;
}

const Countdown = defineComponent({
  name: "ApprovalCountdown",
  props: {
    seconds: { type: Number, required: true },
    paused: { type: Boolean, default: false },
    countdownId: { type: String, required: true },
    onDone: { type: Function as PropType<() => void>, required: true },
  },
  setup(props) {
    const left = shallowRef(props.seconds);
    let remaining = props.seconds;

    watch(
      () => props.paused,
      (paused, _previous, onCleanup) => {
        if (paused) return;
        const timer = window.setInterval(() => {
          remaining = Math.max(0, remaining - 1);
          left.value = remaining;
          if (remaining === 0) {
            window.clearInterval(timer);
            props.onDone();
          }
        }, 1000);
        onCleanup(() => window.clearInterval(timer));
      },
      { immediate: true, flush: "post" },
    );

    return () => [
      h(
        "span",
        {
          key: "expires",
          class: "ui-apc__expires",
          "data-paused": props.paused ? "" : undefined,
          "data-low": left.value <= 10 ? "" : undefined,
          "aria-hidden": "true",
        },
        [
          h("svg", { viewBox: "0 0 16 16" }, [
            h("circle", { cx: 8, cy: 8, r: 6 }),
            h("path", { d: "M8 5v3.2l2 1.3" }),
          ]),
          `Expires in ${clockOf(left.value)}`,
        ],
      ),
      h(
        "span",
        { key: "sr", class: "ui-apc__sr", id: props.countdownId },
        `Expires in ${describeSeconds(left.value)} unless approved. The timer pauses while the card is hovered or focused.`,
      ),
    ];
  },
});

function pressProps(pressed: ShallowRef<boolean>) {
  return {
    "data-pressed": pressed.value ? "" : undefined,
    onPointerdown: () => {
      pressed.value = true;
    },
    onPointerup: () => {
      pressed.value = false;
    },
    onPointerleave: () => {
      pressed.value = false;
    },
    onKeydown: (event: KeyboardEvent) => {
      if (event.key === " " || event.key === "Enter") pressed.value = true;
    },
    onKeyup: () => {
      pressed.value = false;
    },
    onBlur: () => {
      pressed.value = false;
    },
  };
}

export const ApprovalCard = defineComponent({
  name: "ApprovalCard",
  inheritAttrs: false,
  props: {
    title: { type: String, required: true },
    description: {
      type: [Object, String, Number, Function] as PropType<VNode | string | number | null>,
      default: undefined,
    },
    risk: { type: String as PropType<ApprovalRisk>, default: undefined },
    icon: {
      type: [Object, String, Number, Function] as PropType<VNode | string | number | null>,
      default: undefined,
    },
    details: { type: Array as PropType<ApprovalDetail[]>, default: undefined },
    preview: {
      type: [Object, String, Number, Function] as PropType<VNode | string | number | null>,
      default: undefined,
    },
    status: { type: String as PropType<ApprovalStatus>, default: undefined },
    defaultStatus: { type: String as PropType<ApprovalStatus>, default: "pending" },
    onApprove: {
      type: Function as PropType<(options: { always: boolean }) => void | Promise<void>>,
      default: undefined,
    },
    onDeny: {
      type: Function as PropType<(options: { reason: ApprovalDenyReason }) => void>,
      default: undefined,
    },
    onEdit: { type: Function as PropType<() => void>, default: undefined },
    expiresIn: { type: Number, default: undefined },
    onExpire: { type: Function as PropType<() => void>, default: undefined },
    allowAlways: { type: Boolean, default: true },
    alwaysLabel: { type: String, default: "Always allow this action" },
    approveLabel: { type: String, default: "Approve" },
    denyLabel: { type: String, default: "Deny" },
    editLabel: { type: String, default: "Edit" },
    shortcuts: { type: Boolean, default: true },
    label: {
      type: [Object, String, Number, Function] as PropType<VNode | string | number | null>,
      default: undefined,
    },
    actions: { type: String as PropType<"tray" | "card">, default: "tray" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs, slots }) {
    const value = shallowRef<ApprovalStatus>(props.status ?? props.defaultStatus);
    const busy = shallowRef(false);
    const always = shallowRef(false);
    const paused = shallowRef(false);
    const entering = shallowRef(false);
    const leaving = shallowRef(false);
    const message = shallowRef("");
    const reason = shallowRef<ApprovalDenyReason>("user");
    const decidedAt = shallowRef<Date | null>(
      (props.status ?? props.defaultStatus) === "pending" ? null : new Date(),
    );
    const mod = /Mac|iPhone|iPad|iPod/.test(navigator.userAgent) ? "⌘" : "Ctrl";
    const root = shallowRef<HTMLDivElement | null>(null);
    const resolvedRow = shallowRef<HTMLDivElement | null>(null);
    let measured = 0;
    let animating = false;
    let heightTimer: number | undefined;
    let pulseTimer: number | undefined;
    const base = useId();

    const current = computed(() => props.status ?? value.value);
    const pending = computed(() => current.value === "pending");

    const editPressed = shallowRef(false);
    const denyPressed = shallowRef(false);
    const approvePressed = shallowRef(false);

    let previous: ApprovalStatus = props.status ?? props.defaultStatus;

    watch(
      current,
      (next) => {
        const last = previous;
        previous = next;
        if (last !== "pending" && next === "pending") {
          leaving.value = false;
          entering.value = true;
          reason.value = "user";
          decidedAt.value = null;
          message.value = "";
          if (pulseTimer) window.clearTimeout(pulseTimer);
          pulseTimer = window.setTimeout(() => {
            entering.value = false;
          }, 500);
          return;
        }
        if (last === "pending" && next !== "pending") {
          entering.value = false;
          leaving.value = true;
          decidedAt.value = new Date();
          message.value = `${next === "approved" ? "Approved" : reason.value === "timeout" ? "Expired" : "Denied"}: ${props.title}`;
          if (pulseTimer) window.clearTimeout(pulseTimer);
          pulseTimer = window.setTimeout(() => {
            leaving.value = false;
          }, 300);
        }
      },
      { flush: "post" },
    );

    onMounted(() => {
      const element = root.value;
      if (!element) return;
      measured = element.offsetHeight;
      if (typeof ResizeObserver === "undefined") return;
      observer = new ResizeObserver(() => {
        if (!animating) measured = element.offsetHeight;
      });
      observer.observe(element);
    });

    let observer: ResizeObserver | undefined;
    onScopeDispose(() => {
      observer?.disconnect();
      if (pulseTimer) window.clearTimeout(pulseTimer);
      if (heightTimer) window.clearTimeout(heightTimer);
    });

    watch(
      pending,
      (_next, _previous, onCleanup) => {
        const element = root.value;
        if (!element) return;
        const from = measured;
        element.style.height = "";
        const to = element.offsetHeight;
        if (from === to) return;
        animating = true;
        element.style.height = `${from}px`;
        void element.getBoundingClientRect();
        element.style.height = `${to}px`;
        heightTimer = window.setTimeout(() => {
          element.style.height = "";
          animating = false;
          measured = element.offsetHeight;
        }, 560);
        onCleanup(() => {
          if (heightTimer) window.clearTimeout(heightTimer);
          element.style.height = "";
          animating = false;
        });
      },
      { flush: "post" },
    );

    const focusResolved = () => {
      const inside = root.value?.contains(document.activeElement) ?? false;
      window.requestAnimationFrame(() => {
        if (inside) resolvedRow.value?.focus();
      });
    };

    const approve = async () => {
      if (busy.value || !pending.value) return;
      busy.value = true;
      try {
        await props.onApprove?.({ always: always.value });
      } catch {
        busy.value = false;
        return;
      }
      busy.value = false;
      focusResolved();
      if (props.status === undefined) value.value = "approved";
    };

    const deny = (nextReason: ApprovalDenyReason) => {
      if (busy.value || !pending.value) return;
      reason.value = nextReason;
      props.onDeny?.({ reason: nextReason });
      focusResolved();
      if (props.status === undefined) value.value = "denied";
    };

    const keys = (event: KeyboardEvent) => {
      if (busy.value || !pending.value) return;
      if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        void approve();
        return;
      }
      if (event.defaultPrevented) return;
      if (event.key === "Escape") {
        event.preventDefault();
        deny("user");
      }
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const descriptionId = `${base}-desc`;
      const titleId = `${base}-title`;
      const resolvedId = `${base}-row`;
      const countdownId = `${base}-countdown`;
      const describedBy = [
        props.description ? descriptionId : null,
        props.expiresIn !== undefined && pending.value ? countdownId : null,
      ]
        .filter(Boolean)
        .join(" ");
      const shown = props.preview !== undefined ? props.preview : slots.default?.();
      const showPending = pending.value || leaving.value;
      const buttonPaused = paused.value || busy.value;

      const box = props.allowAlways
        ? h("label", { class: "ui-apc__always" }, [
            h("span", { class: "ui-apc__box" }, [
              h(Checkbox, {
                unstyled: true,
                "aria-label": props.alwaysLabel,
                checked: always.value,
                disabled: busy.value,
                onCheckedChange: (checked: unknown) => {
                  always.value = checked === true;
                },
              }),
              h("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" }, [
                h("path", { d: "M4 8.3 6.8 11 12 5.2" }),
              ]),
            ]),
            h("span", { class: "ui-apc__always-label" }, props.alwaysLabel),
          ])
        : null;

      const actionButtons = h("div", { class: "ui-apc__actions" }, [
        props.onEdit
          ? h(
              Button,
              {
                unstyled: true,
                type: "button",
                className: "ui-apc__btn ui-apc__btn--ghost",
                onClick: props.onEdit,
                ...pressProps(editPressed),
              },
              { default: () => props.editLabel },
            )
          : null,
        h(
          Button,
          {
            unstyled: true,
            type: "button",
            className: "ui-apc__btn ui-apc__btn--quiet ui-apc__deny",
            "aria-keyshortcuts": "Escape",
            "aria-disabled": busy.value ? "true" : undefined,
            onClick: () => deny("user"),
            ...pressProps(denyPressed),
          },
          {
            default: () => [
              props.denyLabel,
              props.shortcuts
                ? h("kbd", { class: "ui-apc__kbd", "aria-hidden": "true" }, "Esc")
                : null,
            ],
          },
        ),
        h(
          Button,
          {
            unstyled: true,
            type: "button",
            className: "ui-apc__btn ui-apc__btn--primary ui-apc__approve",
            "aria-keyshortcuts": "Meta+Enter Control+Enter",
            "aria-disabled": busy.value ? "true" : undefined,
            onClick: () => void approve(),
            ...pressProps(approvePressed),
          },
          {
            default: () => [
              props.approveLabel,
              busy.value
                ? h(
                    "svg",
                    { class: "ui-apc__spinner", viewBox: "0 0 16 16", "aria-hidden": "true" },
                    [h("circle", { cx: 8, cy: 8, r: 6 })],
                  )
                : props.shortcuts
                  ? h("kbd", { class: "ui-apc__kbd", "aria-hidden": "true" }, `${mod} ↵`)
                  : null,
            ],
          },
        ),
      ]);

      const countdown =
        props.expiresIn !== undefined && pending.value
          ? h(Countdown, {
              key: `${props.expiresIn}-${props.title}`,
              seconds: props.expiresIn,
              paused: buttonPaused,
              countdownId,
              onDone: () => {
                props.onExpire?.();
                deny("timeout");
              },
            })
          : null;

      const pendingView = h(
        "div",
        {
          class: "ui-apc__pending",
          "data-leaving": leaving.value ? "" : undefined,
          "data-entering": entering.value ? "" : undefined,
        },
        [
          h("div", { class: "ui-apc__card" }, [
            h("div", { class: "ui-apc__head" }, [
              h("span", { class: "ui-apc__icon", "aria-hidden": "true" }, [
                props.icon ?? shieldIcon(),
              ]),
              h("div", { class: "ui-apc__titles" }, [
                h(
                  "h3",
                  { class: "ui-apc__title", dir: "auto", title: props.title, id: titleId },
                  props.title,
                ),
                props.description
                  ? h(
                      "p",
                      {
                        class: "ui-apc__desc",
                        dir: "auto",
                        title:
                          typeof props.description === "string" ? props.description : undefined,
                        id: descriptionId,
                      },
                      [props.description],
                    )
                  : null,
              ]),
              props.risk
                ? h("span", { class: "ui-apc__risk", "data-risk": props.risk }, [
                    h("span", { class: "ui-apc__risk-dot", "aria-hidden": "true" }),
                    RISK_WORD[props.risk],
                    h("span", { class: "ui-apc__risk-word" }, " risk"),
                  ])
                : null,
            ]),
            shown !== undefined || (props.details && props.details.length > 0)
              ? h("div", { class: "ui-apc__preview" }, [
                  shown !== undefined
                    ? h("div", { class: "ui-apc__custom" }, shown as never)
                    : null,
                  props.details && props.details.length > 0
                    ? h(
                        "dl",
                        { class: "ui-apc__details" },
                        props.details.map((detail, index) =>
                          h("div", { class: "ui-apc__detail", key: `${detail.label}:${index}` }, [
                            h("dt", { dir: "auto", title: detail.label }, detail.label),
                            h("dd", { dir: "auto" }, [detail.value]),
                          ]),
                        ),
                      )
                    : null,
                ])
              : null,
            props.actions === "tray" ? box : null,
            props.actions === "card"
              ? h("div", { class: "ui-apc__foot" }, [box, countdown, actionButtons])
              : null,
          ]),
          props.actions === "tray"
            ? h("div", { class: "ui-apc__foot" }, [countdown, actionButtons])
            : null,
        ],
      );

      const resolvedView =
        current.value !== "pending"
          ? h(
              "div",
              {
                ref: (node: unknown) => {
                  resolvedRow.value = node as HTMLDivElement | null;
                },
                class: "ui-apc__card ui-apc__resolved",
                "data-status": current.value,
                tabindex: -1,
                "aria-label": `${current.value === "approved" ? "Approved" : "Denied"}: ${props.title}`,
              },
              [
                h("span", { class: "ui-apc__mark", "aria-hidden": "true" }, [
                  current.value === "approved" ? checkIcon() : crossIcon(),
                ]),
                h("span", { class: "ui-apc__row-title", id: resolvedId }, props.title),
                h("span", { class: "ui-apc__row-status" }, [
                  current.value === "approved" ? "Approved" : "Denied",
                  current.value === "approved" && always.value
                    ? h("span", { class: "ui-apc__row-extra" }, " · Always")
                    : null,
                  decidedAt.value !== null
                    ? h("span", { class: "ui-apc__row-time" }, ` · ${timeOf(decidedAt.value)}`)
                    : null,
                ]),
              ],
            )
          : null;

      return h(
        "div",
        {
          ...rest,
          ref: (node: unknown) => {
            root.value = node as HTMLDivElement | null;
          },
          class: cn("ui-apc", props.className, attrClass as string | undefined),
          role: "group",
          "aria-labelledby": pending.value ? titleId : resolvedId,
          "aria-describedby": describedBy === "" ? undefined : describedBy,
          "aria-busy": busy.value ? "true" : undefined,
          "data-status": current.value,
          "data-actions": props.actions,
          "data-label": props.label !== undefined ? "" : undefined,
          "data-busy": busy.value ? "" : undefined,
          onKeydown: keys,
          onPointerenter: () => {
            paused.value = true;
          },
          onPointerleave: () => {
            paused.value = false;
          },
          onFocusin: () => {
            paused.value = true;
          },
          onFocusout: (event: FocusEvent) => {
            const next = event.relatedTarget as Node | null;
            if (!(event.currentTarget as HTMLElement).contains(next)) paused.value = false;
          },
        },
        [
          props.label !== undefined ? h("p", { class: "ui-apc__label" }, [props.label]) : null,
          showPending ? pendingView : null,
          resolvedView,
          h("span", { class: "ui-apc__sr", role: "status", "aria-live": "polite" }, message.value),
        ],
      );
    };
  },
});
