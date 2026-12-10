import {
  cloneVNode,
  computed,
  defineComponent,
  h,
  isVNode,
  onScopeDispose,
  ref,
  shallowRef,
  useId,
  watch,
  type PropType,
  type VNode,
  type VNodeChild,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { Toolbar, ToolbarButton } from "@ui-sdk/vue/toolbar";
import "@danzatsu/agent-ui-core/css/cited-answer/cited-answer.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export interface CitedSource {
  id: string;
  site: string;
  title: string;
  url?: string;
  date?: string;
  quote?: string;
  highlight?: string[];
  icon?: VNode | string | number | null;
}

export interface CitedSegment {
  text: string;
  cite?: string[];
  paragraph?: boolean;
}

export interface CitedAction {
  label: string;
  onClick: () => void;
}

export interface CitedAnswerProps {
  segments: CitedSegment[];
  sources: CitedSource[];
  pagesRead?: number;
  defaultOpen?: string;
  onOpenSource?: (source: CitedSource) => void;
  onPreviewChange?: (id: string | null) => void;
  action?: CitedAction;
  className?: string;
}

const TONES = ["blue", "violet", "green", "amber", "gray"];

const toneOf = (site: string): string =>
  TONES[
    Array.from(site).reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) % 997, 7) %
      TONES.length
  ]!;

const hostOf = (url: string | undefined): string => {
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

const numberFormat = new Intl.NumberFormat("en");

const firstGlyph = (...texts: string[]): string => {
  for (const text of texts) {
    const char = text.match(/[\p{L}\p{N}]/u);
    if (char) return char[0].toUpperCase();
  }
  return "";
};

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const STOP_WORDS = new Set([
  "about",
  "after",
  "again",
  "their",
  "there",
  "these",
  "those",
  "which",
  "while",
  "would",
  "could",
  "should",
  "every",
  "other",
  "being",
  "still",
  "where",
  "until",
  "since",
  "under",
  "first",
  "people",
  "thing",
  "things",
]);

function highlight(
  quote: string,
  phrases: string[] | undefined,
  answerText: string,
): VNode | string | Array<VNode | string> {
  let pattern: RegExp | null = null;
  if (phrases?.length) {
    const parts = phrases.filter((phrase) => phrase.trim()).map(escapeRegExp);
    if (parts.length) pattern = RegExp(`(${parts.join("|")})`, "gi");
  } else {
    const words = [
      ...new Set(
        (answerText.toLowerCase().match(/[a-z0-9%]+/g) ?? []).filter(
          (word) => (word.length >= 5 || /\d/.test(word)) && !STOP_WORDS.has(word),
        ),
      ),
    ];
    if (words.length) pattern = RegExp(`\\b(${words.map(escapeRegExp).join("|")})\\b`, "gi");
  }
  if (!pattern) return quote;
  return quote.split(pattern).map((part, at) => (at % 2 ? h("mark", { key: at }, part) : part));
}

const Swap = defineComponent({
  name: "CitedSwap",
  props: {
    swapId: { type: String, required: true },
    tone: { type: String, default: undefined },
  },
  setup(props, { slots }) {
    let last: { id: string; tone?: string; node: VNode | VNode[] | null } = {
      id: props.swapId,
      tone: props.tone,
      node: null,
    };
    const out = shallowRef<{ id: string; tone?: string; node: VNode | VNode[] | null } | null>(
      null,
    );
    let timer: ReturnType<typeof setTimeout> | undefined;

    watch(
      () => props.swapId,
      () => {
        if (reducedMotion()) {
          out.value = null;
          clearTimeout(timer);
          return;
        }
        out.value = last;
        clearTimeout(timer);
        timer = setTimeout(() => {
          out.value = null;
        }, 260);
      },
      { flush: "pre" },
    );
    onScopeDispose(() => clearTimeout(timer));

    return () => {
      const node = slots.default?.() ?? null;
      last = { id: props.swapId, tone: props.tone, node };
      return h("span", { class: "ui-cac__swap" }, [
        out.value
          ? h(
              "span",
              {
                class: "ui-cac__swap-item",
                "data-out": "",
                "data-tone": out.value.tone,
                "aria-hidden": "true",
                key: `out-${out.value.id}`,
              },
              out.value.node as never,
            )
          : null,
        h(
          "span",
          { class: "ui-cac__swap-item", "data-tone": props.tone, key: props.swapId },
          node as never,
        ),
      ]);
    };
  },
});

function Icon(d: string): VNode {
  return h("svg", { viewBox: "0 0 16 16", class: "ui-cac__icon", "aria-hidden": "true" }, [
    h("path", { d }),
  ]);
}

const ICONS = {
  close: "M4.75 4.75l6.5 6.5m0-6.5-6.5 6.5",
  out: "M6.5 4.5h5v5M11.25 4.75 4.5 11.5",
  copy: "M6.75 5.5h5c.69 0 1.25.56 1.25 1.25v5c0 .69-.56 1.25-1.25 1.25h-5c-.69 0-1.25-.56-1.25-1.25v-5c0-.69.56-1.25 1.25-1.25ZM10.5 3.5A1.25 1.25 0 0 0 9.25 3h-5C3.56 3 3 3.56 3 4.25v5c0 .54.34 1 .82 1.17",
  done: "M3.75 8.4 6.6 11.2 12.25 5",
  arrow: "M3.5 8h9M8.75 4.25 12.5 8l-3.75 3.75",
};

const SourceGlyph = defineComponent({
  name: "SourceGlyph",
  props: {
    source: { type: Object as PropType<CitedSource>, required: true },
  },
  setup(props) {
    const failed = ref(false);
    return () =>
      h(
        "span",
        {
          class: "ui-cac__glyph",
          "data-tone": toneOf(props.source.site),
          "aria-hidden": "true",
          onErrorCapture: () => {
            failed.value = true;
          },
        },
        props.source.icon && !failed.value
          ? isVNode(props.source.icon)
            ? cloneVNode(props.source.icon as VNode, null, true)
            : props.source.icon
          : firstGlyph(props.source.site, props.source.title),
      );
  },
});

interface Api {
  setHot: (hot: { source: string; segment?: number } | null) => void;
  toggle: (id: string) => void;
}

interface Mark {
  id: string;
  n: number;
  label: string;
}

interface MarkerProps {
  seg: CitedSegment;
  index: number;
  marks: Mark[];
  state?: "hl" | "dim";
  lit?: string;
  openHere?: string | null;
  previewId: string;
  api: { current: Api };
}

const Marker = defineComponent({
  name: "CitationMarker",
  props: {
    seg: { type: Object as PropType<CitedSegment>, required: true },
    index: { type: Number, required: true },
    marks: { type: Array as PropType<Mark[]>, required: true },
    state: { type: String as PropType<"hl" | "dim">, default: undefined },
    lit: { type: String, default: undefined },
    openHere: { type: String, default: null },
    previewId: { type: String, required: true },
    api: { type: Object as PropType<{ current: Api }>, required: true },
  },
  setup(props) {
    return () => {
      const [, lead, core = props.seg.text, tail = ""] = props.seg.text.match(
        /^(\s*)([\s\S]*?)(\s*)$/,
      ) ?? ["", "", props.seg.text, ""];
      const cut = props.marks.length
        ? Math.max(0, (core as string).search(/\S+$/))
        : (core as string).length;
      const keep = (core as string).length - cut > 24 ? (core as string).length : cut;
      const marker = (mark: Mark) =>
        h(
          Button,
          {
            unstyled: true,
            type: "button",
            className: "ui-cac__marker",
            "data-source": mark.id,
            "data-lit": props.lit === mark.id ? "" : undefined,
            "aria-expanded": props.openHere === mark.id,
            "aria-controls": props.previewId,
            "aria-label": `Source ${mark.n}: ${mark.label}`,
            onPointerover: (event: PointerEvent) => {
              if (event.pointerType === "mouse" && crossed(event))
                props.api.current?.setHot({ source: mark.id, segment: props.index });
            },
            onPointerout: (event: PointerEvent) => {
              if (event.pointerType === "mouse" && crossed(event)) props.api.current?.setHot(null);
            },
            onFocusin: () => props.api.current?.setHot({ source: mark.id, segment: props.index }),
            onFocusout: () => props.api.current?.setHot(null),
            onClick: () => props.api.current?.toggle(mark.id),
            key: mark.id,
          },
          () => numberFormat.format(mark.n),
        );
      return h("span", null, [
        lead,
        h(
          "span",
          {
            class: "ui-cac__seg",
            "data-hl": props.state === "hl" ? "" : undefined,
            "data-dim": props.state === "dim" ? "" : undefined,
          },
          [
            (core as string).slice(0, keep),
            h("span", { class: "ui-cac__keep" }, [
              (core as string).slice(keep),
              ...props.marks.slice(0, 1).map(marker),
            ]),
            ...props.marks.slice(1).map(marker),
          ],
        ),
        tail,
      ]);
    };
  },
});

const GAP = 4;

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * React simulates `onPointerEnter`/`onPointerLeave` from the bubbling `pointerover`/`pointerout`
 * pair; the demo storyboard dispatches exactly those. Bind the same pair so a synthetic
 * pointer crossing a boundary lights the marker like a real one.
 */
function crossed(event: PointerEvent): boolean {
  const from = event.relatedTarget;
  return !(from instanceof Node && (event.currentTarget as Element | null)?.contains(from));
}

export const CitedAnswer = defineComponent({
  name: "CitedAnswer",
  inheritAttrs: false,
  props: {
    segments: { type: Array as PropType<CitedSegment[]>, required: true },
    sources: { type: Array as PropType<CitedSource[]>, required: true },
    pagesRead: { type: Number, default: undefined },
    defaultOpen: { type: String, default: undefined },
    onOpenSource: { type: Function as PropType<(source: CitedSource) => void>, default: undefined },
    onPreviewChange: {
      type: Function as PropType<(id: string | null) => void>,
      default: undefined,
    },
    action: { type: Object as PropType<CitedAction>, default: undefined },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const id = useId();
    const hot = ref<{ source: string; segment?: number } | null>(null);
    const open = ref<string | null>(
      props.defaultOpen && props.sources.some((source) => source.id === props.defaultOpen)
        ? props.defaultOpen
        : null,
    );
    let lastOpen = open.value;
    if (open.value) lastOpen = open.value;
    const copied = ref<{ id: number; source: string } | null>(null);
    const chipsRef = ref<HTMLElement | null>(null);
    const rulerRef = ref<HTMLDivElement | null>(null);
    const visible = ref(props.sources.length);
    const showAll = ref(false);

    const positions = computed(() => new Map(props.sources.map((source, at) => [source.id, at])));
    const numberOf = (sid: string): number => (positions.value.get(sid) ?? -1) + 1;
    const sourceOf = (sid: string | null): CitedSource | null =>
      sid != null && positions.value.has(sid) ? props.sources[positions.value.get(sid)!]! : null;
    const known = (sid: string): boolean => positions.value.has(sid);

    const marksBySegment = computed(() =>
      props.segments.map((seg) =>
        [...new Set(seg.cite ?? [])]
          .filter((sid) => positions.value.has(sid))
          .map((sid) => {
            const source = props.sources[positions.value.get(sid)!]!;
            return {
              id: sid,
              n: positions.value.get(sid)! + 1,
              label: `${source.site} – ${source.title}`,
            };
          }),
      ),
    );

    let observer: ResizeObserver | undefined;
    const measure = (): void => {
      const chips = chipsRef.value;
      const ruler = rulerRef.value;
      if (!chips || !ruler) return;
      const widths = [...ruler.querySelectorAll<HTMLElement>("[data-chip]")].map(
        (chip) => chip.offsetWidth,
      );
      const moreWidth = ruler.querySelector<HTMLElement>("[data-more]")?.offsetWidth ?? 36;
      const available = chips.clientWidth;
      if (
        widths.reduce((sum, width) => sum + width, 0) + GAP * Math.max(0, widths.length - 1) <=
        available + 0.5
      ) {
        visible.value = widths.length;
        return;
      }
      let used = 0;
      let at = 0;
      for (; at < widths.length; at += 1) {
        const next = used + (at ? GAP : 0) + widths[at]!;
        if (next + GAP + moreWidth > available) break;
        used = next;
      }
      visible.value = Math.max(1, at);
    };

    watch(
      () => [chipsRef.value, rulerRef.value, props.sources] as const,
      () => {
        observer?.disconnect();
        observer = undefined;
        if (!chipsRef.value || !rulerRef.value) return;
        measure();
        if (typeof ResizeObserver !== "undefined") {
          observer = new ResizeObserver(measure);
          observer.observe(chipsRef.value);
        }
        document.fonts?.ready.then(measure).catch(() => {});
      },
      { flush: "post", immediate: true },
    );
    onScopeDispose(() => observer?.disconnect());

    const shownCount = computed(() =>
      showAll.value ? props.sources.length : Math.min(visible.value, props.sources.length),
    );
    const hiddenCount = computed(() => props.sources.length - shownCount.value);

    const paragraphs = computed(() => {
      const groups: Array<Array<{ seg: CitedSegment; index: number }>> = [];
      props.segments.forEach((seg, index) => {
        if (seg.paragraph || groups.length === 0) groups.push([]);
        groups[groups.length - 1]!.push({ seg, index });
      });
      return groups;
    });

    const sentences = computed(() => props.segments.filter((seg) => seg.text.trim()).length);
    const backed = computed(
      () => props.segments.filter((seg) => seg.text.trim() && seg.cite?.some(known)).length,
    );
    const citing = (sid: string): CitedSegment[] =>
      props.segments.filter((seg) => seg.cite?.includes(sid));

    const toggle = (sid: string): void => {
      const next = open.value === sid ? null : sid;
      open.value = next;
      props.onPreviewChange?.(next);
    };

    const api: { current: Api } = {
      current: {
        setHot: (value) => {
          hot.value = value;
        },
        toggle,
      },
    };

    const close = (): void => {
      if (!open.value) return;
      const wasOpen = open.value;
      open.value = null;
      props.onPreviewChange?.(null);
      chipsRef.value
        ?.querySelector<HTMLElement>(`[data-source="${CSS.escape(wasOpen)}"]`)
        ?.focus({ preventScroll: true });
    };

    const copyQuote = (source: CitedSource): void => {
      const text = `“${source.quote ?? source.title}” – ${source.title}, ${source.site}${source.url ? ` (${source.url})` : ""}`;
      navigator.clipboard?.writeText(text).catch(() => {});
      copied.value = { id: Date.now(), source: source.id };
    };

    watch(
      copied,
      (value, _, onCleanup) => {
        if (!value) return;
        const timer = setTimeout(() => {
          copied.value = null;
        }, 1800);
        onCleanup(() => clearTimeout(timer));
      },
      { flush: "post" },
    );

    const hotKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape" && open.value) {
        event.stopPropagation();
        close();
      }
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const hotSource = hot.value?.source ?? null;
      const stateOf = (seg: CitedSegment, index: number): "hl" | "dim" | undefined => {
        if (hot.value) {
          if (hot.value.segment === undefined)
            return seg.cite?.includes(hot.value.source) ? "hl" : "dim";
          if (hot.value.segment === index) return "hl";
          return undefined;
        }
        if (open.value && seg.cite?.includes(open.value)) return "hl";
        return undefined;
      };

      const openSource = sourceOf(open.value);
      const hotResolved = sourceOf(hotSource);
      if (open.value) lastOpen = open.value;
      const previewSource = sourceOf(open.value ?? lastOpen);
      const previewId = `${id}-preview`;

      let caption: VNodeChild;
      let captionKey = "rest";
      let captionTone: string | undefined;
      if (copied.value) {
        caption = "Quote copied";
        captionKey = `copied-${copied.value.id}`;
        captionTone = "ok";
      } else if (hotResolved && hot.value?.segment !== undefined) {
        caption = [
          h("b", null, hotResolved.site),
          " ",
          h("span", { class: "ui-cac__dot" }, "·"),
          " ",
          hotResolved.title,
        ];
        captionKey = `mark-${hot.value.segment}-${hotResolved.id}`;
      } else if (hotResolved) {
        const cited = citing(hotResolved.id).length;
        caption = cited
          ? [
              h("b", null, hotResolved.site),
              " ",
              h("span", { class: "ui-cac__dot" }, "·"),
              " cited in ",
              numberFormat.format(cited),
              ` ${cited === 1 ? "sentence" : "sentences"}`,
            ]
          : [
              h("b", null, hotResolved.site),
              " ",
              h("span", { class: "ui-cac__dot" }, "·"),
              " read, not cited",
            ];
        captionKey = `src-${hotResolved.id}`;
      } else if (openSource) {
        caption = ["Quote from ", h("b", null, openSource.site)];
        captionKey = `open-${openSource.id}`;
      } else {
        caption = [
          h("b", null, numberFormat.format(backed.value)),
          ` of ${numberFormat.format(sentences.value)} ${sentences.value === 1 ? "sentence" : "sentences"} backed by a source`,
        ];
      }

      const meta = [
        `${numberFormat.format(props.sources.length)} ${props.sources.length === 1 ? "source" : "sources"}`,
        Number.isFinite(props.pagesRead)
          ? `${numberFormat.format(props.pagesRead!)} ${props.pagesRead === 1 ? "page" : "pages"} read`
          : null,
      ].filter(Boolean) as string[];

      const chipItems = props.sources.slice(0, shownCount.value).map((source, at) => {
        const lit = hotSource === source.id;
        return h("span", { role: "listitem", class: "ui-cac__chip-item", key: source.id }, [
          h(
            ToolbarButton,
            {
              type: "button",
              class: "ui-cac__chip",
              "data-source": source.id,
              "data-lit": lit ? "" : undefined,
              "data-dim": hotSource && !lit ? "" : undefined,
              "aria-expanded": open.value === source.id,
              "aria-controls": previewId,
              "aria-label": `Source ${at + 1}: ${source.site} – ${source.title}`,
              onPointerover: (event: PointerEvent) => {
                if (event.pointerType === "mouse" && crossed(event))
                  hot.value = { source: source.id };
              },
              onPointerout: (event: PointerEvent) => {
                if (event.pointerType === "mouse" && crossed(event)) hot.value = null;
              },
              onFocusin: () => {
                hot.value = { source: source.id };
              },
              onFocusout: () => {
                hot.value = null;
              },
              onClick: () => toggle(source.id),
            },
            () => [
              h(SourceGlyph, { source }),
              h(
                "span",
                { class: "ui-cac__chip-name", dir: "auto", title: source.site },
                source.site,
              ),
              h("span", { class: "ui-cac__chip-num" }, numberFormat.format(at + 1)),
            ],
          ),
        ]);
      });

      void rest;
      return h(
        "div",
        {
          ...attrs,
          class: cn("ui-cac", props.className, attrClass as string | undefined),
          role: "group",
          "aria-label": "Answer with sources",
          "data-hot": hot.value ? (hot.value.segment === undefined ? "source" : "mark") : undefined,
          onKeydown: hotKey,
        },
        [
          h("div", { class: "ui-cac__body" }, [
            h("div", { class: "ui-cac__head" }, [
              h(
                "span",
                { class: "ui-cac__stack", "aria-hidden": "true" },
                props.sources
                  .slice(0, 3)
                  .map((source) => h(SourceGlyph, { source, key: source.id })),
              ),
              h(
                "span",
                { class: "ui-cac__meta" },
                meta.map((entry, at) =>
                  h("span", { key: entry }, [
                    at > 0 ? h("span", { class: "ui-cac__dot" }, " · ") : null,
                    entry,
                  ]),
                ),
              ),
            ]),
            h(
              "div",
              {
                class: "ui-cac__text",
                onPointerout: (event: PointerEvent) => {
                  if (crossed(event)) hot.value = null;
                },
              },
              paragraphs.value.map((group, at) =>
                h(
                  "p",
                  { class: "ui-cac__p", dir: "auto", key: at },
                  group.map(({ seg, index }) => {
                    const marks = marksBySegment.value[index] ?? [];
                    const lit =
                      hot.value &&
                      (hot.value.segment === index ||
                        (hot.value.segment === undefined &&
                          marks.some((mark) => mark.id === hot.value!.source)))
                        ? hot.value.source
                        : undefined;
                    return h(Marker, {
                      seg,
                      index,
                      marks,
                      state: stateOf(seg, index) as never,
                      lit: lit as never,
                      openHere: (open.value && marks.some((mark) => mark.id === open.value)
                        ? open.value
                        : null) as never,
                      previewId,
                      api,
                      key: index,
                    });
                  }),
                ),
              ),
            ),
            h(
              Toolbar,
              {
                class: "ui-cac__chips",
                "data-all": showAll.value ? "" : undefined,
                ref: (node: unknown) => {
                  const instance = node as { $el?: HTMLElement } | null;
                  chipsRef.value = instance?.$el ?? (node as HTMLElement | null);
                },
                "aria-label": "Sources",
                onPointerout: (event: PointerEvent) => {
                  if (crossed(event)) hot.value = null;
                },
              },
              {
                default: () => [
                  ...chipItems,
                  hiddenCount.value > 0
                    ? h("span", { role: "listitem", class: "ui-cac__chip-item" }, [
                        h(
                          ToolbarButton,
                          {
                            type: "button",
                            class: "ui-cac__more",
                            "aria-label": `Show ${hiddenCount.value} more ${hiddenCount.value === 1 ? "source" : "sources"}`,
                            onClick: () => {
                              showAll.value = true;
                            },
                          },
                          () => `+${hiddenCount.value}`,
                        ),
                      ])
                    : null,
                ],
                render: ({
                  props: partProps,
                  children,
                }: {
                  props: Record<string, unknown>;
                  children: VNode | VNode[] | null;
                }) => h("div", { ...partProps, role: "list" }, children as never),
              },
            ),
            h("div", { class: "ui-cac__ruler", ref: rulerRef, "aria-hidden": "true" }, [
              ...props.sources.map((source, at) =>
                h("span", { class: "ui-cac__chip", "data-chip": "", key: source.id }, [
                  h(SourceGlyph, { source }),
                  h("span", { class: "ui-cac__chip-name" }, source.site),
                  h("span", { class: "ui-cac__chip-num" }, at + 1),
                ]),
              ),
              h("span", { class: "ui-cac__more", "data-more": "" }, `+${props.sources.length}`),
            ]),
            h(
              "div",
              {
                id: previewId,
                class: "ui-cac__fold",
                "data-open": open.value ? "" : undefined,
                inert: open.value ? undefined : "",
                role: "region",
                "aria-label": previewSource
                  ? `Source ${numberOf(previewSource.id)}: ${previewSource.site}`
                  : "Source",
              },
              [
                h("div", { class: "ui-cac__clip" }, [
                  previewSource
                    ? h("div", { class: "ui-cac__preview", key: previewSource.id }, [
                        h("div", { class: "ui-cac__pv-head" }, [
                          h(SourceGlyph, { source: previewSource }),
                          h("span", { class: "ui-cac__pv-meta" }, [
                            h(
                              "span",
                              {
                                class: "ui-cac__pv-domain",
                                title: previewSource.url || previewSource.site,
                              },
                              hostOf(previewSource.url) || previewSource.site,
                            ),
                            previewSource.date
                              ? h("span", { class: "ui-cac__pv-date" }, [
                                  h("span", { class: "ui-cac__dot" }, " · "),
                                  previewSource.date,
                                ])
                              : null,
                          ]),
                          h(
                            "span",
                            { class: "ui-cac__pv-num" },
                            numberFormat.format(numberOf(previewSource.id)),
                          ),
                          h(
                            Button,
                            {
                              unstyled: true,
                              type: "button",
                              className: "ui-cac__close",
                              "aria-label": "Close source",
                              onClick: close,
                            },
                            () => [Icon(ICONS.close)],
                          ),
                        ]),
                        h(
                          "div",
                          {
                            class: "ui-cac__pv-title",
                            dir: "auto",
                            title: previewSource.title,
                          },
                          previewSource.title,
                        ),
                        previewSource.quote
                          ? h("blockquote", { class: "ui-cac__quote", dir: "auto" }, [
                              highlight(
                                previewSource.quote,
                                previewSource.highlight,
                                citing(previewSource.id)
                                  .map((seg) => seg.text)
                                  .join(" "),
                              ),
                            ])
                          : null,
                        h("div", { class: "ui-cac__pv-actions" }, [
                          previewSource.url
                            ? h(
                                "a",
                                {
                                  class: "ui-cac__btn ui-cac__btn--main",
                                  href: previewSource.url,
                                  target: "_blank",
                                  rel: "noreferrer noopener",
                                  onClick: (event: Event) => {
                                    if (props.onOpenSource) {
                                      event.preventDefault();
                                      props.onOpenSource(previewSource);
                                    }
                                  },
                                },
                                [Icon(ICONS.out), "Open source"],
                              )
                            : props.onOpenSource
                              ? h(
                                  Button,
                                  {
                                    unstyled: true,
                                    type: "button",
                                    className: "ui-cac__btn ui-cac__btn--main",
                                    onClick: () => props.onOpenSource?.(previewSource),
                                  },
                                  () => [Icon(ICONS.out), "Open source"],
                                )
                              : null,
                          previewSource.quote
                            ? h(
                                Button,
                                {
                                  unstyled: true,
                                  type: "button",
                                  className: "ui-cac__btn",
                                  "data-done":
                                    copied.value?.source === previewSource.id ? "" : undefined,
                                  "aria-label": "Copy quote",
                                  onClick: () => copyQuote(previewSource),
                                },
                                () => [
                                  h("span", { class: "ui-cac__btn-icon" }, [
                                    Icon(
                                      copied.value?.source === previewSource.id
                                        ? ICONS.done
                                        : ICONS.copy,
                                    ),
                                  ]),
                                  h(
                                    "span",
                                    { class: "ui-cac__btn-text" },
                                    copied.value?.source === previewSource.id
                                      ? "Copied"
                                      : "Copy quote",
                                  ),
                                ],
                              )
                            : null,
                        ]),
                      ])
                    : null,
                ]),
              ],
            ),
          ]),
          h("div", { class: "ui-cac__foot" }, [
            h("span", { class: "ui-cac__caption", "aria-live": "polite" }, [
              h(Swap, { swapId: captionKey, tone: captionTone }, () => caption),
            ]),
            props.action
              ? h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-cac__action",
                    title: props.action.label,
                    onClick: props.action.onClick,
                  },
                  () => [
                    h("span", { class: "ui-cac__action-label" }, props.action!.label),
                    Icon(ICONS.arrow),
                  ],
                )
              : null,
          ]),
        ],
      );
    };
  },
});
