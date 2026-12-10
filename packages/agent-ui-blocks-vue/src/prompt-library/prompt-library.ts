/* oxlint-disable */

import {
  computed,
  createTextVNode,
  defineComponent,
  h,
  onMounted,
  onScopeDispose,
  shallowRef,
  useId,
  watch,
  type PropType,
  type VNode,
  type VNodeChild,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/prompt-library/prompt-library.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Input } from "@danzatsu/agent-ui-vue/input";

export interface PromptVariable {
  /** Shown in the caption and the input's accessible name */
  description?: string;
  /** Pre-fills the token */
  default?: string;
}

export interface PromptTemplate {
  id: string;
  title: string;
  category?: string;
  /** Prompt body with {variable} tokens */
  body: string;
  variables?: Record<string, PromptVariable>;
}

export interface PromptLibraryProps {
  templates: PromptTemplate[];
  value?: string;
  defaultValue?: string;
  onSelect?: (id: string) => void;
  /** Sends the composed prompt; only enabled once every variable is filled */
  onUse?: (prompt: string, template: PromptTemplate, values: Record<string, string>) => void;
  onCopy?: (prompt: string) => void;
  title?: string;
  useLabel?: string;
  className?: string;
}

const TONES = ["blue", "violet", "amber", "green", "red", "gray"];
const VARS_RE = /\{([A-Za-z0-9_-]+)\}/g;

interface Part {
  text?: string;
  name?: string;
  tail?: string;
}

function partsOf(body: string): Part[] {
  const parts: Part[] = [];
  let at = 0;
  for (const match of body.matchAll(VARS_RE)) {
    if (match.index! > at) parts.push({ text: body.slice(at, match.index) });
    const end = match.index! + match[0].length;
    const tail = /^[.,;:!?)\]"'’…]+/.exec(body.slice(end))?.[0] ?? "";
    parts.push({ name: match[1], tail });
    at = end + tail.length;
  }
  if (at < body.length) parts.push({ text: body.slice(at) });
  return parts;
}

const varsOf = (body: string): string[] => [
  ...new Set([...body.matchAll(VARS_RE)].map((match) => match[1]!)),
];

const compose = (body: string, values: Record<string, string>): string =>
  body.replace(VARS_RE, (whole, name) => (values[name]?.trim() ? values[name] : whole));

const numberFormat = new Intl.NumberFormat("en");

const wordsOf = (text: string): number => Math.max(1, Math.round(text.length / 4));

function defaultValues(template: PromptTemplate): Record<string, string> {
  const values: Record<string, string> = {};
  for (const name of varsOf(template.body)) {
    values[name] = template.variables?.[name]?.default ?? "";
  }
  return values;
}

const easeOutQuart = (t: number): number => 1 - (1 - t) ** 4;

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** Tweens one number whenever its target changes. */
function useTween(target: () => number, duration: number): () => number {
  const value = shallowRef(target());
  let current = target();
  let frame = 0;
  watch(
    target,
    (next) => {
      const from = current;
      if (reducedMotion() || from === next) {
        current = next;
        value.value = next;
        return;
      }
      const start = performance.now();
      const tick = (now: number): void => {
        const t = Math.min(1, (now - start) / duration);
        current = from + (next - from) * easeOutQuart(t);
        value.value = current;
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    },
    { flush: "post" },
  );
  onScopeDispose(() => cancelAnimationFrame(frame));
  return () => value.value;
}

const STROKE = {
  stroke: "currentColor",
  "stroke-width": 1.1,
  "stroke-linecap": "round",
  "stroke-linejoin": "round",
};

/** React renders bare text nodes for the literal pieces; keep that shape. */
const textPiece = (text: string, at: number): VNode => {
  const node = createTextVNode(text);
  node.key = at;
  return node;
};

const searchIcon = (): VNode =>
  h(
    "svg",
    { width: "16", height: "16", viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true" },
    [
      h("circle", { cx: "7.25", cy: "7.25", r: "4.25", ...STROKE }),
      h("path", { d: "m10.5 10.5 3 3", ...STROKE }),
    ],
  );

const copyIcon = (): VNode =>
  h(
    "svg",
    { width: "16", height: "16", viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true" },
    [
      h("rect", { x: "5.5", y: "5.5", width: "8", height: "8", rx: "1.75", ...STROKE }),
      h("path", {
        d: "M10.5 5.5V4.25A1.75 1.75 0 0 0 8.75 2.5h-4.5A1.75 1.75 0 0 0 2.5 4.25v4.5c0 .97.78 1.75 1.75 1.75H5.5",
        ...STROKE,
      }),
    ],
  );

const doneIcon = (): VNode =>
  h(
    "svg",
    { width: "16", height: "16", viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true" },
    [h("path", { d: "m3.5 8.25 3 3 6-6.5", ...STROKE, "stroke-width": 1.4 })],
  );

const arrowIcon = (): VNode =>
  h(
    "svg",
    { width: "16", height: "16", viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true" },
    [h("path", { d: "M3.5 8h9M9 4.5 12.5 8 9 11.5", ...STROKE, "stroke-width": 1.25 })],
  );

const Swap = defineComponent({
  name: "PromptLibrarySwap",
  props: {
    swapId: { type: String, required: true },
    tone: { type: String, default: undefined },
  },
  setup(props, { slots }) {
    let last: { id: string; tone?: string; node: VNode[] | undefined } = {
      id: props.swapId,
      tone: props.tone,
      node: undefined,
    };
    const out = shallowRef<{ id: string; tone?: string; node: VNode[] | undefined } | null>(null);
    let timer: ReturnType<typeof setTimeout> | undefined;

    watch(
      () => props.swapId,
      () => {
        clearTimeout(timer);
        if (!reducedMotion()) out.value = last;
        timer = setTimeout(() => {
          out.value = null;
        }, 260);
      },
      { flush: "pre" },
    );
    onScopeDispose(() => clearTimeout(timer));

    return () => {
      const node = slots.default?.();
      const rendered = h("span", { class: "ui-plic__swap" }, [
        out.value
          ? h(
              "span",
              {
                class: "ui-plic__swap-item",
                key: `out-${out.value.id}`,
                "data-out": "",
                "data-tone": out.value.tone,
                "aria-hidden": "true",
              },
              out.value.node,
            )
          : null,
        h(
          "span",
          { class: "ui-plic__swap-item", key: props.swapId, "data-tone": props.tone },
          node,
        ),
      ]);
      last = { id: props.swapId, tone: props.tone, node };
      return rendered;
    };
  },
});

interface PanelOptions {
  template: PromptTemplate;
  tone: string;
  values: Record<string, string>;
  flash: { name: string; n: number } | null;
  idBase: string;
  onChange?: (name: string, value: string) => void;
  onHint?: (name: string | null) => void;
  onEnter?: (name: string) => void;
  out?: boolean;
}

function Panel(props: PanelOptions): VNode {
  const pieces = partsOf(props.template.body);
  const names = varsOf(props.template.body);
  const filled = names.filter((name) => props.values[name]?.trim()).length;
  const flashOf = (name: string): string | undefined =>
    props.flash && props.flash.name === name ? (props.flash.n % 2 ? "a" : "b") : undefined;

  const bodyNodes = pieces.map((piece, at) => {
    if ("text" in piece) return textPiece(piece.text ?? "", at);
    const name = piece.name!;
    return h("span", { class: "ui-plic__glue", key: at }, [
      h(
        "span",
        {
          class: "ui-plic__token",
          "data-filled": props.values[name]?.trim() ? "" : undefined,
          "data-flash": flashOf(name),
          onPointerenter: (event: PointerEvent) => {
            if (event.pointerType === "mouse") props.onHint?.(name);
          },
          onPointerleave: (event: PointerEvent) => {
            if (event.pointerType === "mouse") props.onHint?.(null);
          },
        },
        [
          h("span", { class: "ui-plic__sizer", "aria-hidden": "true" }, [
            props.values[name] || name,
          ]),
          h(Input, {
            unstyled: true,
            className: "ui-plic__input",
            "data-var": name,
            size: 1,
            value: props.values[name] ?? "",
            placeholder: name,
            "aria-label": props.template.variables?.[name]?.description
              ? `${name} – ${props.template.variables[name]!.description}`
              : name,
            spellcheck: false,
            autocomplete: "off",
            onInput: (event: Event) =>
              props.onChange?.(name, (event.target as HTMLInputElement).value),
            onFocus: () => props.onHint?.(name),
            onBlur: () => props.onHint?.(null),
            onKeydown: (event: KeyboardEvent) => {
              if (event.key === "Enter") {
                event.preventDefault();
                props.onEnter?.(name);
              }
            },
          }),
        ],
      ),
      piece.tail,
    ]);
  });

  const previewNodes = pieces.map((piece, at) => {
    if ("text" in piece) return textPiece(piece.text ?? "", at);
    const name = piece.name!;
    return h("span", { class: "ui-plic__glue", key: at }, [
      props.values[name]?.trim()
        ? h("span", { class: "ui-plic__fill", "data-flash": flashOf(name) }, props.values[name])
        : h("span", { class: "ui-plic__hole" }, `{${name}}`),
      piece.tail,
    ]);
  });

  return h(
    "div",
    {
      class: "ui-plic__panel",
      "data-out": props.out ? "" : undefined,
      "aria-hidden": props.out || undefined,
      inert: props.out ? "" : undefined,
    },
    [
      h("div", { class: "ui-plic__panel-head" }, [
        h(
          "span",
          { class: "ui-plic__panel-title", dir: "auto", title: props.template.title },
          props.template.title,
        ),
        props.template.category
          ? h(
              "span",
              {
                class: "ui-plic__tag",
                "data-tone": props.tone,
                dir: "auto",
                title: props.template.category,
              },
              props.template.category,
            )
          : null,
        names.length > 0
          ? h("span", { class: "ui-plic__count" }, [
              names.length <= 12
                ? h(
                    "span",
                    { class: "ui-plic__bars", "aria-hidden": "true" },
                    names.map((name) =>
                      h("span", {
                        class: "ui-plic__bar",
                        "data-on": props.values[name]?.trim() ? "" : undefined,
                        key: name,
                      }),
                    ),
                  )
                : null,
              `${filled} of ${names.length} filled`,
            ])
          : null,
      ]),
      h("p", { class: "ui-plic__body", dir: "auto" }, bodyNodes),
      h("div", { class: "ui-plic__label", id: `${props.idBase}-preview` }, "Preview"),
      h(
        "div",
        {
          class: "ui-plic__preview",
          dir: "auto",
          "aria-labelledby": `${props.idBase}-preview`,
          role: "region",
        },
        previewNodes,
      ),
    ],
  );
}

export const PromptLibrary = defineComponent({
  name: "PromptLibrary",
  inheritAttrs: false,
  props: {
    templates: { type: Array as PropType<PromptTemplate[]>, required: true },
    value: { type: String, default: undefined },
    defaultValue: { type: String, default: undefined },
    onSelect: { type: Function as PropType<(id: string) => void>, default: undefined },
    onUse: {
      type: Function as PropType<
        (prompt: string, template: PromptTemplate, values: Record<string, string>) => void
      >,
      default: undefined,
    },
    onCopy: { type: Function as PropType<(prompt: string) => void>, default: undefined },
    title: { type: String, default: "Prompts" },
    useLabel: { type: String, default: "Use prompt" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const { class: attrClass, ...rest } = attrs;
    const id = useId();
    const innerValue = shallowRef(props.defaultValue ?? props.templates[0]?.id);
    const currentId = computed(() => props.value ?? innerValue.value);
    const selected = computed(
      () => props.templates.find((entry) => entry.id === currentId.value) ?? props.templates[0],
    );
    const search = shallowRef("");
    const overrides = shallowRef<Record<string, Record<string, string>>>({});
    const valuesFor = (template: PromptTemplate): Record<string, string> => ({
      ...defaultValues(template),
      ...overrides.value[template.id],
    });
    const flash = shallowRef<{ name: string; n: number } | null>(null);
    const hint = shallowRef<string | null>(null);
    const hoverUse = shallowRef(false);
    const toast = shallowRef<{ id: number; kind: "copied" | "used" } | null>(null);
    const announce = shallowRef("");
    const toneFor = computed(() => {
      const tones = new Map<string, string>();
      for (const entry of props.templates) {
        if (entry.category && !tones.has(entry.category)) {
          tones.set(entry.category, TONES[tones.size % TONES.length]!);
        }
      }
      return (template: PromptTemplate): string =>
        (template as PromptTemplate & { tone?: string }).tone ??
        tones.get(template.category ?? "") ??
        "gray";
    });

    const needle = computed(() => search.value.trim().toLowerCase());
    const filtered = computed(() =>
      needle.value
        ? props.templates.filter((entry) =>
            [entry.title, entry.category ?? "", entry.body].some((text) =>
              text.toLowerCase().includes(needle.value),
            ),
          )
        : props.templates,
    );

    function select(next: string): void {
      if (next !== currentId.value) {
        if (props.value === undefined) innerValue.value = next;
        props.onSelect?.(next);
      }
    }

    const outSwap = shallowRef<{ id: string; key: number } | null>(null);
    let lastId = selected.value?.id;
    watch(
      () => selected.value?.id,
      () => {
        if (lastId !== selected.value?.id) {
          if (lastId && !reducedMotion()) outSwap.value = { id: lastId, key: Date.now() };
          lastId = selected.value?.id;
          hint.value = null;
          flash.value = null;
        }
      },
      { flush: "pre" },
    );
    let outTimer: ReturnType<typeof setTimeout> | undefined;
    watch(
      outSwap,
      (next) => {
        clearTimeout(outTimer);
        if (next) {
          outTimer = setTimeout(() => {
            outSwap.value = null;
          }, 260);
        }
      },
      { flush: "post" },
    );
    onScopeDispose(() => clearTimeout(outTimer));
    const outTemplate = computed(() =>
      outSwap.value ? props.templates.find((entry) => entry.id === outSwap.value!.id) : undefined,
    );

    const listRef = shallowRef<HTMLDivElement | null>(null);
    const optionRefs = new Map<string, HTMLDivElement>();
    const pick = (next: string) => select(next);
    function register(entryId: string, element: HTMLDivElement | null): void {
      if (element) optionRefs.set(entryId, element);
      else optionRefs.delete(entryId);
    }

    const glide = shallowRef({ y: 0, h: 0, on: false, moved: false });
    function measureGlide(): void {
      const element = selected.value ? optionRefs.get(selected.value.id) : undefined;
      glide.value = element
        ? { y: element.offsetTop, h: element.offsetHeight, on: true, moved: glide.value.on }
        : { ...glide.value, on: false, moved: false };
    }
    const optionIds = computed(() => filtered.value.map((entry) => entry.id).join("|"));
    const selectedVisible = computed(() =>
      filtered.value.some((entry) => entry.id === selected.value?.id),
    );
    onMounted(() => {
      measureGlide();
      const list = listRef.value;
      if (!list || typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(measureGlide);
      observer.observe(list);
      onScopeDispose(() => observer.disconnect());
    });
    watch([() => selected.value?.id, optionIds], () => measureGlide(), { flush: "post" });

    function listKey(event: KeyboardEvent): void {
      if (!filtered.value.length) return;
      const at = filtered.value.findIndex((entry) => entry.id === selected.value?.id);
      let next = -1;
      if (event.key === "ArrowDown")
        next = at < 0 ? 0 : Math.min(filtered.value.length - 1, at + 1);
      else if (event.key === "ArrowUp")
        next = at < 0 ? filtered.value.length - 1 : Math.max(0, at - 1);
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = filtered.value.length - 1;
      else return;
      event.preventDefault();
      select(filtered.value[next]!.id);
      optionRefs.get(filtered.value[next]!.id)?.focus();
    }

    function searchKey(event: KeyboardEvent): void {
      if (event.key === "ArrowDown" && filtered.value.length) {
        event.preventDefault();
        const entry =
          filtered.value.find((item) => item.id === selected.value?.id) ?? filtered.value[0]!;
        select(entry.id);
        optionRefs.get(entry.id)?.focus();
      } else if (event.key === "Escape" && search.value) {
        event.preventDefault();
        search.value = "";
      }
    }

    const values = computed(() => (selected.value ? valuesFor(selected.value) : {}));
    const missing = computed(() =>
      selected.value
        ? varsOf(selected.value.body).filter((name) => !values.value[name]?.trim())
        : [],
    );
    const ready = computed(() => !!selected.value && missing.value.length === 0);
    const composed = computed(() =>
      selected.value ? compose(selected.value.body, values.value) : "",
    );
    const tokens = useTween(() => wordsOf(composed.value), 420);

    function setVar(name: string, next: string): void {
      if (!selected.value) return;
      const templateId = selected.value.id;
      overrides.value = {
        ...overrides.value,
        [templateId]: {
          ...valuesFor(selected.value),
          ...overrides.value[templateId],
          [name]: next,
        },
      };
      flash.value = { name, n: (flash.value?.n ?? 0) + 1 };
    }

    const pulse = shallowRef(0);
    let wasReady = ready.value;
    let lastTemplate = selected.value?.id;
    watch(
      [ready, () => selected.value?.id],
      () => {
        if (ready.value && !wasReady && lastTemplate === selected.value?.id) {
          pulse.value = pulse.value + 1;
          announce.value = "All variables filled";
        }
        wasReady = ready.value;
        lastTemplate = selected.value?.id;
      },
      { flush: "post" },
    );

    const rootRef = shallowRef<HTMLDivElement | null>(null);
    function send(): void {
      if (!ready.value || !selected.value) return;
      props.onUse?.(composed.value, selected.value, values.value);
      toast.value = { id: Date.now(), kind: "used" };
      announce.value = `${selected.value.title} used`;
    }
    function nextVar(name: string): void {
      const inputs = [
        ...(rootRef.value?.querySelectorAll<HTMLInputElement>(
          ".ui-plic__panel:not([data-out]) .ui-plic__input",
        ) ?? []),
      ];
      const at = inputs.findIndex((input) => input.dataset.var === name);
      const next = [...inputs.slice(at + 1), ...inputs.slice(0, at)].find(
        (input) => !input.value.trim(),
      );
      if (next) next.focus();
      else send();
    }
    async function copyPrompt(): Promise<void> {
      try {
        await navigator.clipboard?.writeText(composed.value);
      } catch {
        // clipboard unavailable
      }
      props.onCopy?.(composed.value);
      toast.value = { id: Date.now(), kind: "copied" };
      announce.value = "Prompt copied";
    }

    let toastTimer: ReturnType<typeof setTimeout> | undefined;
    let announceTimer: ReturnType<typeof setTimeout> | undefined;
    watch(
      toast,
      (next) => {
        clearTimeout(toastTimer);
        if (next) {
          toastTimer = setTimeout(() => {
            toast.value = null;
          }, 1800);
        }
      },
      { flush: "post" },
    );
    watch(
      announce,
      (next) => {
        clearTimeout(announceTimer);
        if (next) {
          announceTimer = setTimeout(() => {
            announce.value = "";
          }, 2000);
        }
      },
      { flush: "post" },
    );
    onScopeDispose(() => {
      clearTimeout(toastTimer);
      clearTimeout(announceTimer);
    });

    return () => {
      const estimated = Math.round(tokens());
      let caption: VNodeChild = selected.value
        ? [`~${numberFormat.format(estimated)} `, estimated === 1 ? "token" : "tokens"]
        : null;
      let captionKey = "tokens";
      let captionTone: string | undefined;
      const hinted =
        hint.value && selected.value && varsOf(selected.value.body).includes(hint.value)
          ? hint.value
          : null;
      if (toast.value) {
        caption = toast.value.kind === "copied" ? "Copied to clipboard" : "Prompt sent";
        captionKey = `${toast.value.kind}-${toast.value.id}`;
        captionTone = "ok";
      } else if (hinted) {
        const description = selected.value?.variables?.[hinted]?.description;
        caption = [
          h("b", {}, hinted),
          ` · ${description ?? (values.value[hinted]?.trim() ? "filled" : "fill this in")}`,
        ];
        captionKey = `hint-${hinted}`;
      } else if (hoverUse.value && !ready.value) {
        caption = `Fill ${missing.value.length} more to use`;
        captionKey = "missing";
      }

      const glideStyle = {
        transform: `translateY(${glide.value.y}px)`,
        height: `${glide.value.h}px`,
      };

      return h(
        "div",
        {
          ...rest,
          ref: rootRef,
          class: cn("ui-plic", props.className, attrClass as string | undefined),
          role: "group",
          "aria-labelledby": `${id}-title`,
        },
        [
          h("div", { class: "ui-plic__card" }, [
            h("div", { class: "ui-plic__cols" }, [
              h("div", { class: "ui-plic__side" }, [
                h("div", { class: "ui-plic__side-head" }, [
                  h(
                    "span",
                    { id: `${id}-title`, class: "ui-plic__title", title: props.title },
                    props.title,
                  ),
                  h(
                    "span",
                    { class: "ui-plic__total" },
                    numberFormat.format(props.templates.length),
                  ),
                ]),
                h("label", { class: "ui-plic__search", for: `${id}-search` }, [
                  searchIcon(),
                  h(Input, {
                    unstyled: true,
                    id: `${id}-search`,
                    type: "search",
                    value: search.value,
                    placeholder: "Search templates",
                    "aria-label": "Search templates",
                    "aria-controls": `${id}-list`,
                    onInput: (event: Event) => {
                      search.value = (event.target as HTMLInputElement).value;
                    },
                    onKeydown: searchKey,
                  }),
                ]),
                h(
                  "div",
                  {
                    ref: listRef,
                    id: `${id}-list`,
                    class: "ui-plic__list",
                    "data-scroll": filtered.value.length > 12 ? "" : undefined,
                    role: "listbox",
                    "aria-label": "Templates",
                    tabindex: 0,
                    onKeydown: listKey,
                  },
                  [
                    h("span", {
                      class: "ui-plic__glide",
                      "aria-hidden": "true",
                      "data-on": glide.value.on ? "" : undefined,
                      "data-moved": glide.value.moved ? "" : undefined,
                      style: glideStyle,
                    }),
                    ...filtered.value.map((entry) => {
                      const on = entry.id === selected.value?.id;
                      const focusable =
                        on || (!selectedVisible.value && entry === filtered.value[0]);
                      return h(
                        "div",
                        {
                          ref: (element: unknown) =>
                            register(entry.id, element as HTMLDivElement | null),
                          class: "ui-plic__option",
                          role: "option",
                          "aria-selected": on ? "true" : "false",
                          tabindex: focusable ? 0 : -1,
                          key: entry.id,
                          onClick: () => pick(entry.id),
                          onKeydown: (event: KeyboardEvent) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              pick(entry.id);
                            }
                          },
                        },
                        [
                          h(
                            "span",
                            { class: "ui-plic__option-title", dir: "auto", title: entry.title },
                            entry.title,
                          ),
                          entry.category
                            ? h(
                                "span",
                                {
                                  class: "ui-plic__tag",
                                  "data-tone": toneFor.value(entry),
                                  dir: "auto",
                                  title: entry.category,
                                },
                                entry.category,
                              )
                            : null,
                        ],
                      );
                    }),
                    filtered.value.length === 0
                      ? h(
                          "div",
                          { class: "ui-plic__empty" },
                          props.templates.length ? "No templates match" : "No templates yet",
                        )
                      : null,
                  ],
                ),
              ]),
              h("div", { class: "ui-plic__main" }, [
                outTemplate.value
                  ? h(Panel, {
                      key: `out-${outSwap.value!.key}`,
                      template: outTemplate.value,
                      tone: toneFor.value(outTemplate.value),
                      values: valuesFor(outTemplate.value),
                      flash: null,
                      idBase: `${id}-out`,
                      out: true,
                    })
                  : null,
                selected.value
                  ? h(Panel, {
                      key: selected.value.id,
                      template: selected.value,
                      tone: toneFor.value(selected.value),
                      values: values.value,
                      flash: flash.value,
                      idBase: id,
                      onChange: setVar,
                      onHint: (next) => {
                        hint.value = next;
                      },
                      onEnter: nextVar,
                    })
                  : null,
              ]),
            ]),
            h("div", { class: "ui-plic__foot" }, [
              h("span", { class: "ui-plic__caption" }, [
                h(Swap, { swapId: captionKey, tone: captionTone }, { default: () => caption }),
              ]),
              h(
                Button,
                {
                  unstyled: true,
                  type: "button",
                  class: "ui-plic__copy",
                  onClick: () => void copyPrompt(),
                  "aria-label": "Copy prompt",
                  disabled: !selected.value,
                },
                {
                  default: () => [
                    h(
                      "span",
                      {
                        class: "ui-plic__copy-icon",
                        "data-done": toast.value?.kind === "copied" ? "" : undefined,
                      },
                      [toast.value?.kind === "copied" ? doneIcon() : copyIcon()],
                    ),
                    h("span", { class: "ui-plic__copy-text" }, "Copy"),
                  ],
                },
              ),
              h(
                Button,
                {
                  unstyled: true,
                  type: "button",
                  class: "ui-plic__use",
                  "aria-disabled": ready.value ? "false" : "true",
                  "data-pulse": pulse.value ? (pulse.value % 2 ? "a" : "b") : undefined,
                  onClick: send,
                  onPointerenter: () => {
                    hoverUse.value = true;
                  },
                  onPointerleave: () => {
                    hoverUse.value = false;
                  },
                  onFocus: () => {
                    hoverUse.value = true;
                  },
                  onBlur: () => {
                    hoverUse.value = false;
                  },
                  title: props.useLabel,
                },
                {
                  default: () => [
                    h("span", { class: "ui-plic__use-label" }, props.useLabel),
                    arrowIcon(),
                  ],
                },
              ),
            ]),
          ]),
          h(
            "span",
            { class: "ui-plic__sr", role: "status", "aria-live": "polite" },
            announce.value,
          ),
        ],
      );
    };
  },
});
