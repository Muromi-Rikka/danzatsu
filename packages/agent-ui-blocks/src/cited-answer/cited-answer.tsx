"use client";

/* oxlint-disable react/refs react/purity react/exhaustive-effect-dependencies react-hooks/exhaustive-deps react/set-state-in-effect react/immutability react/no-object-type-as-default-prop react/no-array-index-key oxc/no-map-spread jsx-a11y/click-events-have-key-events jsx-a11y/interactive-supports-focus jsx-a11y/control-has-associated-label unicorn/prefer-add-event-listener unicorn/no-useless-spread unicorn/no-array-sort eslint/no-extra-boolean-cast eslint/no-unused-expressions typescript/no-unnecessary-type-assertion typescript/no-unnecessary-type-conversion typescript/no-unsafe-type-assertion */

import {
  memo,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar";
import "@danzatsu/agent-ui-core/css/cited-answer/cited-answer.css";
import { Button } from "@danzatsu/agent-ui/button";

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
  icon?: ReactNode;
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
function highlight(quote: string, phrases: string[] | undefined, answerText: string): ReactNode {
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
  return quote.split(pattern).map((part, at) => (at % 2 ? <mark key={at}>{part}</mark> : part));
}

interface SwapProps {
  id: string;
  tone?: string;
  children: ReactNode;
}

interface SwapOut {
  id: string;
  tone?: string;
  node: ReactNode;
}

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** The caption crossfades between its states. */
function Swap({ id, tone, children }: SwapProps): ReactNode {
  const last = useRef({ id, tone, node: children });
  const [current, setCurrent] = useState(id);
  const [out, setOut] = useState<SwapOut | null>(null);
  if (current !== id) {
    setCurrent(id);
    if (!reducedMotion()) setOut(last.current);
  }
  // react-doctor-disable-next-line no-ref-current-in-render -- render-phase snapshot: the outgoing caption must capture the props it fades out with.
  last.current = { id, tone, node: children };

  useEffect(() => {
    if (!out) return undefined;
    const timer = window.setTimeout(() => setOut(null), 260);
    return () => window.clearTimeout(timer);
  }, [out]);

  return (
    <span className="ui-cac__swap">
      {out ? (
        <span
          className="ui-cac__swap-item"
          data-out=""
          data-tone={out.tone}
          aria-hidden="true"
          key={`out-${out.id}`}
        >
          {out.node}
        </span>
      ) : null}
      <span className="ui-cac__swap-item" data-tone={tone} key={id}>
        {children}
      </span>
    </span>
  );
}

function Icon({ d }: { d: string }): ReactNode {
  return (
    <svg viewBox="0 0 16 16" className="ui-cac__icon" aria-hidden="true">
      <path d={d} />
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

function SourceGlyph({ source }: { source: CitedSource }): ReactNode {
  const [failed, setFailed] = useState(false);
  return (
    <span
      className="ui-cac__glyph"
      data-tone={toneOf(source.site)}
      aria-hidden="true"
      onErrorCapture={() => setFailed(true)}
    >
      {source.icon && !failed ? source.icon : firstGlyph(source.site, source.title)}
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
  api: React.RefObject<Api>;
}

/** One sentence with its inline citation markers. */
const Marker = memo(function Marker({
  seg,
  index,
  marks,
  state,
  lit,
  openHere,
  previewId,
  api,
}: MarkerProps): ReactNode {
  const [, lead, core = seg.text, tail = ""] = seg.text.match(/^(\s*)([\s\S]*?)(\s*)$/) ?? [
    "",
    "",
    seg.text,
    "",
  ];
  const cut = marks.length ? Math.max(0, core.search(/\S+$/)) : core.length;
  const keep = core.length - cut > 24 ? core.length : cut;
  const marker = (mark: { id: string; n: number; label: string }): ReactNode => (
    <Button
      unstyled
      type="button"
      className="ui-cac__marker"
      data-source={mark.id}
      data-lit={lit === mark.id ? "" : undefined}
      aria-expanded={openHere === mark.id}
      aria-controls={previewId}
      aria-label={`Source ${mark.n}: ${mark.label}`}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") api.current?.setHot({ source: mark.id, segment: index });
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") api.current?.setHot(null);
      }}
      onFocus={() => api.current?.setHot({ source: mark.id, segment: index })}
      onBlur={() => api.current?.setHot(null)}
      onClick={() => api.current?.toggle(mark.id)}
      key={mark.id}
    >
      {numberFormat.format(mark.n)}
    </Button>
  );
  return (
    <span>
      {lead}
      <span
        className="ui-cac__seg"
        data-hl={state === "hl" ? "" : undefined}
        data-dim={state === "dim" ? "" : undefined}
      >
        {core.slice(0, keep)}
        <span className="ui-cac__keep">
          {core.slice(keep)}
          {marks.slice(0, 1).map(marker)}
        </span>
        {marks.slice(1).map(marker)}
      </span>
      {tail}
    </span>
  );
});

const GAP = 4;

export function CitedAnswer({
  segments,
  sources,
  pagesRead,
  defaultOpen,
  onOpenSource,
  onPreviewChange,
  action,
  className,
}: CitedAnswerProps): ReactNode {
  const id = useId();
  const [hot, setHot] = useState<{ source: string; segment?: number } | null>(null);
  const [open, setOpen] = useState<string | null>(
    defaultOpen && sources.some((source) => source.id === defaultOpen) ? defaultOpen : null,
  );
  const lastOpen = useRef(open);
  // react-doctor-disable-next-line no-ref-current-in-render -- keeps the folding preview mounted with the source it opened with.
  if (open) lastOpen.current = open;
  const [copied, setCopied] = useState<{ id: number; source: string } | null>(null);
  const chipsRef = useRef<HTMLDivElement>(null);
  const rulerRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(sources.length);
  const [showAll, setShowAll] = useState(false);

  const positions = useMemo(() => new Map(sources.map((source, at) => [source.id, at])), [sources]);
  const numberOf = (sid: string): number => (positions.get(sid) ?? -1) + 1;
  const sourceOf = (sid: string | null): CitedSource | null =>
    sid != null && positions.has(sid) ? sources[positions.get(sid)!]! : null;
  const known = (sid: string): boolean => positions.has(sid);

  const marksBySegment = useMemo(
    () =>
      segments.map((seg) =>
        [...new Set(seg.cite ?? [])]
          .filter((sid) => positions.has(sid))
          .map((sid) => {
            const source = sources[positions.get(sid)!]!;
            return {
              id: sid,
              n: positions.get(sid)! + 1,
              label: `${source.site} – ${source.title}`,
            };
          }),
      ),
    [segments, sources, positions],
  );

  useLayoutEffect(() => {
    const chips = chipsRef.current;
    const ruler = rulerRef.current;
    if (!chips || !ruler) return;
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
        setVisible(widths.length);
        return;
      }
      let used = 0;
      let at = 0;
      for (; at < widths.length; at += 1) {
        const next = used + (at ? GAP : 0) + widths[at]!;
        if (next + GAP + moreWidth > available) break;
        used = next;
      }
      setVisible(Math.max(1, at));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(chips);
    document.fonts?.ready.then(measure).catch(() => {});
    return () => observer.disconnect();
  }, [sources]);

  const shownCount = showAll ? sources.length : Math.min(visible, sources.length);
  const hiddenCount = sources.length - shownCount;

  const paragraphs: Array<Array<{ seg: CitedSegment; index: number }>> = [];
  segments.forEach((seg, index) => {
    if (seg.paragraph || paragraphs.length === 0) paragraphs.push([]);
    paragraphs[paragraphs.length - 1]!.push({ seg, index });
  });

  const sentences = segments.filter((seg) => seg.text.trim()).length;
  const backed = segments.filter((seg) => seg.text.trim() && seg.cite?.some(known)).length;
  const citing = (sid: string): CitedSegment[] => segments.filter((seg) => seg.cite?.includes(sid));

  const toggle = (sid: string): void => {
    const next = open === sid ? null : sid;
    setOpen(next);
    onPreviewChange?.(next);
  };

  const api = useRef<Api>({ setHot, toggle });
  // react-doctor-disable-next-line no-ref-current-in-render -- memoized markers read the latest handlers through this ref.
  api.current = { setHot, toggle };

  const close = (): void => {
    if (!open) return;
    const wasOpen = open;
    setOpen(null);
    onPreviewChange?.(null);
    chipsRef.current
      ?.querySelector<HTMLElement>(`[data-source="${CSS.escape(wasOpen)}"]`)
      ?.focus({ preventScroll: true });
  };

  const copyQuote = (source: CitedSource): void => {
    const text = `“${source.quote ?? source.title}” – ${source.title}, ${source.site}${source.url ? ` (${source.url})` : ""}`;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied({ id: Date.now(), source: source.id });
  };

  useEffect(() => {
    if (!copied) return undefined;
    const timer = window.setTimeout(() => setCopied(null), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const hotKey = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key === "Escape" && open) {
      event.stopPropagation();
      close();
    }
  };

  const hotSource = hot?.source ?? null;
  const stateOf = (seg: CitedSegment, index: number): "hl" | "dim" | undefined => {
    if (hot) {
      if (hot.segment === undefined) return seg.cite?.includes(hot.source) ? "hl" : "dim";
      if (hot.segment === index) return "hl";
      return undefined;
    }
    if (open && seg.cite?.includes(open)) return "hl";
    return undefined;
  };

  const openSource = sourceOf(open);
  const hotResolved = sourceOf(hotSource);
  const previewSource = sourceOf(open ?? lastOpen.current);
  const previewId = `${id}-preview`;

  let caption: ReactNode = (
    <>
      <b>{numberFormat.format(backed)}</b> of {numberFormat.format(sentences)}{" "}
      {sentences === 1 ? "sentence" : "sentences"} backed by a source
    </>
  );
  let captionKey = "rest";
  let captionTone: string | undefined;
  if (copied) {
    caption = "Quote copied";
    captionKey = `copied-${copied.id}`;
    captionTone = "ok";
  } else if (hotResolved && hot?.segment !== undefined) {
    caption = (
      <>
        <b>{hotResolved.site}</b> <span className="ui-cac__dot">·</span> {hotResolved.title}
      </>
    );
    captionKey = `mark-${hot.segment}-${hotResolved.id}`;
  } else if (hotResolved) {
    const cited = citing(hotResolved.id).length;
    caption = cited ? (
      <>
        <b>{hotResolved.site}</b> <span className="ui-cac__dot">·</span> cited in{" "}
        {numberFormat.format(cited)} {cited === 1 ? "sentence" : "sentences"}
      </>
    ) : (
      <>
        <b>{hotResolved.site}</b> <span className="ui-cac__dot">·</span> read, not cited
      </>
    );
    captionKey = `src-${hotResolved.id}`;
  } else if (openSource) {
    caption = (
      <>
        Quote from <b>{openSource.site}</b>
      </>
    );
    captionKey = `open-${openSource.id}`;
  }

  const meta = [
    `${numberFormat.format(sources.length)} ${sources.length === 1 ? "source" : "sources"}`,
    Number.isFinite(pagesRead)
      ? `${numberFormat.format(pagesRead!)} ${pagesRead === 1 ? "page" : "pages"} read`
      : null,
  ].filter(Boolean) as string[];

  return (
    <div
      className={cn("ui-cac", className)}
      role="group"
      aria-label="Answer with sources"
      data-hot={hot ? (hot.segment === undefined ? "source" : "mark") : undefined}
      onKeyDown={hotKey}
    >
      <div className="ui-cac__body">
        <div className="ui-cac__head">
          <span className="ui-cac__stack" aria-hidden="true">
            {sources.slice(0, 3).map((source) => (
              <SourceGlyph source={source} key={source.id} />
            ))}
          </span>
          <span className="ui-cac__meta">
            {meta.map((entry, at) => (
              <span key={entry}>
                {at > 0 ? <span className="ui-cac__dot"> · </span> : null}
                {entry}
              </span>
            ))}
          </span>
        </div>
        <div className="ui-cac__text" onPointerLeave={() => setHot(null)}>
          {paragraphs.map((group, at) => (
            <p className="ui-cac__p" dir="auto" key={at}>
              {group.map(({ seg, index }) => {
                const marks = marksBySegment[index] ?? [];
                const lit =
                  hot &&
                  (hot.segment === index ||
                    (hot.segment === undefined && marks.some((mark) => mark.id === hot.source)))
                    ? hot.source
                    : undefined;
                return (
                  <Marker
                    seg={seg}
                    index={index}
                    marks={marks}
                    state={stateOf(seg, index)}
                    lit={lit}
                    openHere={open && marks.some((mark) => mark.id === open) ? open : null}
                    previewId={previewId}
                    api={api}
                    key={index}
                  />
                );
              })}
            </p>
          ))}
        </div>
        <Toolbar
          className="ui-cac__chips"
          data-all={showAll ? "" : undefined}
          ref={chipsRef}
          render={(toolbarProps) => <div {...toolbarProps} role="list" />}
          aria-label="Sources"
          onPointerLeave={() => setHot(null)}
        >
          {sources.slice(0, shownCount).map((source, at) => {
            const lit = hotSource === source.id;
            return (
              <span role="listitem" className="ui-cac__chip-item" key={source.id}>
                <ToolbarButton
                  type="button"
                  className="ui-cac__chip"
                  data-source={source.id}
                  data-lit={lit ? "" : undefined}
                  data-dim={hotSource && !lit ? "" : undefined}
                  aria-expanded={open === source.id}
                  aria-controls={previewId}
                  aria-label={`Source ${at + 1}: ${source.site} – ${source.title}`}
                  onPointerEnter={(event) => {
                    if (event.pointerType === "mouse") setHot({ source: source.id });
                  }}
                  onFocus={() => setHot({ source: source.id })}
                  onBlur={() => setHot(null)}
                  onClick={() => toggle(source.id)}
                >
                  <SourceGlyph source={source} />
                  <span className="ui-cac__chip-name" dir="auto" title={source.site}>
                    {source.site}
                  </span>
                  <span className="ui-cac__chip-num">{numberFormat.format(at + 1)}</span>
                </ToolbarButton>
              </span>
            );
          })}
          {hiddenCount > 0 ? (
            <span role="listitem" className="ui-cac__chip-item">
              <ToolbarButton
                type="button"
                className="ui-cac__more"
                aria-label={`Show ${hiddenCount} more ${hiddenCount === 1 ? "source" : "sources"}`}
                onClick={() => setShowAll(true)}
              >
                +{hiddenCount}
              </ToolbarButton>
            </span>
          ) : null}
        </Toolbar>
        <div className="ui-cac__ruler" ref={rulerRef} aria-hidden="true">
          {sources.map((source, at) => (
            <span className="ui-cac__chip" data-chip="" key={source.id}>
              <SourceGlyph source={source} />
              <span className="ui-cac__chip-name">{source.site}</span>
              <span className="ui-cac__chip-num">{at + 1}</span>
            </span>
          ))}
          <span className="ui-cac__more" data-more="">
            +{sources.length}
          </span>
        </div>
        <div
          id={previewId}
          className="ui-cac__fold"
          data-open={open ? "" : undefined}
          inert={!open}
          role="region"
          aria-label={
            previewSource ? `Source ${numberOf(previewSource.id)}: ${previewSource.site}` : "Source"
          }
        >
          <div className="ui-cac__clip">
            {previewSource ? (
              <div className="ui-cac__preview" key={previewSource.id}>
                <div className="ui-cac__pv-head">
                  <SourceGlyph source={previewSource} />
                  <span className="ui-cac__pv-meta">
                    <span
                      className="ui-cac__pv-domain"
                      title={previewSource.url || previewSource.site}
                    >
                      {hostOf(previewSource.url) || previewSource.site}
                    </span>
                    {previewSource.date ? (
                      <span className="ui-cac__pv-date">
                        <span className="ui-cac__dot"> · </span>
                        {previewSource.date}
                      </span>
                    ) : null}
                  </span>
                  <span className="ui-cac__pv-num">
                    {numberFormat.format(numberOf(previewSource.id))}
                  </span>
                  <Button
                    unstyled
                    type="button"
                    className="ui-cac__close"
                    aria-label="Close source"
                    onClick={close}
                  >
                    <Icon d={ICONS.close} />
                  </Button>
                </div>
                <div className="ui-cac__pv-title" dir="auto" title={previewSource.title}>
                  {previewSource.title}
                </div>
                {previewSource.quote ? (
                  <blockquote className="ui-cac__quote" dir="auto">
                    {highlight(
                      previewSource.quote,
                      previewSource.highlight,
                      citing(previewSource.id)
                        .map((seg) => seg.text)
                        .join(" "),
                    )}
                  </blockquote>
                ) : null}
                <div className="ui-cac__pv-actions">
                  {previewSource.url ? (
                    <a
                      className="ui-cac__btn ui-cac__btn--main"
                      href={previewSource.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      onClick={(event) => {
                        if (onOpenSource) {
                          event.preventDefault();
                          onOpenSource(previewSource);
                        }
                      }}
                    >
                      <Icon d={ICONS.out} />
                      Open source
                    </a>
                  ) : onOpenSource ? (
                    <Button
                      unstyled
                      type="button"
                      className="ui-cac__btn ui-cac__btn--main"
                      onClick={() => onOpenSource(previewSource)}
                    >
                      <Icon d={ICONS.out} />
                      Open source
                    </Button>
                  ) : null}
                  {previewSource.quote ? (
                    <Button
                      unstyled
                      type="button"
                      className="ui-cac__btn"
                      data-done={copied?.source === previewSource.id ? "" : undefined}
                      aria-label="Copy quote"
                      onClick={() => copyQuote(previewSource)}
                    >
                      <span className="ui-cac__btn-icon">
                        <Icon
                          d={copied?.source === previewSource.id ? ICONS.done : ICONS.copy}
                          key={copied?.source === previewSource.id ? "done" : "idle"}
                        />
                      </span>
                      <span className="ui-cac__btn-text">
                        {copied?.source === previewSource.id ? "Copied" : "Copy quote"}
                      </span>
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
      <div className="ui-cac__foot">
        <span className="ui-cac__caption" aria-live="polite">
          <Swap id={captionKey} tone={captionTone}>
            {caption}
          </Swap>
        </span>
        {action ? (
          <Button
            unstyled
            type="button"
            className="ui-cac__action"
            title={action.label}
            onClick={action.onClick}
          >
            <span className="ui-cac__action-label">{action.label}</span>
            <Icon d={ICONS.arrow} />
          </Button>
        ) : null}
      </div>
    </div>
  );
}
