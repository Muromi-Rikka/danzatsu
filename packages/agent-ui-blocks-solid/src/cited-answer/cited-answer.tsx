/* oxlint-disable react/refs react/purity react/exhaustive-effect-dependencies react-hooks/exhaustive-deps react/set-state-in-effect react/immutability react/no-object-type-as-default-prop react/no-array-index-key oxc/no-map-spread jsx-a11y/click-events-have-key-events jsx-a11y/interactive-supports-focus jsx-a11y/control-has-associated-label unicorn/prefer-add-event-listener unicorn/no-useless-spread unicorn/no-array-sort eslint/no-extra-boolean-cast eslint/no-unused-expressions typescript/no-unnecessary-type-assertion typescript/no-unnecessary-type-conversion typescript/no-unsafe-type-assertion */

import {
  For,
  Show,
  children as resolveChildren,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  untrack,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { Toolbar, ToolbarButton } from "@ui-sdk/solid/toolbar";
import "@danzatsu/agent-ui-core/css/cited-answer/cited-answer.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

export interface CitedSource {
  id: string;
  site: string;
  title: string;
  url?: string;
  date?: string;
  /** The passage the answer draws from, shown in the preview */
  quote?: string;
  /** Phrases marked inside the quote */
  highlight?: string[];
  /** A rendered favicon; initials are used without one */
  icon?: JSX.Element;
}

export interface CitedSegment {
  text: string;
  /** Source ids this sentence draws from */
  cite?: string[];
  /** Starts a new paragraph */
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
  /** Source id unfolded at first render */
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

/** Marks the quoted phrases, or – without any – the words the answer drew on. */
function highlight(quote: string, phrases: string[] | undefined, answerText: string): JSX.Element {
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
  return quote.split(pattern).map((part, at) => (at % 2 ? <mark>{part}</mark> : part));
}

interface SwapProps {
  id: string;
  tone?: string;
  children: JSX.Element;
}

interface SwapSnapshot {
  id: string;
  tone?: string;
  node: JSX.Element;
}

/** The caption crossfades between its states. */
function Swap(props: SwapProps): JSX.Element {
  const kids = resolveChildren(() => props.children);
  const [current, setCurrent] = createSignal(untrack(() => props.id));
  const [out, setOut] = createSignal<SwapSnapshot | null>(null);
  let last: SwapSnapshot = {
    id: untrack(() => props.id),
    tone: untrack(() => props.tone),
    node: untrack(kids),
  };
  createEffect(
    () => [props.id, props.tone, kids()] as const,
    ([id, tone, node]) => {
      if (last.id !== id) {
        if (!reducedMotion()) setOut(() => last);
        setCurrent(() => id);
      }
      last = { id, tone, node };
    },
  );
  createEffect(
    () => out(),
    (snapshot) => {
      if (snapshot === null) return undefined;
      const timer = window.setTimeout(() => setOut(() => null), 260);
      return () => window.clearTimeout(timer);
    },
  );
  return (
    <span class="ui-cac__swap">
      <Show when={out()} keyed>
        {(snapshot) => (
          <span class="ui-cac__swap-item" data-out="" data-tone={snapshot.tone} aria-hidden="true">
            {snapshot.node}
          </span>
        )}
      </Show>
      <Show when={current()} keyed>
        {(_id) => (
          <span class="ui-cac__swap-item" data-tone={props.tone}>
            {kids()}
          </span>
        )}
      </Show>
    </span>
  );
}

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function Icon(props: { d: string }): JSX.Element {
  return (
    <svg viewBox="0 0 16 16" class="ui-cac__icon" aria-hidden="true">
      <path d={props.d} />
    </svg>
  );
}

const ICONS = {
  close: "M4.75 4.75l6.5 6.5m0-6.5-6.5 6.5",
  out: "M6.5 4.5h5v5M11.25 4.75 4.5 11.5",
  copy: "M6.75 5.5h5c.69 0 1.25.56 1.25 1.25v5c0 .69-.56 1.25-1.25 1.25h-5c-.69 0-1.25-.56-1.25-1.25v-5c0-.69.56-1.25 1.25-1.25ZM10.5 3.5A1.25 1.25 0 0 0 9.25 3h-5C3.56 3 3 3.56 3 4.25v5c0 .54.34 1 .82 1.17",
  done: "M3.75 8.4 6.6 11.2 12.25 5",
  arrow: "M3.5 8h9M8.75 4.25 12.5 8l-3.75 3.75",
};

/** A caller-supplied glyph is a node; it may land in several places at once, so each slot gets a copy. */
function glyphNode(node: JSX.Element | undefined): JSX.Element | undefined {
  if (node === undefined || node === null || typeof node !== "object") return node;
  return (node as Node).cloneNode(true) as unknown as JSX.Element;
}

function SourceGlyph(props: { source: CitedSource }): JSX.Element {
  const [failed, setFailed] = createSignal(false);
  return (
    <span
      class="ui-cac__glyph"
      data-tone={toneOf(props.source.site)}
      aria-hidden="true"
      ref={(node) => {
        // `error` does not bubble, so a favicon failure is only heard in the capture phase.
        node.addEventListener("error", () => setFailed(() => true), true);
      }}
    >
      {failed()
        ? firstGlyph(props.source.site, props.source.title)
        : (glyphNode(props.source.icon) ?? firstGlyph(props.source.site, props.source.title))}
    </span>
  );
}

interface Api {
  setHot: (hot: { source: string; segment?: number } | null) => void;
  toggle: (id: string) => void;
}

interface MarkerProps {
  seg: CitedSegment;
  index: number;
  marks: Array<{ id: string; n: number; label: string }>;
  state?: "hl" | "dim";
  lit?: string;
  openHere?: string | null;
  previewId: string;
  api: Api;
}

/** One sentence with its inline citation markers. */
function Marker(props: MarkerProps): JSX.Element {
  const parts = createMemo(() => {
    const [, lead, core = props.seg.text, tail = ""] = props.seg.text.match(
      /^(\s*)([\s\S]*?)(\s*)$/,
    ) ?? ["", "", props.seg.text, ""];
    const cut = props.marks.length ? Math.max(0, core.search(/\S+$/)) : core.length;
    const keep = core.length - cut > 24 ? core.length : cut;
    return { lead, core, keep, tail };
  });
  const marker = (mark: { id: string; n: number; label: string }): JSX.Element => (
    <Button
      unstyled
      type="button"
      class="ui-cac__marker"
      data-source={mark.id}
      data-lit={props.lit === mark.id ? "" : undefined}
      aria-expanded={props.openHere === mark.id ? "true" : "false"}
      aria-controls={props.previewId}
      aria-label={`Source ${mark.n}: ${mark.label}`}
      onPointerOver={(event) => {
        if (event.pointerType === "mouse" && crossed(event))
          props.api.setHot({ source: mark.id, segment: props.index });
      }}
      onPointerOut={(event) => {
        if (event.pointerType === "mouse" && crossed(event)) props.api.setHot(null);
      }}
      onFocusIn={() => props.api.setHot({ source: mark.id, segment: props.index })}
      onFocusOut={() => props.api.setHot(null)}
      onClick={() => props.api.toggle(mark.id)}
    >
      {numberFormat.format(mark.n)}
    </Button>
  );
  return (
    <span>
      {parts().lead}
      <span
        class="ui-cac__seg"
        data-hl={props.state === "hl" ? "" : undefined}
        data-dim={props.state === "dim" ? "" : undefined}
      >
        {parts().core.slice(0, parts().keep)}
        <span class="ui-cac__keep">
          {parts().core.slice(parts().keep)}
          {props.marks.slice(0, 1).map(marker)}
        </span>
        {props.marks.slice(1).map(marker)}
      </span>
      {parts().tail}
    </span>
  );
}

const GAP = 4;

/**
 * React simulates `onPointerEnter`/`onPointerLeave` from the bubbling `pointerover`/`pointerout`
 * pair; the demo storyboard dispatches exactly those. Bind the same pair so a synthetic
 * pointer crossing a boundary lights the marker like a real one.
 */
function crossed(event: PointerEvent & { currentTarget: Element }): boolean {
  const from = event.relatedTarget;
  return !(from instanceof Node && event.currentTarget.contains(from));
}

export function CitedAnswer(props: CitedAnswerProps): JSX.Element {
  const id = createUniqueId();
  const [hot, setHot] = createSignal<{ source: string; segment?: number } | null>(null);
  const [open, setOpen] = createSignal<string | null>(
    untrack(() =>
      props.defaultOpen && props.sources.some((source) => source.id === props.defaultOpen)
        ? props.defaultOpen
        : null,
    ),
  );
  let lastNonEmpty: string | null = untrack(open);
  createEffect(
    () => open(),
    (value) => {
      if (value !== null) lastNonEmpty = value;
    },
  );
  const [copied, setCopied] = createSignal<{ id: number; source: string } | null>(null);
  let chipsEl: HTMLDivElement | undefined;
  let rulerEl: HTMLDivElement | undefined;
  const [visible, setVisible] = createSignal(untrack(() => props.sources.length));
  const [showAll, setShowAll] = createSignal(false);

  const positions = createMemo(() => new Map(props.sources.map((source, at) => [source.id, at])));
  const numberOf = (sid: string): number => (positions().get(sid) ?? -1) + 1;
  const sourceOf = (sid: string | null): CitedSource | null =>
    sid != null && positions().has(sid) ? props.sources[positions().get(sid)!]! : null;
  const known = (sid: string): boolean => positions().has(sid);

  const marksBySegment = createMemo(() =>
    props.segments.map((seg) =>
      [...new Set(seg.cite ?? [])]
        .filter((sid) => positions().has(sid))
        .map((sid) => {
          const source = props.sources[positions().get(sid)!]!;
          return {
            id: sid,
            n: positions().get(sid)! + 1,
            label: `${source.site} – ${source.title}`,
          };
        }),
    ),
  );

  createEffect(
    () => [props.sources, props.segments] as const,
    () => {
      const chips = chipsEl;
      const ruler = rulerEl;
      if (!chips || !ruler) return undefined;
      const measure = (): void => {
        const widths = [...ruler.querySelectorAll<HTMLElement>("[data-chip]")].map(
          (chip) => chip.offsetWidth,
        );
        const moreWidth = ruler.querySelector<HTMLElement>("[data-more]")?.offsetWidth ?? 36;
        const available = chips.clientWidth;
        if (
          widths.reduce((sum, width) => sum + width, 0) + GAP * Math.max(0, widths.length - 1) <=
          available + 0.5
        ) {
          setVisible(() => widths.length);
          return;
        }
        let used = 0;
        let at = 0;
        for (; at < widths.length; at += 1) {
          const next = used + (at ? GAP : 0) + widths[at]!;
          if (next + GAP + moreWidth > available) break;
          used = next;
        }
        setVisible(() => Math.max(1, at));
      };
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(chips);
      document.fonts?.ready.then(measure).catch(() => {});
      return () => observer.disconnect();
    },
  );

  const shownCount = (): number =>
    showAll() ? props.sources.length : Math.min(visible(), props.sources.length);
  const hiddenCount = (): number => props.sources.length - shownCount();

  const paragraphs = createMemo(() => {
    const groups: Array<Array<{ seg: CitedSegment; index: number }>> = [];
    props.segments.forEach((seg, index) => {
      if (seg.paragraph || groups.length === 0) groups.push([]);
      groups[groups.length - 1]!.push({ seg, index });
    });
    return groups;
  });

  const sentences = createMemo(() => props.segments.filter((seg) => seg.text.trim()).length);
  const backed = createMemo(
    () => props.segments.filter((seg) => seg.text.trim() && seg.cite?.some(known)).length,
  );
  const citing = (sid: string): CitedSegment[] =>
    props.segments.filter((seg) => seg.cite?.includes(sid));

  const toggle = (sid: string): void => {
    const next = open() === sid ? null : sid;
    setOpen(() => next);
    props.onPreviewChange?.(next);
  };

  const api: Api = { setHot: (value) => setHot(() => value), toggle };

  const close = (): void => {
    const wasOpen = open();
    if (!wasOpen) return;
    setOpen(() => null);
    props.onPreviewChange?.(null);
    chipsEl
      ?.querySelector<HTMLElement>(`[data-source="${CSS.escape(wasOpen)}"]`)
      ?.focus({ preventScroll: true });
  };

  const copyQuote = (source: CitedSource): void => {
    const text = `“${source.quote ?? source.title}” – ${source.title}, ${source.site}${source.url ? ` (${source.url})` : ""}`;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied({ id: Date.now(), source: source.id });
  };

  createEffect(
    () => copied(),
    (current) => {
      if (current === null) return undefined;
      const timer = window.setTimeout(() => setCopied(() => null), 1800);
      return () => window.clearTimeout(timer);
    },
  );

  const hotKey = (event: KeyboardEvent & { currentTarget: HTMLElement }): void => {
    if (event.key === "Escape" && open()) {
      event.stopPropagation();
      close();
    }
  };

  const hotSource = (): string | null => hot()?.source ?? null;
  const stateOf = (seg: CitedSegment, index: number): "hl" | "dim" | undefined => {
    const current = hot();
    if (current) {
      if (current.segment === undefined) return seg.cite?.includes(current.source) ? "hl" : "dim";
      if (current.segment === index) return "hl";
      return undefined;
    }
    const opened = open();
    if (opened && seg.cite?.includes(opened)) return "hl";
    return undefined;
  };

  const openSource = (): CitedSource | null => sourceOf(open());
  const hotResolved = (): CitedSource | null => sourceOf(hotSource());
  const previewSource = (): CitedSource | null => sourceOf(open() ?? lastNonEmpty);
  const previewId = `${id}-preview`;

  const caption = createMemo<JSX.Element>(() => {
    const copy = copied();
    const mark = hotResolved();
    const hotValue = hot();
    if (copy) return "Quote copied";
    if (mark && hotValue && hotValue.segment !== undefined) {
      return (
        <>
          <b>{mark.site}</b> <span class="ui-cac__dot">·</span> {mark.title}
        </>
      );
    }
    if (mark) {
      const cited = citing(mark.id).length;
      return cited ? (
        <>
          <b>{mark.site}</b> <span class="ui-cac__dot">·</span> cited in{" "}
          {numberFormat.format(cited)} {cited === 1 ? "sentence" : "sentences"}
        </>
      ) : (
        <>
          <b>{mark.site}</b> <span class="ui-cac__dot">·</span> read, not cited
        </>
      );
    }
    const opened = openSource();
    if (opened) {
      return (
        <>
          Quote from <b>{opened.site}</b>
        </>
      );
    }
    return (
      <>
        <b>{numberFormat.format(backed())}</b> of {numberFormat.format(sentences())}{" "}
        {sentences() === 1 ? "sentence" : "sentences"} backed by a source
      </>
    );
  });
  const captionKey = createMemo((): string => {
    const copy = copied();
    const mark = hotResolved();
    const hotValue = hot();
    if (copy) return `copied-${copy.id}`;
    if (mark && hotValue && hotValue.segment !== undefined)
      return `mark-${hotValue.segment}-${mark.id}`;
    if (mark) return `src-${mark.id}`;
    const opened = openSource();
    if (opened) return `open-${opened.id}`;
    return "rest";
  });
  const captionTone = createMemo((): string | undefined => (copied() ? "ok" : undefined));

  const meta = (): string[] =>
    [
      `${numberFormat.format(props.sources.length)} ${props.sources.length === 1 ? "source" : "sources"}`,
      Number.isFinite(props.pagesRead)
        ? `${numberFormat.format(props.pagesRead!)} ${props.pagesRead === 1 ? "page" : "pages"} read`
        : null,
    ].filter(Boolean) as string[];

  return (
    <div
      class={cn("ui-cac", props.className)}
      role="group"
      aria-label="Answer with sources"
      data-hot={hot() ? (hot()!.segment === undefined ? "source" : "mark") : undefined}
      onKeyDown={hotKey}
    >
      <div class="ui-cac__body">
        <div class="ui-cac__head">
          <span class="ui-cac__stack" aria-hidden="true">
            <For each={props.sources.slice(0, 3)} keyed={(source) => source.id}>
              {(source) => <SourceGlyph source={source()} />}
            </For>
          </span>
          <span class="ui-cac__meta">
            <For each={meta()}>
              {(entry, at) => (
                <span>
                  {at() > 0 ? <span class="ui-cac__dot"> · </span> : null}
                  {entry}
                </span>
              )}
            </For>
          </span>
        </div>
        <div
          class="ui-cac__text"
          onPointerOut={(event) => {
            if (crossed(event)) setHot(() => null);
          }}
        >
          <For each={paragraphs()}>
            {(group) => (
              <p class="ui-cac__p" dir="auto">
                <For each={group}>
                  {(row) => {
                    const marks = (): Array<{ id: string; n: number; label: string }> =>
                      marksBySegment()[row.index] ?? [];
                    const lit = (): string | undefined => {
                      const current = hot();
                      return current &&
                        (current.segment === row.index ||
                          (current.segment === undefined &&
                            marks().some((mark) => mark.id === current.source)))
                        ? current.source
                        : undefined;
                    };
                    const openHere = (): string | null => {
                      const opened = open();
                      return opened && marks().some((mark) => mark.id === opened) ? opened : null;
                    };
                    return (
                      <Marker
                        seg={row.seg}
                        index={row.index}
                        marks={marks()}
                        state={stateOf(row.seg, row.index)}
                        lit={lit()}
                        openHere={openHere()}
                        previewId={previewId}
                        api={api}
                      />
                    );
                  }}
                </For>
              </p>
            )}
          </For>
        </div>
        <Toolbar
          class="ui-cac__chips"
          data-all={showAll() ? "" : undefined}
          ref={(element) => {
            chipsEl = element;
          }}
          render={(toolbarProps) => <div {...toolbarProps} role="list" />}
          aria-label="Sources"
          onPointerOut={(event) => {
            if (crossed(event)) setHot(() => null);
          }}
        >
          <For each={props.sources.slice(0, shownCount())} keyed={(source) => source.id}>
            {(source, at) => {
              const lit = (): boolean => hotSource() === source().id;
              return (
                <span role="listitem" class="ui-cac__chip-item">
                  <ToolbarButton
                    type="button"
                    class="ui-cac__chip"
                    data-source={source().id}
                    data-lit={lit() ? "" : undefined}
                    data-dim={hotSource() && !lit() ? "" : undefined}
                    aria-expanded={open() === source().id ? "true" : "false"}
                    aria-controls={previewId}
                    aria-label={`Source ${at() + 1}: ${source().site} – ${source().title}`}
                    onPointerOver={(event) => {
                      if (event.pointerType === "mouse" && crossed(event))
                        setHot({ source: source().id });
                    }}
                    onPointerOut={(event) => {
                      if (event.pointerType === "mouse" && crossed(event)) setHot(() => null);
                    }}
                    onFocusIn={() => setHot({ source: source().id })}
                    onFocusOut={() => setHot(() => null)}
                    onClick={() => toggle(source().id)}
                  >
                    <SourceGlyph source={source()} />
                    <span class="ui-cac__chip-name" dir="auto" title={source().site}>
                      {source().site}
                    </span>
                    <span class="ui-cac__chip-num">{numberFormat.format(at() + 1)}</span>
                  </ToolbarButton>
                </span>
              );
            }}
          </For>
          <Show when={hiddenCount() > 0}>
            <span role="listitem" class="ui-cac__chip-item">
              <ToolbarButton
                type="button"
                class="ui-cac__more"
                aria-label={`Show ${hiddenCount()} more ${hiddenCount() === 1 ? "source" : "sources"}`}
                onClick={() => setShowAll(true)}
              >
                +{hiddenCount()}
              </ToolbarButton>
            </span>
          </Show>
        </Toolbar>
        <div
          class="ui-cac__ruler"
          ref={(element) => {
            rulerEl = element;
          }}
          aria-hidden="true"
        >
          <For each={props.sources} keyed={(source) => source.id}>
            {(source, at) => (
              <span class="ui-cac__chip" data-chip="">
                <SourceGlyph source={source()} />
                <span class="ui-cac__chip-name">{source().site}</span>
                <span class="ui-cac__chip-num">{at() + 1}</span>
              </span>
            )}
          </For>
          <span class="ui-cac__more" data-more="">
            +{props.sources.length}
          </span>
        </div>
        <div
          id={previewId}
          class="ui-cac__fold"
          data-open={open() ? "" : undefined}
          inert={!open()}
          role="region"
          aria-label={
            previewSource()
              ? `Source ${numberOf(previewSource()!.id)}: ${previewSource()!.site}`
              : "Source"
          }
        >
          <div class="ui-cac__clip">
            <Show when={previewSource()} keyed>
              {(source) => (
                <div class="ui-cac__preview">
                  <div class="ui-cac__pv-head">
                    <SourceGlyph source={source} />
                    <span class="ui-cac__pv-meta">
                      <span class="ui-cac__pv-domain" title={source.url || source.site}>
                        {hostOf(source.url) || source.site}
                      </span>
                      <Show when={source.date}>
                        {(date) => (
                          <span class="ui-cac__pv-date">
                            <span class="ui-cac__dot"> · </span>
                            {date()}
                          </span>
                        )}
                      </Show>
                    </span>
                    <span class="ui-cac__pv-num">{numberFormat.format(numberOf(source.id))}</span>
                    <Button
                      unstyled
                      type="button"
                      class="ui-cac__close"
                      aria-label="Close source"
                      onClick={close}
                    >
                      <Icon d={ICONS.close} />
                    </Button>
                  </div>
                  <div class="ui-cac__pv-title" dir="auto" title={source.title}>
                    {source.title}
                  </div>
                  <Show when={source.quote}>
                    {(quote) => (
                      <blockquote class="ui-cac__quote" dir="auto">
                        {highlight(
                          quote(),
                          source.highlight,
                          citing(source.id)
                            .map((seg) => seg.text)
                            .join(" "),
                        )}
                      </blockquote>
                    )}
                  </Show>
                  <div class="ui-cac__pv-actions">
                    <Show
                      when={source.url}
                      fallback={
                        <Show when={props.onOpenSource}>
                          <Button
                            unstyled
                            type="button"
                            class="ui-cac__btn ui-cac__btn--main"
                            onClick={() => props.onOpenSource?.(source)}
                          >
                            <Icon d={ICONS.out} />
                            Open source
                          </Button>
                        </Show>
                      }
                    >
                      {(url) => (
                        <a
                          class="ui-cac__btn ui-cac__btn--main"
                          href={url()}
                          target="_blank"
                          rel="noreferrer noopener"
                          onClick={(event) => {
                            if (props.onOpenSource) {
                              event.preventDefault();
                              props.onOpenSource(source);
                            }
                          }}
                        >
                          <Icon d={ICONS.out} />
                          Open source
                        </a>
                      )}
                    </Show>
                    <Show when={source.quote}>
                      <Button
                        unstyled
                        type="button"
                        class="ui-cac__btn"
                        data-done={copied()?.source === source.id ? "" : undefined}
                        aria-label="Copy quote"
                        onClick={() => copyQuote(source)}
                      >
                        <span class="ui-cac__btn-icon">
                          <Show
                            when={copied()?.source === source.id}
                            fallback={<Icon d={ICONS.copy} />}
                          >
                            <Icon d={ICONS.done} />
                          </Show>
                        </span>
                        <span class="ui-cac__btn-text">
                          {copied()?.source === source.id ? "Copied" : "Copy quote"}
                        </span>
                      </Button>
                    </Show>
                  </div>
                </div>
              )}
            </Show>
          </div>
        </div>
      </div>
      <div class="ui-cac__foot">
        <span class="ui-cac__caption" aria-live="polite">
          <Swap id={captionKey()} tone={captionTone()}>
            {caption()}
          </Swap>
        </span>
        <Show when={props.action}>
          {(action) => (
            <Button
              unstyled
              type="button"
              class="ui-cac__action"
              title={action().label}
              onClick={() => action().onClick()}
            >
              <span class="ui-cac__action-label">{action().label}</span>
              <Icon d={ICONS.arrow} />
            </Button>
          )}
        </Show>
      </div>
    </div>
  );
}
