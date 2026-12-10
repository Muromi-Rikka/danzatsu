import { defineComponent, h, shallowRef, useId, type PropType, type VNode } from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { renderCostDefault, formatCount } from "@danzatsu/agent-ui-core/lib/format";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/parallel-attempts/parallel-attempts.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type AttemptStatus = "running" | "done" | "failed";

export interface Attempt {
  id: string;
  name: string;
  approach: string;
  model?: string;
  icon?: VNode | string | number | null;
  status: AttemptStatus;
  progress?: number;
  step?: string;
  score?: number;
  note?: string;
  took?: number;
  cost?: number;
}

export interface ParallelAttemptsProps {
  attempts: Attempt[];
  task?: string;
  picked?: string | null;
  onPick?: (attempt: Attempt) => void;
  renderCost?: (amount: number) => string;
  title?: string;
  className?: string;
}

const STATUS_WORD: Record<AttemptStatus, string> = {
  running: "Running",
  done: "Done",
  failed: "Failed",
};

function spanOf(ms: number): string {
  if (ms < 1000) return `${Math.max(0, Math.round(ms))}ms`;
  if (ms < 10_000) return `${(ms / 1000).toFixed(1)}s`;
  const total = Math.round(ms / 1000);
  if (total < 60) return `${total}s`;
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes}m ${String(total % 60).padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? `${hours}h ${String(minutes % 60).padStart(2, "0")}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

function CheckIcon() {
  return h(
    "svg",
    { width: 12, height: 12, viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M5 14L8.5 17.5L19 6.5",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": 2.4,
      }),
    ],
  );
}

export const ParallelAttempts = defineComponent({
  name: "ParallelAttempts",
  inheritAttrs: false,
  props: {
    attempts: { type: Array as PropType<Attempt[]>, required: true },
    task: { type: String, default: undefined },
    picked: { type: String as PropType<string | null>, default: undefined },
    onPick: { type: Function as PropType<(attempt: Attempt) => void>, default: undefined },
    renderCost: {
      type: Function as PropType<(amount: number) => string>,
      default: renderCostDefault,
    },
    title: { type: String, default: "Best of N" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const titleId = useId();
    const own = shallowRef<string | null>(null);

    return () => {
      const { class: attrClass, ...restAttrs } = attrs;
      const finished = props.attempts.filter((attempt) => attempt.status !== "running");
      const done = props.attempts.filter((attempt) => attempt.status === "done");
      const best = done.reduce<Attempt | null>(
        (top, attempt) => (top === null || (attempt.score ?? 0) > (top.score ?? 0) ? attempt : top),
        null,
      );
      const allDone = finished.length === props.attempts.length && props.attempts.length > 0;
      const chosen =
        props.picked === undefined
          ? (own.value ?? (allDone ? (best?.id ?? null) : null))
          : props.picked;
      const totalCost = props.attempts.reduce((sum, attempt) => sum + (attempt.cost ?? 0), 0);
      const pick = (attempt: Attempt): void => {
        if (chosen === attempt.id) return;
        own.value = attempt.id;
        props.onPick?.(attempt);
      };

      return h(
        "div",
        {
          ...restAttrs,
          class: cn("ui-pac", props.className, attrClass as string | undefined) || undefined,
        },
        [
          h("header", { class: "ui-pac__bar" }, [
            h("span", { class: "ui-pac__mark" }, [
              h(
                "svg",
                {
                  width: 16,
                  height: 16,
                  viewBox: "0 0 16 16",
                  fill: "none",
                  "aria-hidden": "true",
                },
                [
                  h("rect", {
                    x: 1.5,
                    y: 2.5,
                    width: 9,
                    height: 2.4,
                    rx: 1.2,
                    fill: "currentColor",
                  }),
                  h("rect", {
                    x: 1.5,
                    y: 6.8,
                    width: 12,
                    height: 2.4,
                    rx: 1.2,
                    fill: "currentColor",
                    opacity: 0.55,
                  }),
                  h("rect", {
                    x: 1.5,
                    y: 11.1,
                    width: 6,
                    height: 2.4,
                    rx: 1.2,
                    fill: "currentColor",
                    opacity: 0.3,
                  }),
                ],
              ),
            ]),
            h("span", { class: "ui-pac__title", id: titleId, dir: "auto" }, props.title),
            props.task
              ? h("span", { class: "ui-pac__task", dir: "auto", title: props.task }, props.task)
              : null,
            h("span", { class: "ui-pac__sum" }, [
              h("span", {}, [
                h("b", {}, formatCount(done.length)),
                ` of ${formatCount(props.attempts.length)} done`,
              ]),
              h("span", {}, [h("b", {}, props.renderCost(totalCost))]),
            ]),
          ]),
          h(
            "div",
            { class: "ui-pac__panel", role: "radiogroup", "aria-labelledby": titleId },
            props.attempts.map((attempt, index) => {
              const isBest = allDone && best !== null && best.id === attempt.id;
              const isPicked = chosen === attempt.id;
              const line =
                attempt.status === "running"
                  ? (attempt.step ?? "Working…")
                  : (attempt.note ?? STATUS_WORD[attempt.status]);
              const score = attempt.score;
              // A finished attempt's bar is full; a failed one stops where it stopped.
              const bar =
                attempt.status === "done" ? 1 : Math.max(0.03, Math.min(1, attempt.progress ?? 0));
              const meta = [
                Number.isFinite(attempt.took) ? spanOf(attempt.took ?? 0) : "",
                Number.isFinite(attempt.cost) ? props.renderCost(attempt.cost ?? 0) : "",
              ]
                .filter(Boolean)
                .join(" · ");

              return h(
                "div",
                {
                  key: attempt.id,
                  class: "ui-pac__row",
                  "data-status": attempt.status,
                  "data-picked": isPicked ? "" : undefined,
                  "data-quiet": allDone && chosen !== null && !isPicked ? "" : undefined,
                  "data-best": isBest ? "" : undefined,
                  style: withVars({ "--i": index, "--p": bar }),
                },
                [
                  h("span", { class: "ui-pac__icon", "aria-hidden": "true" }, [
                    attempt.icon ?? attempt.name.slice(0, 1),
                  ]),
                  h("div", { class: "ui-pac__who" }, [
                    h(
                      "span",
                      {
                        class: "ui-pac__name",
                        title: `${attempt.name}${attempt.model ? ` (${attempt.model})` : ""} · ${attempt.approach}`,
                      },
                      [
                        h("span", { class: "ui-pac__name-text", dir: "auto" }, attempt.name),
                        attempt.model
                          ? h("span", { class: "ui-pac__model", dir: "auto" }, attempt.model)
                          : null,
                        attempt.approach
                          ? h("span", { class: "ui-pac__approach", dir: "auto" }, attempt.approach)
                          : null,
                      ],
                    ),
                    line
                      ? h("span", { class: "ui-pac__line", dir: "auto", title: line }, line)
                      : null,
                  ]),
                  h("div", { class: "ui-pac__lane", "aria-hidden": "true" }, [
                    h("span", { class: "ui-pac__fill" }),
                  ]),
                  h("div", { class: "ui-pac__end" }, [
                    h("span", { class: "ui-pac__score" }, [
                      attempt.status === "done"
                        ? [
                            score === undefined ? STATUS_WORD.done : Math.round(score),
                            isBest ? h("span", { class: "ui-pac__best" }, "Best") : null,
                          ]
                        : attempt.status === "failed"
                          ? h("span", { class: "ui-pac__failed" }, "Failed")
                          : h("span", { class: "ui-pac__pct" }, `${Math.round(bar * 100)}%`),
                    ]),
                    h("span", { class: "ui-pac__meta-slot" }, [
                      h(
                        "span",
                        {
                          class: "ui-pac__meta",
                          "data-hide":
                            attempt.status === "done" && (isPicked || allDone) ? "" : undefined,
                        },
                        meta,
                      ),
                      attempt.status === "done" && allDone
                        ? h(
                            Button,
                            {
                              unstyled: true,
                              type: "button",
                              role: "radio",
                              "aria-checked": isPicked,
                              "aria-label": `${isPicked ? "Using" : "Use"} ${attempt.name}${
                                score === undefined ? "" : `, score ${Math.round(score)}`
                              }`,
                              className: "ui-pac__use",
                              "data-on": isPicked ? "" : undefined,
                              onClick: () => pick(attempt),
                            },
                            [isPicked ? [CheckIcon(), "In use"] : "Use this one"],
                          )
                        : null,
                    ]),
                  ]),
                ],
              );
            }),
          ),
        ],
      );
    };
  },
});
