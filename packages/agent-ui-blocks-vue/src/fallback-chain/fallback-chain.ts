/* oxlint-disable */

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
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/fallback-chain/fallback-chain.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type FallbackStatus = "waiting" | "trying" | "failed" | "answered" | "skipped";

export interface ChainDetail {
  label: string;
  value: string;
}

export interface FallbackAttempt {
  id: string;
  /** The model's name, as the model card shows it. */
  model: string;
  provider?: string;
  /** Logo for the provider, used in the hover card instead of the model's. */
  providerLogo?: VNode | string | number | null;
  region?: string;
  logo?: VNode | string | number | null;
  status: FallbackStatus;
  startedAt?: number;
  /** Time the attempt took, once it is over. */
  duration?: number;
  /** Time allowed before the next model is tried. */
  timeout?: number;
  /** Cost in USD. */
  cost?: number;
  /** Why the attempt failed, e.g. "Rate limited · 429". */
  reason?: string;
  note?: string;
  details?: ChainDetail[];
}

export interface ChainEnd {
  name: string;
  logo?: VNode | string | number | null;
  text?: string;
  details?: ChainDetail[];
}

export interface FallbackChainProps {
  attempts: FallbackAttempt[];
  title?: string;
  route?: string;
  request?: ChainEnd;
  response?: ChainEnd;
  now?: number;
  onRetry?: () => void;
  className?: string;
}

const STATUS_WORD: Record<FallbackStatus, string> = {
  waiting: "Waiting",
  trying: "Trying",
  failed: "Failed",
  answered: "Answered",
  skipped: "Not needed",
};

const ROW = 60;
const GAP = 10;
const LINK = 48;
const DEFAULT_TIMEOUT = 10_000;
const ACTIVE: Record<FallbackStatus, boolean> = {
  waiting: false,
  trying: true,
  failed: true,
  answered: true,
  skipped: false,
};

function statusOf(attempt: FallbackAttempt): FallbackStatus {
  return attempt.status in STATUS_WORD ? attempt.status : "waiting";
}

function isActive(status: FallbackStatus): boolean {
  return ACTIVE[status];
}

function toMs(value: unknown): number {
  if (typeof value === "number") return value;
  if (value instanceof Date) return value.getTime();
  return NaN;
}

function clockOf(ms: number): string {
  const t = Number.isFinite(ms) ? Math.max(0, ms) : 0;
  if (t < 1000) return `${Math.round(t / 10) * 10}ms`;
  if (t < 60_000) return `${(t / 1000).toFixed(1)}s`;
  const seconds = Math.round(t / 1000);
  if (seconds < 3600) {
    return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, "0")}s`;
  }
  const minutes = Math.round(seconds / 60);
  return `${Math.floor(minutes / 60).toLocaleString("en-US")}h ${String(minutes % 60).padStart(2, "0")}m`;
}

function moneyOf(usd: number): string {
  const t = Math.max(0, Number.isFinite(usd) ? usd : 0);
  if (t === 0) return "$0";
  if (t < 1e-4) return "<$0.0001";
  if (t < 0.01) return `$${t.toFixed(4)}`;
  if (t < 1) return `$${t.toFixed(3)}`;
  return `$${t.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function timeoutOf(attempt: FallbackAttempt): number {
  return typeof attempt.timeout === "number" &&
    Number.isFinite(attempt.timeout) &&
    attempt.timeout > 0
    ? attempt.timeout
    : DEFAULT_TIMEOUT;
}

function initialsOf(model: string): string {
  const words = model.trim().split(/\s+/).filter(Boolean);
  const letters = words.filter((word) => /^\p{L}/u.test(word));
  return (letters.length ? letters : words)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("")
    .toUpperCase();
}

function elapsedOf(attempt: FallbackAttempt, now: number): number {
  const status = statusOf(attempt);
  const value =
    status === "trying"
      ? now - toMs(attempt.startedAt)
      : status === "failed" || status === "answered"
        ? Number(attempt.duration)
        : 0;
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

function costOf(attempt: FallbackAttempt): number {
  return typeof attempt.cost === "number" && Number.isFinite(attempt.cost)
    ? Math.max(0, attempt.cost)
    : 0;
}

const clockIcon = (): VNode =>
  h(
    "svg",
    { width: "12", height: "12", viewBox: "0 0 12 12", fill: "none", "aria-hidden": "true" },
    [
      h("circle", { cx: "6", cy: "6", r: "4.6", stroke: "currentColor", "stroke-width": "1.2" }),
      h("path", {
        d: "M6 3.6V6l1.6 1",
        stroke: "currentColor",
        "stroke-width": "1.2",
        "stroke-linecap": "round",
      }),
    ],
  );

const fromIcon = (): VNode =>
  h(
    "svg",
    { width: "16", height: "16", viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true" },
    [
      h("circle", { cx: "3.5", cy: "3.5", r: "1.75", fill: "currentColor", opacity: "0.45" }),
      h("circle", { cx: "12.5", cy: "8", r: "1.75", fill: "currentColor", opacity: "0.45" }),
      h("circle", { cx: "3.5", cy: "12.5", r: "2.25", fill: "currentColor" }),
      h("path", {
        d: "M5.2 3.5h4.3a3 3 0 0 1 0 6H6.3a1.5 1.5 0 0 0 0 3",
        stroke: "currentColor",
        "stroke-width": "1.3",
        "stroke-linecap": "round",
        opacity: "0.7",
      }),
    ],
  );

function toIcon(filled: boolean): VNode {
  return h(
    "svg",
    { width: "16", height: "16", viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M3 4.5A1.5 1.5 0 0 1 4.5 3h7A1.5 1.5 0 0 1 13 4.5v5a1.5 1.5 0 0 1-1.5 1.5H8l-3 2.5V11h-.5A1.5 1.5 0 0 1 3 9.5v-5Z",
        fill: filled ? "currentColor" : "none",
        stroke: "currentColor",
        "stroke-width": "1.3",
        "stroke-linejoin": "round",
      }),
      h("path", {
        d: "M5.75 6.25h4.5M5.75 8.25h2.75",
        stroke: filled ? "var(--ui-fbkc-card)" : "currentColor",
        "stroke-width": "1.3",
        "stroke-linecap": "round",
      }),
    ],
  );
}

const Mark = defineComponent({
  name: "FallbackChainMark",
  props: {
    logo: {
      type: [Object, String, Number, Function] as PropType<VNode | string | number | null>,
      default: undefined,
    },
    model: { type: String, required: true },
  },
  setup(props) {
    const failed = shallowRef(false);
    return () => {
      const show = Boolean(props.logo) && !failed.value;
      return h(
        "span",
        {
          class: "ui-fbkc__mark",
          "data-logo": show ? "" : undefined,
          onErrorCapture: () => {
            failed.value = true;
          },
        },
        [show ? props.logo : initialsOf(props.model)],
      );
    };
  },
});

function Light(props: { id: string; d: string; size: number; vertical?: boolean }): VNode[] {
  const a = Math.min(props.size * 0.7, 120);
  const from = props.vertical ? `0 ${-a}` : `${-a} 0`;
  const to = props.vertical ? `0 ${props.size}` : `${props.size} 0`;
  return [
    h("defs", {}, [
      props.vertical
        ? h(
            "linearGradient",
            { id: props.id, gradientUnits: "userSpaceOnUse", x1: 0, y1: 0, x2: 0, y2: a },
            [
              h("stop", {
                offset: 0,
                style: { stopColor: "var(--ui-fbkc-accent)", stopOpacity: 0 },
              }),
              h("stop", {
                offset: 0.5,
                style: { stopColor: "var(--ui-fbkc-accent)", stopOpacity: 1 },
              }),
              h("stop", {
                offset: 1,
                style: { stopColor: "var(--ui-fbkc-accent)", stopOpacity: 0 },
              }),
              h("animateTransform", {
                attributeName: "gradientTransform",
                type: "translate",
                from,
                to,
                dur: "1.4s",
                repeatCount: "indefinite",
                calcMode: "spline",
                keyTimes: "0;1",
                keySplines: "0.45 0 0.55 1",
              }),
            ],
          )
        : h(
            "linearGradient",
            { id: props.id, gradientUnits: "userSpaceOnUse", x1: 0, y1: 0, x2: a, y2: 0 },
            [
              h("stop", {
                offset: 0,
                style: { stopColor: "var(--ui-fbkc-accent)", stopOpacity: 0 },
              }),
              h("stop", {
                offset: 0.5,
                style: { stopColor: "var(--ui-fbkc-accent)", stopOpacity: 1 },
              }),
              h("stop", {
                offset: 1,
                style: { stopColor: "var(--ui-fbkc-accent)", stopOpacity: 0 },
              }),
              h("animateTransform", {
                attributeName: "gradientTransform",
                type: "translate",
                from,
                to,
                dur: "1.4s",
                repeatCount: "indefinite",
                calcMode: "spline",
                keyTimes: "0;1",
                keySplines: "0.45 0 0.55 1",
              }),
            ],
          ),
    ]),
    h("path", { class: "ui-fbkc__light", d: props.d, stroke: `url(#${props.id})` }),
  ];
}

type Overall = "waiting" | "trying" | "answered" | "failed";

function fromPath(y: number, to: number): string {
  return `M0 ${y}C${LINK * 0.55} ${y} ${LINK * 0.45} ${to} ${LINK} ${to}`;
}

function treePath(y: number, x: number): string {
  return `M${x} 0V${Math.max(0, y - GAP)}Q${x} ${y} ${x + 10} ${y}H${x + 22}`;
}

export const FallbackChain = defineComponent({
  name: "FallbackChain",
  inheritAttrs: false,
  props: {
    attempts: { type: Array as PropType<FallbackAttempt[]>, required: true },
    title: { type: String, default: "Request" },
    route: { type: String, default: undefined },
    request: { type: Object as PropType<ChainEnd>, default: undefined },
    response: { type: Object as PropType<ChainEnd>, default: undefined },
    now: { type: Number, default: undefined },
    onRetry: { type: Function as PropType<() => void>, default: undefined },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const { class: attrClass, ...rest } = attrs;
    const uid = "fcc" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
    const attempts = computed(() =>
      (Array.isArray(props.attempts) ? props.attempts : []).filter(Boolean),
    );
    const count = computed(() => attempts.value.length);
    const rows = computed(() => Math.max(1, count.value));
    const height = computed(() => rows.value * ROW + (rows.value - 1) * GAP);
    const middle = computed(() => height.value / 2);
    const centre = (index: number) => index * (ROW + GAP) + ROW / 2;

    const anyTrying = computed(() =>
      attempts.value.some(
        (attempt) => statusOf(attempt) === "trying" && Number.isFinite(toMs(attempt.startedAt)),
      ),
    );

    const modelsRef = shallowRef<HTMLOListElement | null>(null);
    const blocks = shallowRef(30);

    function measureBlocks(): void {
      const element = modelsRef.value?.querySelector(".ui-fbkc__blocks");
      if (!element) return;
      blocks.value = Math.max(8, Math.floor((element.clientWidth + 2) / 7));
    }

    onMounted(() => {
      measureBlocks();
      const element = modelsRef.value?.querySelector(".ui-fbkc__blocks");
      if (!element || typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(measureBlocks);
      observer.observe(element);
      onScopeDispose(() => observer.disconnect());
    });
    watch(count, () => measureBlocks(), { flush: "post" });

    const clockTick = shallowRef(Date.now());
    let timer: number | undefined;
    watch(
      [() => props.now, anyTrying],
      ([now, trying]) => {
        if (timer !== undefined) clearInterval(timer);
        timer = undefined;
        if (now !== undefined || !trying) return;
        timer = window.setInterval(() => {
          clockTick.value = Date.now();
        }, 100);
      },
      { immediate: true, flush: "post" },
    );
    onScopeDispose(() => {
      if (timer !== undefined) clearInterval(timer);
    });

    return () => {
      const list = attempts.value;
      const total = count.value;
      const clock = props.now ?? clockTick.value;

      const active = list.filter((attempt) => isActive(statusOf(attempt)));
      const tryingIndex = list.findIndex((attempt) => statusOf(attempt) === "trying");
      const answeredIndex = list.findIndex((attempt) => statusOf(attempt) === "answered");
      const failedIndexes = list.filter((attempt) => statusOf(attempt) === "failed");
      const allBroke =
        total > 0 &&
        list.every((attempt) => ["failed", "skipped"].includes(statusOf(attempt))) &&
        failedIndexes.length > 0;

      const attempted = active.length;
      const totalTime = active.reduce((sum, attempt) => sum + elapsedOf(attempt, clock), 0);
      const totalCost = active.reduce((sum, attempt) => sum + costOf(attempt), 0);

      const answeredAttempt = answeredIndex >= 0 ? list[answeredIndex] : undefined;
      const overall: Overall =
        answeredAttempt !== undefined
          ? "answered"
          : allBroke
            ? "failed"
            : tryingIndex >= 0
              ? "trying"
              : "waiting";

      const attemptWord = (attempt: FallbackAttempt, index: number): string => {
        const status = statusOf(attempt);
        if (status === "trying") return "Trying…";
        if (status === "failed") return attempt.reason || "Failed";
        if (status === "answered") return attempt.note ? `Answered · ${attempt.note}` : "Answered";
        if (status === "skipped") return "Not needed";
        if (attempted === active.length && index === attempted && overall === "trying") {
          return "Up next";
        }
        return "Waiting";
      };

      const state: (string | VNode)[] | string =
        overall === "answered"
          ? "Answered"
          : overall === "failed"
            ? "No model answered"
            : overall === "trying"
              ? ["Attempt ", h("b", {}, tryingIndex + 1), ` of ${total}`]
              : "Waiting";

      const responseSub =
        overall === "answered"
          ? answeredAttempt?.note || answeredAttempt?.model
          : overall === "failed"
            ? `${failedIndexes.length.toLocaleString("en-US")} failed`
            : "Waiting…";
      const responseDrawerSub =
        overall === "answered"
          ? `from ${answeredAttempt?.model}`
          : overall === "failed"
            ? "No model answered"
            : "Waiting for an answer";
      const responseBadge =
        overall === "answered" ? "Delivered" : overall === "failed" ? "Failed" : "Pending";

      return h(
        "div",
        {
          ...rest,
          class: cn("ui-fbkc", props.className, attrClass as string | undefined),
        },
        [
          h("header", { class: "ui-fbkc__bar" }, [
            h("span", { class: "ui-fbkc__title", title: props.title }, props.title),
            h("span", { class: "ui-fbkc__summary", "data-state": overall, role: "status" }, [
              h("span", { class: "ui-fbkc__state" }, state),
              h("span", { class: "ui-fbkc__total", "aria-label": "Time so far" }, [
                clockIcon(),
                clockOf(totalTime),
              ]),
              h(
                "span",
                { class: "ui-fbkc__total", "aria-label": "Cost so far" },
                moneyOf(totalCost),
              ),
            ]),
            overall === "failed" && props.onRetry
              ? h(
                  Button,
                  { unstyled: true, class: "ui-fbkc__btn", type: "button", onClick: props.onRetry },
                  { default: () => "Retry" },
                )
              : null,
          ]),
          h("div", { class: "ui-fbkc__card" }, [
            h("div", { class: "ui-fbkc__flow" }, [
              h(
                "div",
                {
                  class: "ui-fbkc__node ui-fbkc__node--from ui-fbkc__hov",
                  tabindex: 0,
                  "aria-describedby": `${uid}-req`,
                },
                [
                  h("span", { class: "ui-fbkc__node-icon" }, [fromIcon()]),
                  h("span", { class: "ui-fbkc__node-text" }, [
                    h("span", { class: "ui-fbkc__node-title" }, "Request"),
                    props.route
                      ? h("span", { class: "ui-fbkc__node-sub", title: props.route }, props.route)
                      : null,
                  ]),
                  h(
                    "span",
                    {
                      class: "ui-fbkc__pop",
                      id: `${uid}-req`,
                      role: "tooltip",
                      "data-place": "start",
                    },
                    [
                      h("span", { class: "ui-fbkc__pop-head" }, [
                        h("span", { class: "ui-fbkc__pop-logo" }, [
                          props.request?.logo ?? fromIcon(),
                        ]),
                        h("span", { class: "ui-fbkc__pop-who" }, [
                          h(
                            "span",
                            { class: "ui-fbkc__pop-title" },
                            props.request?.name ?? "Request",
                          ),
                          props.route
                            ? h("span", { class: "ui-fbkc__pop-sub" }, props.route)
                            : null,
                        ]),
                      ]),
                      props.request?.text
                        ? h("span", { class: "ui-fbkc__pop-quote" }, [
                            h("span", {}, props.request.text),
                          ])
                        : null,
                      h("span", { class: "ui-fbkc__pop-rows" }, [
                        ...(props.request?.details ?? []).map((detail) =>
                          h("span", { class: "ui-fbkc__pop-row", key: detail.label }, [
                            h("span", { class: "ui-fbkc__pop-label" }, detail.label),
                            h("span", { class: "ui-fbkc__pop-value" }, detail.value),
                          ]),
                        ),
                        h("span", { class: "ui-fbkc__pop-row" }, [
                          h("span", { class: "ui-fbkc__pop-label" }, "Tried so far"),
                          h(
                            "span",
                            { class: "ui-fbkc__pop-value" },
                            `${attempted.toLocaleString("en-US")} of ${total.toLocaleString("en-US")}`,
                          ),
                        ]),
                      ]),
                    ],
                  ),
                ],
              ),
              h(
                "svg",
                {
                  class: "ui-fbkc__links ui-fbkc__links--wide",
                  width: LINK,
                  height: height.value,
                  viewBox: `0 0 ${LINK} ${height.value}`,
                  "aria-hidden": "true",
                },
                list.map((attempt, index) => {
                  const status = statusOf(attempt);
                  const d = fromPath(middle.value, centre(index));
                  return h("g", { key: attempt.id }, [
                    h("path", { class: "ui-fbkc__link", "data-status": status, d, pathLength: 1 }),
                    status === "trying"
                      ? h("g", {}, Light({ id: `${uid}-w${index}`, d, size: LINK }))
                      : null,
                  ]);
                }),
              ),
              h(
                "svg",
                {
                  class: "ui-fbkc__links ui-fbkc__links--tree",
                  width: "44",
                  height: height.value,
                  viewBox: `0 0 44 ${height.value}`,
                  "aria-hidden": "true",
                },
                list.map((attempt, index) => {
                  const status = statusOf(attempt);
                  const d = treePath(centre(index), 20);
                  return h("g", { key: attempt.id }, [
                    h("path", { class: "ui-fbkc__link", "data-status": status, d, pathLength: 1 }),
                    status === "trying"
                      ? h(
                          "g",
                          {},
                          Light({ id: `${uid}-t${index}`, d, size: height.value, vertical: true }),
                        )
                      : null,
                  ]);
                }),
              ),
              h(
                "ol",
                {
                  ref: modelsRef,
                  class: "ui-fbkc__models",
                  "aria-label": "Models, in the order they're tried",
                },
                total === 0
                  ? [h("li", { class: "ui-fbkc__empty" }, "No models in this chain")]
                  : list.map((attempt, index) => {
                      const status = statusOf(attempt);
                      const active0 = isActive(status);
                      const ratio = Math.min(1, elapsedOf(attempt, clock) / timeoutOf(attempt));
                      const on = Math.round(ratio * blocks.value);
                      const place = index < rows.value / 2 ? "below" : "above";
                      return h(
                        "li",
                        {
                          key: attempt.id,
                          class: "ui-fbkc__model ui-fbkc__hov",
                          "data-status": status,
                          tabindex: 0,
                          "aria-describedby": `${uid}-m${index}`,
                        },
                        [
                          h("span", { class: "ui-fbkc__logo" }, [
                            h(Mark, { logo: attempt.logo as never, model: attempt.model }),
                            h("span", { class: "ui-fbkc__n" }, index + 1),
                          ]),
                          h("span", { class: "ui-fbkc__who" }, [
                            h("span", { class: "ui-fbkc__top" }, [
                              h(
                                "span",
                                { class: "ui-fbkc__name", title: attempt.model },
                                attempt.model,
                              ),
                              attempt.provider
                                ? h("span", { class: "ui-fbkc__provider" }, attempt.provider)
                                : null,
                            ]),
                            h(
                              "span",
                              { class: "ui-fbkc__status", title: attemptWord(attempt, index) },
                              attemptWord(attempt, index),
                            ),
                          ]),
                          h("span", { class: "ui-fbkc__meta" }, [
                            h("span", {}, active0 ? clockOf(elapsedOf(attempt, clock)) : "–"),
                            h("span", {}, active0 ? moneyOf(costOf(attempt)) : ""),
                          ]),
                          h(
                            "span",
                            { class: "ui-fbkc__blocks", "aria-hidden": "true" },
                            Array.from({ length: blocks.value }, (_, block) =>
                              h("i", {
                                key: block,
                                "data-on": block < on ? "" : undefined,
                                "data-head":
                                  status === "trying" && block === on - 1 ? "" : undefined,
                              }),
                            ),
                          ),
                          h(
                            "span",
                            {
                              class: "ui-fbkc__pop",
                              id: `${uid}-m${index}`,
                              role: "tooltip",
                              "data-place": place,
                            },
                            [
                              h("span", { class: "ui-fbkc__pop-head" }, [
                                (attempt.providerLogo ?? attempt.logo)
                                  ? h("span", { class: "ui-fbkc__pop-logo" }, [
                                      attempt.providerLogo ?? attempt.logo,
                                    ])
                                  : null,
                                h("span", { class: "ui-fbkc__pop-who" }, [
                                  h(
                                    "span",
                                    { class: "ui-fbkc__pop-title" },
                                    attempt.provider ?? attempt.model,
                                  ),
                                  attempt.region
                                    ? h("span", { class: "ui-fbkc__pop-sub" }, attempt.region)
                                    : null,
                                ]),
                                h(
                                  "span",
                                  { class: "ui-fbkc__pop-badge", "data-tone": status },
                                  STATUS_WORD[status],
                                ),
                              ]),
                              h("span", { class: "ui-fbkc__pop-rows" }, [
                                h("span", { class: "ui-fbkc__pop-row" }, [
                                  h("span", { class: "ui-fbkc__pop-label" }, "Model"),
                                  h("span", { class: "ui-fbkc__pop-value" }, attempt.model),
                                ]),
                                h("span", { class: "ui-fbkc__pop-row" }, [
                                  h("span", { class: "ui-fbkc__pop-label" }, "Time"),
                                  h(
                                    "span",
                                    { class: "ui-fbkc__pop-value" },
                                    active0
                                      ? `${clockOf(elapsedOf(attempt, clock))} of ${clockOf(timeoutOf(attempt))}`
                                      : `up to ${clockOf(timeoutOf(attempt))}`,
                                  ),
                                ]),
                                active0
                                  ? h("span", { class: "ui-fbkc__pop-row" }, [
                                      h("span", { class: "ui-fbkc__pop-label" }, "Cost"),
                                      h(
                                        "span",
                                        { class: "ui-fbkc__pop-value" },
                                        moneyOf(costOf(attempt)),
                                      ),
                                    ])
                                  : null,
                                ...(attempt.details ?? [])
                                  .filter(Boolean)
                                  .map((detail) =>
                                    h("span", { class: "ui-fbkc__pop-row", key: detail.label }, [
                                      h("span", { class: "ui-fbkc__pop-label" }, detail.label),
                                      h("span", { class: "ui-fbkc__pop-value" }, detail.value),
                                    ]),
                                  ),
                                status === "failed"
                                  ? h("span", { class: "ui-fbkc__pop-row" }, [
                                      h("span", { class: "ui-fbkc__pop-label" }, "Why"),
                                      h(
                                        "span",
                                        { class: "ui-fbkc__pop-value ui-fbkc__pop-err" },
                                        attempt.reason || "Failed",
                                      ),
                                    ])
                                  : null,
                              ]),
                            ],
                          ),
                        ],
                      );
                    }),
              ),
              h(
                "svg",
                {
                  class: "ui-fbkc__links ui-fbkc__links--wide",
                  width: LINK,
                  height: height.value,
                  viewBox: `0 0 ${LINK} ${height.value}`,
                  "aria-hidden": "true",
                },
                list.map((attempt, index) =>
                  h("path", {
                    key: attempt.id,
                    class: "ui-fbkc__link ui-fbkc__link--out",
                    "data-status": index === answeredIndex ? "answered" : "idle",
                    d: fromPath(centre(index), middle.value),
                    pathLength: 1,
                  }),
                ),
              ),
              h(
                "div",
                {
                  class: "ui-fbkc__node ui-fbkc__node--to ui-fbkc__hov",
                  "data-state": overall,
                  tabindex: 0,
                  "aria-describedby": `${uid}-res`,
                },
                [
                  h("span", { class: "ui-fbkc__node-icon" }, [toIcon(overall === "answered")]),
                  h("span", { class: "ui-fbkc__node-text" }, [
                    h(
                      "span",
                      { class: "ui-fbkc__node-title" },
                      overall === "failed" ? "No answer" : "Response",
                    ),
                    h("span", { class: "ui-fbkc__node-sub", title: responseSub }, responseSub),
                  ]),
                  h(
                    "span",
                    {
                      class: "ui-fbkc__pop",
                      id: `${uid}-res`,
                      role: "tooltip",
                      "data-place": "end",
                    },
                    [
                      h("span", { class: "ui-fbkc__pop-head" }, [
                        props.response?.logo
                          ? h("span", { class: "ui-fbkc__pop-logo" }, [props.response.logo])
                          : h("span", { class: "ui-fbkc__pop-logo" }, [
                              toIcon(overall === "answered"),
                            ]),
                        h("span", { class: "ui-fbkc__pop-who" }, [
                          h(
                            "span",
                            { class: "ui-fbkc__pop-title" },
                            props.response?.name ?? "Response",
                          ),
                          h("span", { class: "ui-fbkc__pop-sub" }, responseDrawerSub),
                        ]),
                        h(
                          "span",
                          {
                            class: "ui-fbkc__pop-badge",
                            "data-tone":
                              overall === "answered"
                                ? "answered"
                                : overall === "failed"
                                  ? "failed"
                                  : "waiting",
                          },
                          responseBadge,
                        ),
                      ]),
                      overall === "answered" && props.response?.text
                        ? h("span", { class: "ui-fbkc__pop-quote" }, [
                            h("span", {}, props.response.text),
                          ])
                        : null,
                      h("span", { class: "ui-fbkc__pop-rows" }, [
                        h("span", { class: "ui-fbkc__pop-row" }, [
                          h("span", { class: "ui-fbkc__pop-label" }, "Total time"),
                          h("span", { class: "ui-fbkc__pop-value" }, clockOf(totalTime)),
                        ]),
                        h("span", { class: "ui-fbkc__pop-row" }, [
                          h("span", { class: "ui-fbkc__pop-label" }, "Total cost"),
                          h("span", { class: "ui-fbkc__pop-value" }, moneyOf(totalCost)),
                        ]),
                        h("span", { class: "ui-fbkc__pop-row" }, [
                          h("span", { class: "ui-fbkc__pop-label" }, "Attempts"),
                          h(
                            "span",
                            { class: "ui-fbkc__pop-value" },
                            `${attempted.toLocaleString("en-US")} of ${total.toLocaleString("en-US")}`,
                          ),
                        ]),
                        ...(overall === "answered"
                          ? (props.response?.details ?? []).map((detail) =>
                              h("span", { class: "ui-fbkc__pop-row", key: detail.label }, [
                                h("span", { class: "ui-fbkc__pop-label" }, detail.label),
                                h("span", { class: "ui-fbkc__pop-value" }, detail.value),
                              ]),
                            )
                          : []),
                      ]),
                    ],
                  ),
                ],
              ),
            ]),
          ]),
        ],
      );
    };
  },
});
