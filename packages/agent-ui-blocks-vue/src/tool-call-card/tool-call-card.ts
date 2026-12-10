import {
  computed,
  defineComponent,
  h,
  inject,
  onMounted,
  onUnmounted,
  provide,
  shallowRef,
  useId,
  watch,
  type Component,
  type InjectionKey,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount, formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import { useChange } from "../lib/use-change";
import "@danzatsu/agent-ui-core/css/tool-call-card/tool-call-card.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type ToolCallStatus = "running" | "success" | "error";

export interface ToolCallCardProps {
  name: string;
  status: ToolCallStatus;
  summary?: VNode | string | number | null;
  icon?: VNode | string | number | null;
  args?: unknown;
  result?: unknown;
  error?: string;
  startedAt?: number;
  duration?: number;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  openOnError?: boolean;
  onRetry?: () => void;
  maxCodeHeight?: number;
  className?: string;
}

export interface ToolCallGroupProps {
  children?: VNode | VNode[];
  label?: string;
  runningLabel?: string;
  duration?: number;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
}

const OPEN_MAX = 640;

const TOKEN =
  /("(?:[^"\\]|\\.)*")(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;

type CardProps = Readonly<ToolCallCardProps>;
const ToolGroupContext: InjectionKey<((card: CardProps) => () => void) | null> =
  Symbol("dz-tool-call-group");

/** 0.4s, 12.3s, 2m 05s – the live timer shows tenths below a minute. */
function formatElapsed(ms: number, live: boolean): string {
  if (!live && ms < 1000) return `${Math.max(1, Math.round(ms))}ms`;
  if (ms < 60_000) return `${(Math.floor(ms / 100) / 10).toFixed(1)}s`;
  return formatDuration(ms);
}

/** Live ms while running, the final value after. accumulate adds up several running stretches. */
function useStopwatch(
  running: () => boolean,
  startedAt: () => number | undefined,
  accumulate = false,
): () => number | null {
  let start: number | null = null;
  let base = 0;
  const ms = shallowRef<number | null>(null);

  watch(
    [running, startedAt],
    ([live, since]) => {
      if (!live) {
        if (start !== null) {
          base += Date.now() - start;
          start = null;
          ms.value = base;
        }
        return;
      }
      if (!accumulate) base = 0;
      start = since ?? Date.now();
      const tick = () => {
        ms.value = base + Date.now() - (start ?? Date.now());
      };
      tick();
      const timer = setInterval(tick, 100);
      return () => clearInterval(timer);
    },
    { immediate: true, flush: "post" },
  );

  return () => ms.value;
}

function toText(value: unknown): { text: string; json: boolean } {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      try {
        return { text: JSON.stringify(JSON.parse(trimmed), null, 2), json: true };
      } catch {
        // not JSON – shown as plain text
      }
    }
    return { text: value, json: false };
  }
  try {
    const text = JSON.stringify(value, null, 2);
    return text === undefined ? { text: String(value), json: false } : { text, json: true };
  } catch {
    return { text: String(value), json: false };
  }
}

/** Strings (keys when followed by a colon), literals and numbers – everything else stays punctuation. */
function highlight(text: string): (VNode | string)[] {
  const out: (VNode | string)[] = [];
  const re = new RegExp(TOKEN.source, "g");
  let last = 0;
  let match = re.exec(text);
  while (match) {
    if (match.index > last) out.push(text.slice(last, match.index));
    if (match[1] && match[2]) {
      out.push(h("span", { key: match.index, class: "ui-tclc__t-key" }, match[1]), match[2]);
    } else {
      const kind = match[1] ? "str" : /^[tfn]/.test(match[0]) ? "lit" : "num";
      out.push(h("span", { key: match.index, class: `ui-tclc__t-${kind}` }, match[0]));
    }
    last = match.index + match[0].length;
    match = re.exec(text);
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers and non-secure contexts
    const area = document.createElement("textarea");
    area.value = text;
    area.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(area);
    area.select();
    const ok = typeof document.execCommand === "function" ? document.execCommand("copy") : false;
    area.remove();
    return ok;
  }
}

const CopyButton = defineComponent({
  name: "ToolCallCopyButton",
  props: {
    text: { type: String, required: true },
    label: { type: String, required: true },
  },
  setup(props) {
    const copied = shallowRef(false);
    let timer: ReturnType<typeof setTimeout> | undefined;

    watch(
      copied,
      (live) => {
        clearTimeout(timer);
        timer = undefined;
        if (!live) return;
        timer = setTimeout(() => {
          copied.value = false;
        }, 1400);
      },
      { flush: "post" },
    );

    return () =>
      h(
        Button,
        {
          unstyled: true,
          type: "button",
          className: "ui-tclc__copy",
          "data-copied": copied.value ? "" : undefined,
          "aria-label": copied.value ? "Copied" : `Copy ${props.label}`,
          title: copied.value ? "Copied" : `Copy ${props.label}`,
          onClick: () => {
            void (async () => {
              const ok = await copyText(props.text);
              if (ok) copied.value = true;
            })();
          },
        },
        {
          default: () => [
            h("svg", { class: "ui-tclc__copy-icon", viewBox: "0 0 16 16", "aria-hidden": "true" }, [
              h("rect", { x: "5.5", y: "5.5", width: "8.5", height: "8.5", rx: "2" }),
              h("path", {
                d: "M10.5 3.75v-.25A1.5 1.5 0 0 0 9 2H3.5A1.5 1.5 0 0 0 2 3.5V9a1.5 1.5 0 0 0 1.5 1.5h.25",
              }),
            ]),
            h("svg", { class: "ui-tclc__copy-done", viewBox: "0 0 16 16", "aria-hidden": "true" }, [
              h("path", { d: "M3.5 8.4 6.6 11.3 12.5 4.9", pathLength: 1 }),
            ]),
          ],
        },
      );
  },
});

const CodeSection = defineComponent({
  name: "ToolCallCodeSection",
  props: {
    label: { type: String, required: true },
    value: { type: null, required: true },
    cap: { type: Number, required: true },
  },
  setup(props) {
    const pre = shallowRef<HTMLPreElement | null>(null);
    const full = shallowRef(false);
    const height = shallowRef(0);

    // The natural height of the block decides whether it needs the cap and how far "Show all" opens.
    // Watching the content element keeps the height current when the text itself changes.
    onMounted(() => {
      const element = pre.value;
      const inner = element?.firstElementChild;
      if (!element || !inner) return;
      const measure = () => {
        height.value = element.scrollHeight;
      };
      measure();
      if (typeof ResizeObserver !== "function") return;
      const observer = new ResizeObserver(measure);
      observer.observe(inner);
      onUnmounted(() => observer.disconnect());
    });

    const text = computed(() => toText(props.value));

    return () => {
      const capped = height.value > props.cap + 24;
      const maxHeight = height.value > OPEN_MAX ? OPEN_MAX : height.value;
      const style = capped ? { maxHeight: `${full.value ? maxHeight : props.cap}px` } : undefined;

      return h("div", { class: "ui-tclc__section" }, [
        h("div", { class: "ui-tclc__section-head" }, [
          h("span", { class: "ui-tclc__label" }, props.label),
          h(CopyButton, { text: text.value.text, label: props.label.toLowerCase() }),
        ]),
        h(
          "pre",
          {
            ref: pre,
            class: "ui-tclc__code",
            "data-capped": capped && !full.value ? "true" : undefined,
            "data-scroll": capped && full.value && height.value > OPEN_MAX ? "true" : undefined,
            // Open, a very long block stops at a few screens and scrolls inside
            style,
          },
          [h("code", null, text.value.json ? highlight(text.value.text) : text.value.text)],
        ),
        capped
          ? h(
              Button,
              {
                unstyled: true,
                type: "button",
                className: "ui-tclc__more",
                "aria-expanded": full.value,
                onClick: () => {
                  full.value = !full.value;
                },
              },
              { default: () => (full.value ? "Show less" : "Show all") },
            )
          : null,
      ]);
    };
  },
});

function WrenchIcon(): VNode {
  return h("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" }, [
    h("path", {
      d: "M10.2 2.4a3.5 3.5 0 0 0-4.3 4.6L2.6 10.3a1.4 1.4 0 0 0 2 2L7.9 9a3.5 3.5 0 0 0 4.6-4.3l-2 2-1.6-.4-.4-1.6 1.7-2.3Z",
    }),
  ]);
}

function Chevron(): VNode {
  return h("svg", { class: "ui-tclc__chevron", viewBox: "0 0 12 12", "aria-hidden": "true" }, [
    h("path", { d: "M3.5 5.25 6 7.75l2.5-2.5" }),
  ]);
}

function Spinner(): VNode {
  return h("svg", { class: "ui-tclc__spinner", viewBox: "0 0 16 16", "aria-hidden": "true" }, [
    h("circle", { cx: "8", cy: "8", r: "6" }),
    h("path", { d: "M8 2a6 6 0 0 1 6 6" }),
  ]);
}

function OkIcon(): VNode {
  return h("svg", { class: "ui-tclc__ok", viewBox: "0 0 16 16", "aria-hidden": "true" }, [
    h("circle", { cx: "8", cy: "8", r: "7" }),
    h("path", { d: "M5.1 8.2 7.1 10.1 10.9 6", pathLength: 1 }),
  ]);
}

function ErrorIcon(className?: string): VNode {
  return h(
    "svg",
    { class: className ?? "ui-tclc__err", viewBox: "0 0 16 16", "aria-hidden": "true" },
    [h("circle", { cx: "8", cy: "8", r: "7" }), h("path", { d: "M8 4.9v3.5M8 10.9v.1" })],
  );
}

function RetryIcon(): VNode {
  return h("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" }, [
    h("path", { d: "M2.75 8a5.25 5.25 0 1 0 1.6-3.77" }),
    h("path", { d: "M2.5 2.5v2.75h2.75" }),
  ]);
}

export const ToolCallCard = defineComponent({
  name: "ToolCallCard",
  inheritAttrs: false,
  props: {
    name: { type: String, required: true },
    status: { type: String as PropType<ToolCallStatus>, required: true },
    summary: {
      type: [Object, String, Number] as PropType<VNode | string | number | null>,
      default: undefined,
    },
    icon: {
      type: [Object, String, Number] as PropType<VNode | string | number | null>,
      default: undefined,
    },
    args: { type: null, default: undefined },
    result: { type: null, default: undefined },
    error: { type: String, default: undefined },
    startedAt: { type: Number, default: undefined },
    duration: { type: Number, default: undefined },
    defaultOpen: { type: Boolean, default: false },
    open: { type: Boolean, default: undefined },
    onOpenChange: { type: Function as PropType<(open: boolean) => void>, default: undefined },
    openOnError: { type: Boolean, default: true },
    onRetry: { type: Function as PropType<() => void>, default: undefined },
    maxCodeHeight: { type: Number, default: 220 },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const id = useId();
    const register = inject(ToolGroupContext, null);

    const auto = props.open === undefined && props.openOnError && props.status === "error";
    const openState = shallowRef(props.defaultOpen || auto);
    const open = (): boolean => (props.open === undefined ? openState.value : props.open);
    const setOpen = (next: boolean): void => {
      if (props.open === undefined) openState.value = next;
      props.onOpenChange?.(next);
    };

    // Open on failure, close again on the next run – only while nobody toggled it by hand
    const autoOpened = shallowRef(auto);
    watch(
      () => props.status,
      (status, previous) => {
        if (props.open === undefined && props.openOnError) {
          if (status === "error" && !openState.value) {
            openState.value = true;
            autoOpened.value = true;
          } else if (previous === "error" && autoOpened.value) {
            openState.value = false;
            autoOpened.value = false;
          }
        }
      },
      { flush: "pre" },
    );

    if (register) {
      let unregister: (() => void) | undefined;
      onMounted(() => {
        unregister = register(props);
      });
      onUnmounted(() => unregister?.());
    }

    const measured = useStopwatch(
      () => props.status === "running",
      () => props.startedAt,
    );
    const ms = computed(() =>
      props.status === "running" ? (measured() ?? 0) : (props.duration ?? measured()),
    );

    const announce = computed(() =>
      props.status === "running"
        ? `${props.name} running`
        : props.status === "success"
          ? `${props.name} finished`
          : `${props.name} failed${props.error ? `: ${props.error}` : ""}`,
    );

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const shown = open();

      return h(
        "div",
        {
          ...rest,
          class: cn("ui-tclc", props.className, attrClass as string | undefined),
          "data-status": props.status,
          "data-open": shown ? "true" : undefined,
        },
        [
          h("span", { class: "ui-tclc-sr", role: "status", "aria-live": "polite" }, announce.value),
          h(
            Button,
            {
              unstyled: true,
              type: "button",
              className: "ui-tclc__head",
              "aria-expanded": shown,
              "aria-controls": `${id}-body`,
              onClick: () => {
                autoOpened.value = false;
                setOpen(!shown);
              },
            },
            {
              default: () => [
                h("span", { class: "ui-tclc__icon", "aria-hidden": "true" }, [
                  (props.icon as VNode | undefined) ?? WrenchIcon(),
                ]),
                h("span", { class: "ui-tclc__main" }, [
                  h("code", { class: "ui-tclc__name", title: props.name }, props.name),
                  props.summary != null
                    ? h(
                        "span",
                        {
                          class: "ui-tclc__summary",
                          dir: "auto",
                          title: typeof props.summary === "string" ? props.summary : undefined,
                        },
                        [props.summary as VNode | string | number],
                      )
                    : null,
                ]),
                h("span", { class: "ui-tclc__status", key: props.status }, [
                  props.status === "running" ? Spinner() : null,
                  props.status === "success" ? OkIcon() : null,
                  props.status === "error" ? ErrorIcon() : null,
                  h("span", { class: "ui-tclc__time" }, [
                    props.status === "error"
                      ? "Failed"
                      : ms.value != null
                        ? formatElapsed(ms.value, props.status === "running")
                        : null,
                  ]),
                ]),
                Chevron(),
              ],
            },
          ),
          h("div", { class: "ui-tclc__body", id: `${id}-body`, inert: !shown || undefined }, [
            h("div", { class: "ui-tclc__clip" }, [
              h("div", { class: "ui-tclc__sections" }, [
                props.status === "error"
                  ? h("div", { class: "ui-tclc__error" }, [
                      ErrorIcon(),
                      h("p", { class: "ui-tclc__error-text", dir: "auto" }, [
                        props.error ?? "The tool call failed.",
                      ]),
                      props.onRetry
                        ? h(
                            Button,
                            {
                              unstyled: true,
                              type: "button",
                              className: "ui-tclc__retry",
                              onClick: props.onRetry,
                            },
                            { default: () => [RetryIcon(), "Retry"] },
                          )
                        : null,
                    ])
                  : null,
                props.args !== undefined
                  ? h(CodeSection, {
                      label: "Arguments",
                      value: props.args,
                      cap: props.maxCodeHeight,
                    })
                  : null,
                props.result !== undefined
                  ? h(CodeSection, {
                      label: "Result",
                      value: props.result,
                      cap: props.maxCodeHeight,
                    })
                  : props.status === "running"
                    ? h("div", { class: "ui-tclc__section" }, [
                        h("div", { class: "ui-tclc__section-head" }, [
                          h("span", { class: "ui-tclc__label" }, "Result"),
                        ]),
                        h("p", { class: "ui-tclc__pending" }, "Waiting for result…"),
                      ])
                    : null,
                props.args === undefined && props.result === undefined && props.status === "success"
                  ? h("p", { class: "ui-tclc__pending" }, "No arguments or result.")
                  : null,
              ]),
            ]),
          ]),
        ],
      );
    };
  },
});

export const ToolCallGroup = defineComponent({
  name: "ToolCallGroup",
  inheritAttrs: false,
  props: {
    label: { type: String, default: undefined },
    runningLabel: { type: String, default: "Using tools…" },
    duration: { type: Number, default: undefined },
    defaultOpen: { type: Boolean, default: false },
    open: { type: Boolean, default: undefined },
    onOpenChange: { type: Function as PropType<(open: boolean) => void>, default: undefined },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs, slots }) {
    const id = useId();
    const [expanded, setExpanded] = useChange<boolean>(
      () => props.open,
      props.defaultOpen,
      (next) => props.onOpenChange?.(next),
    );

    // Cards register themselves so the header can summarise them
    const members = shallowRef<readonly CardProps[]>([]);
    const register = (card: CardProps): (() => void) => {
      if (!members.value.includes(card)) members.value = [...members.value, card];
      return () => {
        members.value = members.value.filter((entry) => entry !== card);
      };
    };
    provide(ToolGroupContext, register);

    const calls = (): readonly CardProps[] => members.value;
    const running = computed(() => calls().some((call) => call.status === "running"));
    const failed = computed(() => calls().filter((call) => call.status === "error").length);

    // Counts from the earliest running card so the group never shows less than its cards
    const since = computed(() => {
      let earliest: number | undefined;
      for (const call of calls()) {
        if (call.status === "running" && call.startedAt != null) {
          if (earliest === undefined || call.startedAt < earliest) earliest = call.startedAt;
        }
      }
      return earliest;
    });
    const measured = useStopwatch(
      () => running.value,
      () => since.value,
      true,
    );
    const sum = computed(() => {
      const list = calls();
      if (list.length === 0 || !list.every((call) => call.duration != null)) return null;
      return list.reduce((total, call) => total + (call.duration ?? 0), 0);
    });
    const ms = computed((): number | null =>
      running.value ? measured() : (props.duration ?? sum.value ?? measured()),
    );

    const count = computed(() => {
      const length = calls().length;
      return `Used ${formatCount(length)} ${length === 1 ? "tool" : "tools"}`;
    });
    const title = computed(() =>
      running.value ? props.runningLabel : (props.label ?? count.value),
    );
    const icons = computed(() => calls().slice(-3));

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const shown = expanded();

      return h(
        "div",
        {
          ...rest,
          class: cn("ui-tclc-group", props.className, attrClass as string | undefined),
          "data-running": running.value ? "true" : undefined,
          "data-open": shown ? "true" : undefined,
        },
        [
          h("span", { class: "ui-tclc-sr", role: "status", "aria-live": "polite" }, [
            running.value
              ? props.runningLabel
              : `${count.value}${failed.value ? `, ${failed.value} failed` : ""}`,
          ]),
          h(
            Button,
            {
              unstyled: true,
              type: "button",
              className: "ui-tclc-group__head",
              "aria-expanded": shown,
              "aria-controls": `${id}-list`,
              onClick: () => setExpanded(!shown),
            },
            {
              default: () => [
                h(
                  "span",
                  { class: "ui-tclc-group__stack", "aria-hidden": "true" },
                  icons.value.map((card, index) =>
                    h("span", { class: "ui-tclc__icon", key: index }, [
                      (card.icon as VNode | undefined) ?? WrenchIcon(),
                    ]),
                  ),
                ),
                h("span", { class: "ui-tclc-group__title", key: running.value ? "busy" : "done" }, [
                  h(
                    "span",
                    {
                      class: running.value
                        ? "ui-tclc-group__label ui-tclc__shine"
                        : "ui-tclc-group__label",
                      "data-text": title.value,
                    },
                    title.value,
                  ),
                  !running.value && failed.value > 0
                    ? h("span", { class: "ui-tclc-group__failed" }, `· ${failed.value} failed`)
                    : null,
                  ms.value != null
                    ? h(
                        "span",
                        { class: "ui-tclc-group__time" },
                        `· ${formatElapsed(ms.value, running.value)}`,
                      )
                    : null,
                ]),
                Chevron(),
              ],
            },
          ),
          h("div", { class: "ui-tclc__body", id: `${id}-list`, inert: !shown || undefined }, [
            h("div", { class: "ui-tclc__clip" }, [
              h("div", { class: "ui-tclc-group__list" }, slots.default?.() ?? []),
            ]),
          ]),
        ],
      );
    };
  },
});
