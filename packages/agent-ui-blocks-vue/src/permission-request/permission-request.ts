import { computed, defineComponent, h, shallowRef, useId, type PropType, type VNode } from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/permission-request/permission-request.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { RadioGroup } from "@danzatsu/agent-ui-vue/radio-group";
import { Radio as UIRadio } from "@ui-sdk/vue/radio";

export type PermissionRisk = "safe" | "risky" | "destructive";
export type PermissionScope = "once" | "timed" | "always";

export interface PermissionAgent {
  name: string;
  model?: string;
  avatar?: VNode | string | number | null;
}

export interface PermissionPreview {
  id: string;
  label: string;
  meta?: string;
  icon?: VNode | string | number | null;
}

export interface PermissionDecision {
  allow: boolean;
  scope: PermissionScope;
  at: number;
  until?: number;
}

export interface PermissionRequestProps {
  agent: PermissionAgent;
  action: string;
  target?: string;
  toolIcon?: VNode | string | number | null;
  risk?: PermissionRisk;
  reason?: string;
  preview?: PermissionPreview[];
  previewTitle?: string;
  previewLimit?: number;
  scopes?: PermissionScope[];
  scope?: PermissionScope;
  defaultScope?: PermissionScope;
  onScopeChange?: (scope: PermissionScope) => void;
  duration?: number;
  decision?: PermissionDecision | null;
  defaultDecision?: PermissionDecision | null;
  onDecisionChange?: (decision: PermissionDecision | null) => void;
  now?: number;
  className?: string;
}

/** Hugeicons Free (MIT) — alert. */
function riskIcon(): VNode {
  return h(
    "svg",
    { width: 12, height: 12, viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "1.5",
      }),
      h("path", {
        d: "M12 9V13",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "1.5",
      }),
      h("path", {
        d: "M12.125 16.75H12M12.25 16.75C12.25 16.8881 12.1381 17 12 17C11.8619 17 11.75 16.8881 11.75 16.75C11.75 16.6119 11.8619 16.5 12 16.5C12.1381 16.5 12.25 16.6119 12.25 16.75Z",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "1.5",
      }),
    ],
  );
}

/** Hugeicons Free (MIT) — file. */
function fileIcon(): VNode {
  return h("svg", { viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" }, [
    h("path", {
      d: "M4 12.0001V8.00008C4 5.17166 4 3.75744 4.87868 2.87876C5.75736 2.00008 7.17157 2.00008 10 2.00008H14C16.8284 2.00008 18.2426 2.00008 19.1213 2.87876C20 3.75744 20 5.17166 20 8.00008V16.0001C20 18.8285 20 20.2427 19.1213 21.1214C18.2426 22.0001 16.8284 22.0001 14 22.0001H10C7.17157 22.0001 5.75736 22.0001 4.87868 21.1214C4 20.2427 4 18.8285 4 16.0001V12.0001Z",
      stroke: "currentColor",
      "stroke-width": "1.5",
    }),
    h("path", {
      d: "M8 7H16M8 12H16M8 17H12",
      stroke: "currentColor",
      "stroke-linecap": "round",
      "stroke-width": "1.5",
    }),
  ]);
}

/** Hugeicons Free (MIT) — checkmark. */
function checkIcon(): VNode {
  return h("svg", { viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" }, [
    h("path", {
      d: "M4 12.5L9 17.5L20 6.5",
      stroke: "currentColor",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "stroke-width": "1.8",
    }),
  ]);
}

/** Hugeicons Free (MIT) — cancel. */
function crossIcon(): VNode {
  return h("svg", { viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" }, [
    h("path", {
      d: "M18 6L6 18M6 6L18 18",
      stroke: "currentColor",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "stroke-width": "1.8",
    }),
  ]);
}

/** Hugeicons Free (MIT) — clock. */
function clockIcon(): VNode {
  return h("svg", { viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" }, [
    h("circle", { cx: 12, cy: 12, r: 9, stroke: "currentColor", "stroke-width": "1.6" }),
    h("path", {
      d: "M12 7V12L15 14",
      stroke: "currentColor",
      "stroke-linecap": "round",
      "stroke-width": "1.6",
    }),
  ]);
}

const MINUTE = 60_000;
const DAY = 24 * 60;

function durationWords(minutes: number): string {
  if (minutes >= DAY && minutes % DAY === 0) {
    return `${minutes / DAY} day${minutes === DAY ? "" : "s"}`;
  }
  if (minutes % 60 === 0) {
    return `${minutes / 60} hour${minutes === 60 ? "" : "s"}`;
  }
  return `${minutes} min`;
}

const scopeLabel = (scope: PermissionScope, minutes: number): string =>
  scope === "once"
    ? "Allow once"
    : scope === "always"
      ? "Always allow"
      : `Allow for ${durationWords(minutes)}`;

const scopeChoice = (scope: PermissionScope, minutes: number): string =>
  scope === "once" ? "Just once" : scope === "always" ? "Always" : durationWords(minutes);

const timeText = (at: number, reference: number): string => {
  const date = new Date(at);
  const time = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (date.toDateString() === new Date(reference).toDateString()) return time;
  const near = Math.abs(at - reference) < 6 * DAY * MINUTE;
  const day = date.toLocaleDateString(
    [],
    near ? { weekday: "short" } : { month: "short", day: "numeric" },
  );
  return `${day} ${time}`;
};

const leftText = (ms: number): string => {
  const minutes = Math.max(0, Math.ceil(ms / MINUTE));
  if (minutes >= DAY) {
    const hours = Math.floor((minutes % DAY) / 60);
    return `${Math.floor(minutes / DAY)} d ${hours ? `${hours} h ` : ""}left`;
  }
  if (minutes >= 60) {
    return `${Math.floor(minutes / 60)} h ${minutes % 60 ? `${minutes % 60} min ` : ""}left`;
  }
  return `${minutes} min left`;
};

const allowedScopes = (risk: PermissionRisk, scopes?: PermissionScope[]): PermissionScope[] => {
  const base = (scopes ?? ["once", "timed", "always"]).filter((scope) =>
    (["once", "timed", "always"] as PermissionScope[]).includes(scope),
  );
  return risk === "destructive" ? base.filter((scope) => scope !== "always") : base;
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");

// Detail counts like "+12 −3" repeat words, so the key carries the occurrence too.
const metaParts = (meta: string): { key: string; part: string }[] => {
  const seen = new Map<string, number>();
  return meta
    .trim()
    .split(/\s+/)
    .map((part) => {
      const count = (seen.get(part) ?? 0) + 1;
      seen.set(part, count);
      return { key: `${part}#${count}`, part };
    });
};

export const PermissionRequest = defineComponent({
  name: "PermissionRequest",
  inheritAttrs: false,
  props: {
    agent: { type: Object as PropType<PermissionAgent>, required: true },
    action: { type: String, required: true },
    target: { type: String, default: undefined },
    toolIcon: {
      type: [Object, String, Number, Function] as PropType<VNode | string | number | null>,
      default: undefined,
    },
    risk: { type: String as PropType<PermissionRisk>, default: "risky" },
    reason: { type: String, default: undefined },
    preview: { type: Array as PropType<PermissionPreview[]>, default: undefined },
    previewTitle: { type: String, default: "What will happen" },
    previewLimit: { type: Number, default: 3 },
    scopes: { type: Array as PropType<PermissionScope[]>, default: undefined },
    scope: { type: String as PropType<PermissionScope>, default: undefined },
    defaultScope: { type: String as PropType<PermissionScope>, default: "once" },
    onScopeChange: {
      type: Function as PropType<(scope: PermissionScope) => void>,
      default: undefined,
    },
    duration: { type: Number, default: 60 },
    decision: { type: Object as PropType<PermissionDecision | null>, default: undefined },
    defaultDecision: { type: Object as PropType<PermissionDecision | null>, default: undefined },
    onDecisionChange: {
      type: Function as PropType<(decision: PermissionDecision | null) => void>,
      default: undefined,
    },
    now: { type: Number, default: undefined },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const uid = useId();
    const picked = shallowRef<PermissionScope | null>(null);
    const resolved = shallowRef<PermissionDecision | null>(props.defaultDecision ?? null);
    const expanded = shallowRef(false);

    const current = computed(() =>
      props.decision === undefined ? resolved.value : props.decision,
    );
    const choices = computed(() => allowedScopes(props.risk, props.scopes));
    const chosenScope = computed(() => props.scope ?? picked.value ?? props.defaultScope);
    const effective = computed(() =>
      choices.value.includes(chosenScope.value) ? chosenScope.value : (choices.value[0] ?? "once"),
    );

    const minutes = computed(() =>
      props.duration > 0 ? Math.max(1, Math.round(props.duration)) : 60,
    );
    const limit = computed(() => (props.previewLimit >= 0 ? Math.floor(props.previewLimit) : 3));

    const clock = useNow(
      () =>
        props.now === undefined &&
        current.value?.allow === true &&
        current.value.scope === "timed" &&
        typeof current.value.until === "number",
      () => props.now,
    );

    const rows = computed(() => props.preview ?? []);

    const chooseScope = (next: PermissionScope) => {
      picked.value = next;
      props.onScopeChange?.(next);
    };

    const settle = (allow: boolean) => {
      const stamp = props.now ?? clock();
      const next: PermissionDecision =
        allow && effective.value === "timed"
          ? { allow: true, scope: "timed", at: stamp, until: stamp + minutes.value * 60_000 }
          : allow
            ? { allow: true, scope: effective.value, at: stamp }
            : { allow: false, scope: effective.value, at: stamp };
      resolved.value = next;
      props.onDecisionChange?.(next);
    };

    const revoke = () => {
      resolved.value = null;
      props.onDecisionChange?.(null);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const decision = current.value;
      const expired =
        decision?.allow === true &&
        decision.until !== undefined &&
        (props.now ?? clock()) >= decision.until;
      const kind = !decision
        ? "pending"
        : !decision.allow
          ? "denied"
          : expired
            ? "expired"
            : "allowed";
      if (decision && kind !== "pending") return;
      if (event.key === "Escape") {
        event.preventDefault();
        settle(false);
        return;
      }
      if (event.key === "Enter") {
        if (
          event.target instanceof Element &&
          event.target.closest(".ui-prc__btn, .ui-prc__ghost, .ui-prc__more")
        ) {
          return;
        }
        event.preventDefault();
        settle(true);
        return;
      }
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const decision = current.value;
      const stamp = props.now ?? clock();
      const expiresAt = decision?.until;
      const left = expiresAt !== undefined ? Math.max(0, expiresAt - stamp) : 0;
      const expired = decision?.allow === true && expiresAt !== undefined && stamp >= expiresAt;
      const kind: "pending" | "allowed" | "denied" | "expired" = !decision
        ? "pending"
        : !decision.allow
          ? "denied"
          : expired
            ? "expired"
            : "allowed";
      const finished = decision !== null && decision !== undefined && kind !== "pending";
      const total = expiresAt !== undefined && decision ? Math.max(1, expiresAt - decision.at) : 1;

      const visible = expanded.value ? rows.value : rows.value.slice(0, limit.value);
      const restCount = rows.value.length - visible.length;
      const where = props.target ?? props.agent.model;
      const name = props.agent.name.trim() || "Agent";

      const granted = expiresAt !== undefined && decision ? expiresAt - decision.at : 0;
      const statusLabel =
        kind === "expired"
          ? "Access expired"
          : kind === "allowed"
            ? decision?.scope === "once"
              ? "Allowed once"
              : decision?.scope === "timed"
                ? granted > 0
                  ? `Allowed for ${durationWords(Math.round(granted / MINUTE))}`
                  : "Allowed"
                : "Always allowed"
            : "Denied";
      const startedAt = decision && Number.isFinite(decision.at) ? decision.at : stamp;
      const statusNote =
        kind === "expired"
          ? `${name} will ask again`
          : kind === "allowed"
            ? decision?.scope === "timed"
              ? expiresAt === undefined
                ? "No end time given"
                : `${leftText(expiresAt - stamp)} · until ${timeText(expiresAt, stamp)}`
              : decision?.scope === "once"
                ? `At ${timeText(startedAt, stamp)} · it won't carry over`
                : `${name} won't ask for this again`
            : `${name} was told and won't do it`;
      const ghostLabel =
        decision?.allow && kind !== "expired" && decision.scope !== "once"
          ? "Revoke"
          : kind === "expired"
            ? "Ask again"
            : "Change";

      const avatar = props.agent.avatar;
      const avatarNode =
        typeof avatar === "string" && /^(https?:|data:|\/)/.test(avatar)
          ? h("img", { src: avatar, alt: "", width: 16, height: 16 })
          : (avatar ?? (initials(name) || "AI"));

      const result =
        finished && decision
          ? h("div", { class: "ui-prc__result", "data-kind": kind, role: "status" }, [
              h("span", { class: "ui-prc__result-icon" }, [
                kind === "denied" ? crossIcon() : kind === "expired" ? clockIcon() : checkIcon(),
              ]),
              h("span", { class: "ui-prc__result-text" }, [
                h(
                  "span",
                  { class: "ui-prc__result-head", title: `${statusLabel} · ${props.action}` },
                  [
                    statusLabel,
                    h("span", { class: "ui-prc__result-action" }, [
                      " · ",
                      h("span", { dir: "auto" }, props.action),
                    ]),
                  ],
                ),
                h("span", { class: "ui-prc__result-note", title: statusNote }, statusNote),
              ]),
              h(
                Button,
                { unstyled: true, type: "button", className: "ui-prc__ghost", onClick: revoke },
                {
                  default: () => ghostLabel,
                },
              ),
              kind === "allowed" && expiresAt !== undefined && left > 0
                ? h("span", { class: "ui-prc__drain", "aria-hidden": "true" }, [
                    h("span", {
                      style: {
                        transform: `scaleX(${Math.max(0, Math.min(1, left / total))})`,
                      },
                    }),
                  ])
                : null,
            ])
          : h("div", { class: "ui-prc__ask" }, [
              h("div", { class: "ui-prc__body" }, [
                h("header", { class: "ui-prc__head" }, [
                  h(
                    "span",
                    {
                      class: "ui-prc__avatar",
                      "data-logo": props.agent.avatar ? "" : undefined,
                      "aria-hidden": "true",
                    },
                    [avatarNode],
                  ),
                  h("span", { class: "ui-prc__heading" }, [
                    h("span", { class: "ui-prc__title", id: `${uid}-title` }, [
                      h("b", { dir: "auto" }, name),
                      " wants to ",
                      h("b", { dir: "auto" }, props.action),
                    ]),
                    where
                      ? h("span", { class: "ui-prc__sub", title: where }, [
                          props.toolIcon
                            ? h("span", { class: "ui-prc__tool", "aria-hidden": "true" }, [
                                props.toolIcon,
                              ])
                            : null,
                          h("span", { class: "ui-prc__sub-text", dir: "auto" }, where),
                        ])
                      : null,
                  ]),
                  props.risk !== "safe"
                    ? h("span", { class: "ui-prc__risk", "data-risk": props.risk }, [
                        riskIcon(),
                        props.risk === "destructive" ? "Destructive" : "Risky",
                      ])
                    : null,
                ]),
                props.reason
                  ? h("p", { class: "ui-prc__why", id: `${uid}-why`, dir: "auto" }, props.reason)
                  : null,
                rows.value.length > 0
                  ? h(
                      "section",
                      {
                        class: "ui-prc__preview",
                        "aria-labelledby": `${uid}-what`,
                        "data-open": expanded.value ? "" : undefined,
                      },
                      [
                        h("h4", { class: "ui-prc__label", id: `${uid}-what` }, [
                          h(
                            "span",
                            { class: "ui-prc__label-text", dir: "auto" },
                            props.previewTitle,
                          ),
                          h("span", { class: "ui-prc__count" }, rows.value.length),
                        ]),
                        h(
                          "ul",
                          { class: "ui-prc__list" },
                          visible.map((row, index) =>
                            h(
                              "li",
                              {
                                class: "ui-prc__item",
                                key: `${row.id}#${row.label}`,
                                style: { animationDelay: `${Math.min(index, 12) * 40}ms` },
                              },
                              [
                                h("span", { class: "ui-prc__item-icon" }, [row.icon ?? fileIcon()]),
                                h(
                                  "span",
                                  { class: "ui-prc__item-label", dir: "auto", title: row.label },
                                  row.label,
                                ),
                                row.meta
                                  ? h(
                                      "span",
                                      { class: "ui-prc__item-meta" },
                                      metaParts(row.meta).flatMap(({ part }, at) => [
                                        at > 0 ? " " : null,
                                        h(
                                          "span",
                                          {
                                            key: `${part}#${at}`,
                                            style: part.startsWith("+")
                                              ? { color: "var(--ui-prc-ok-fg, var(--ui-pr-ok-fg))" }
                                              : /^[−-]/.test(part)
                                                ? {
                                                    color:
                                                      "var(--ui-prc-danger-fg, var(--ui-pr-danger-fg))",
                                                  }
                                                : undefined,
                                          },
                                          part,
                                        ),
                                      ]),
                                    )
                                  : null,
                              ],
                            ),
                          ),
                        ),
                        (restCount > 0 || expanded.value) && rows.value.length > limit.value
                          ? h(
                              Button,
                              {
                                unstyled: true,
                                type: "button",
                                className: "ui-prc__more",
                                "aria-expanded": expanded.value,
                                onClick: () => {
                                  expanded.value = !expanded.value;
                                },
                              },
                              {
                                default: () => (expanded.value ? "Show less" : `${restCount} more`),
                              },
                            )
                          : null,
                      ],
                    )
                  : null,
              ]),
              h("div", { class: "ui-prc__answer" }, [
                choices.value.length > 1
                  ? h(
                      RadioGroup,
                      {
                        unstyled: true,
                        className: "ui-prc__scopes",
                        "aria-label": "How long",
                        value: effective.value,
                        onValueChange: (next: string | null) => {
                          if (next === "once" || next === "timed" || next === "always") {
                            chooseScope(next);
                          }
                        },
                      },
                      {
                        default: () =>
                          choices.value.map((choice) =>
                            h(
                              UIRadio,
                              {
                                key: choice,
                                value: choice,
                                class: "ui-prc__scope",
                                "data-scope": choice,
                              },
                              {
                                render: (scopeProps: { props: Record<string, unknown> }) =>
                                  h(
                                    Button,
                                    { unstyled: true, ...scopeProps.props },
                                    { default: () => scopeChoice(choice, minutes.value) },
                                  ),
                              },
                            ),
                          ),
                      },
                    )
                  : null,
                props.risk === "destructive" &&
                (props.scopes ?? ["once", "timed", "always"]).includes("always")
                  ? h(
                      "p",
                      { class: "ui-prc__hint" },
                      "Destructive actions can’t be allowed for always",
                    )
                  : null,
                h("div", { class: "ui-prc__buttons" }, [
                  h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-prc__btn",
                      onClick: () => settle(false),
                    },
                    {
                      default: () => ["Deny", h("kbd", { class: "ui-prc__kbd" }, "Esc")],
                    },
                  ),
                  h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-prc__btn ui-prc__btn--primary",
                      onClick: () => settle(true),
                    },
                    {
                      default: () => [
                        h(
                          "span",
                          { class: "ui-prc__btn-label", key: effective.value },
                          scopeLabel(effective.value, minutes.value),
                        ),
                        h("kbd", { class: "ui-prc__kbd" }, "↵"),
                      ],
                    },
                  ),
                ]),
              ]),
            ]);

      return h(
        "div",
        {
          ...rest,
          class: cn("ui-prc", props.className, attrClass as string | undefined),
          "data-risk": props.risk,
          "data-state": kind,
        },
        [
          h(
            "div",
            {
              class: "ui-prc__card",
              role: finished ? undefined : "dialog",
              "aria-labelledby": finished ? undefined : `${uid}-title`,
              "aria-describedby": finished || !props.reason ? undefined : `${uid}-why`,
              onKeydown: onKeyDown,
            },
            [result],
          ),
        ],
      );
    };
  },
});
