import { NgTemplateOutlet } from "@angular/common";
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  output,
  Renderer2,
  signal,
  TemplateRef,
  viewChild,
} from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/cited-answer/cited-answer.css";

export interface CitedSource {
  id: string;
  site: string;
  title: string;
  url?: string;
  date?: string;
  quote?: string;
  highlight?: string[];
  icon?: TemplateRef<unknown> | null;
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

function hostOf(url: string | undefined): string {
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

const numberFormat = new Intl.NumberFormat("en");

const firstGlyph = (...texts: string[]): string => {
  for (const text of texts) {
    const found = text.match(/[\p{L}\p{N}]/u)?.[0];
    if (found) return found.toUpperCase();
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

interface Highlight {
  text: string;
  mark?: boolean;
}

function highlightParts(
  quote: string,
  phrases: string[] | undefined,
  answerText: string,
): Highlight[] {
  let pattern: RegExp | null = null;
  if (phrases?.length) {
    const parts = phrases.filter((phrase) => phrase.trim()).map(escapeRegExp);
    if (parts.length) pattern = new RegExp(`(${parts.join("|")})`, "gi");
  } else {
    const words = [
      ...new Set(
        (answerText.toLowerCase().match(/[a-z0-9%]+/g) ?? []).filter(
          (word) => word.length >= 5 || /\d/.test(word),
        ),
      ),
    ].filter((word) => !STOP_WORDS.has(word));
    if (words.length) pattern = new RegExp(`\\b(${words.map(escapeRegExp).join("|")})\\b`, "gi");
  }
  if (!pattern) return [{ text: quote }];
  return quote.split(pattern).map((part, at) => ({ text: part, mark: at % 2 === 1 }));
}

const ICONS = {
  close: "M4.75 4.75l6.5 6.5m0-6.5-6.5 6.5",
  out: "M6.5 4.5h5v5M11.25 4.75 4.5 11.5",
  copy: "M6.75 5.5h5c.69 0 1.25.56 1.25 1.25v5c0 .69-.56 1.25-1.25 1.25h-5c-.69 0-1.25-.56-1.25-1.25v-5c0-.69.56-1.25 1.25-1.25ZM10.5 3.5A1.25 1.25 0 0 0 9.25 3h-5C3.56 3 3 3.56 3 4.25v5c0 .54.34 1 .82 1.17",
  done: "M3.75 8.4 6.6 11.2 12.25 5",
  arrow: "M3.5 8h9M8.75 4.25 12.5 8l-3.75 3.75",
};

interface Mark {
  id: string;
  n: number;
  label: string;
}

interface CaptionPart {
  text: string;
  bold?: boolean;
  dot?: boolean;
}

interface Caption {
  key: string;
  tone?: string;
  parts: CaptionPart[];
}

interface SegmentView {
  lead: string;
  keep: string;
  rest: string;
  tail: string;
  marks: Mark[];
  state?: "hl" | "dim";
}

let nextId = 0;

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

@Component({
  selector: "dz-cited-answer",
  imports: [NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      [attr.class]="rootClass()"
      role="group"
      aria-label="Answer with sources"
      [attr.data-hot]="hot() ? (hot()!.segment === undefined ? 'source' : 'mark') : null"
      (keydown)="hotKey($event)"
    >
      <div class="ui-cac__body">
        <div class="ui-cac__head">
          <span class="ui-cac__stack" aria-hidden="true">
            @for (source of handedSources(); track source.id) {
              <ng-container *ngTemplateOutlet="glyphTpl; context: { $implicit: source }" />
            }
          </span>
          <span class="ui-cac__meta">
            @for (entry of meta(); track entry; let at = $index) {
              <span>
                @if (at > 0) {
                  <span class="ui-cac__dot"> · </span>
                }
                {{ entry }}
              </span>
            }
          </span>
        </div>
        <div class="ui-cac__text" (pointerout)="leaveScene($event)">
          @for (group of paragraphs(); track $index; let at = $index) {
            <p class="ui-cac__p" dir="auto">
              @for (entry of group; track entry.index) {
                <span>
                  {{ entry.view.lead
                  }}<span
                    class="ui-cac__seg"
                    [attr.data-hl]="entry.view.state === 'hl' ? '' : null"
                    [attr.data-dim]="entry.view.state === 'dim' ? '' : null"
                    >{{ entry.view.keep
                    }}<span class="ui-cac__keep"
                      >{{ entry.view.rest }}
                      @if (entry.view.marks[0]; as mark) {
                        <ng-container
                          *ngTemplateOutlet="
                            markerTpl;
                            context: { $implicit: mark, index: entry.index }
                          "
                        />
                      }
                    </span>
                    @for (mark of entry.view.marks.slice(1); track mark.id) {
                      <ng-container
                        *ngTemplateOutlet="
                          markerTpl;
                          context: { $implicit: mark, index: entry.index }
                        "
                      />
                    }</span
                  >{{ entry.view.tail }}
                </span>
              }
            </p>
          }
        </div>
        <div
          #chips
          class="ui-cac__chips"
          role="list"
          aria-label="Sources"
          [attr.data-all]="showAll() ? '' : null"
          (pointerout)="leaveScene($event)"
        >
          @for (source of shownChips(); track source.id; let at = $index) {
            <span role="listitem" class="ui-cac__chip-item">
              <button
                type="button"
                class="ui-cac__chip"
                [attr.data-source]="source.id"
                [attr.data-lit]="hotSource() === source.id ? '' : null"
                [attr.data-dim]="hotSource() && hotSource() !== source.id ? '' : null"
                [attr.aria-expanded]="open() === source.id"
                [attr.aria-controls]="previewId"
                [attr.aria-label]="'Source ' + (at + 1) + ': ' + source.site + ' – ' + source.title"
                (pointerover)="chipHot(source.id, $event)"
                (pointerout)="chipLeave($event)"
                (focusin)="hot.set({ source: source.id })"
                (focusout)="hot.set(null)"
                (click)="toggle(source.id)"
              >
                <ng-container *ngTemplateOutlet="glyphTpl; context: { $implicit: source }" />
                <span class="ui-cac__chip-name" dir="auto" [attr.title]="source.site">{{
                  source.site
                }}</span>
                <span class="ui-cac__chip-num">{{ number(at + 1) }}</span>
              </button>
            </span>
          }
          @if (hiddenCount() > 0) {
            <span role="listitem" class="ui-cac__chip-item">
              <button
                type="button"
                class="ui-cac__more"
                [attr.aria-label]="
                  'Show ' + hiddenCount() + ' more ' + (hiddenCount() === 1 ? 'source' : 'sources')
                "
                (click)="showAll.set(true)"
              >
                +{{ hiddenCount() }}
              </button>
            </span>
          }
        </div>
        <div #ruler class="ui-cac__ruler" aria-hidden="true">
          @for (source of sources(); track source.id; let at = $index) {
            <span class="ui-cac__chip" data-chip>
              <ng-container *ngTemplateOutlet="glyphTpl; context: { $implicit: source }" />
              <span class="ui-cac__chip-name">{{ source.site }}</span>
              <span class="ui-cac__chip-num">{{ at + 1 }}</span>
            </span>
          }
          <span class="ui-cac__more" data-more>+{{ sources().length }}</span>
        </div>
        <div
          [id]="previewId"
          class="ui-cac__fold"
          [attr.data-open]="open() ? '' : null"
          [attr.inert]="open() ? null : ''"
          role="region"
          [attr.aria-label]="
            previewSource()
              ? 'Source ' + numberOf(previewSource()!.id) + ': ' + previewSource()!.site
              : 'Source'
          "
        >
          <div class="ui-cac__clip">
            @if (previewSource(); as preview) {
              <div class="ui-cac__preview">
                <div class="ui-cac__pv-head">
                  <ng-container *ngTemplateOutlet="glyphTpl; context: { $implicit: preview }" />
                  <span class="ui-cac__pv-meta">
                    <span class="ui-cac__pv-domain" [attr.title]="preview.url || preview.site">{{
                      hostOf(preview.url) || preview.site
                    }}</span>
                    @if (preview.date) {
                      <span class="ui-cac__pv-date"
                        ><span class="ui-cac__dot"> · </span>{{ preview.date }}</span
                      >
                    }
                  </span>
                  <span class="ui-cac__pv-num">{{ number(numberOf(preview.id)) }}</span>
                  <button
                    type="button"
                    class="ui-cac__close"
                    aria-label="Close source"
                    (click)="close()"
                  >
                    <svg viewBox="0 0 16 16" class="ui-cac__icon" aria-hidden="true">
                      <path [attr.d]="icons.close" />
                    </svg>
                  </button>
                </div>
                <div class="ui-cac__pv-title" dir="auto" [attr.title]="preview.title">
                  {{ preview.title }}
                </div>
                @if (preview.quote) {
                  <blockquote class="ui-cac__quote" dir="auto">
                    @for (part of quoteParts(preview); track $index) {
                      @if (part.mark) {
                        <mark>{{ part.text }}</mark>
                      } @else {
                        <ng-container>{{ part.text }}</ng-container>
                      }
                    }
                  </blockquote>
                }
                <div class="ui-cac__pv-actions">
                  @if (preview.url) {
                    <a
                      class="ui-cac__btn ui-cac__btn--main"
                      [href]="preview.url"
                      target="_blank"
                      rel="noreferrer noopener"
                      (click)="openLink($event, preview)"
                    >
                      <svg viewBox="0 0 16 16" class="ui-cac__icon" aria-hidden="true">
                        <path [attr.d]="icons.out" />
                      </svg>
                      Open source
                    </a>
                  } @else if (openSourceObserved) {
                    <button
                      type="button"
                      class="ui-cac__btn ui-cac__btn--main"
                      (click)="onOpenSource.emit(preview)"
                    >
                      <svg viewBox="0 0 16 16" class="ui-cac__icon" aria-hidden="true">
                        <path [attr.d]="icons.out" />
                      </svg>
                      Open source
                    </button>
                  }
                  @if (preview.quote) {
                    <button
                      type="button"
                      class="ui-cac__btn"
                      [attr.data-done]="copied()?.source === preview.id ? '' : null"
                      aria-label="Copy quote"
                      (click)="copyQuote(preview)"
                    >
                      <span class="ui-cac__btn-icon">
                        <svg viewBox="0 0 16 16" class="ui-cac__icon" aria-hidden="true">
                          <path
                            [attr.d]="copied()?.source === preview.id ? icons.done : icons.copy"
                          />
                        </svg>
                      </span>
                      <span class="ui-cac__btn-text">{{
                        copied()?.source === preview.id ? "Copied" : "Copy quote"
                      }}</span>
                    </button>
                  }
                </div>
              </div>
            }
          </div>
        </div>
      </div>
      <div class="ui-cac__foot">
        <span class="ui-cac__caption" aria-live="polite">
          <span class="ui-cac__swap">
            @if (outCaption(); as out) {
              <span
                class="ui-cac__swap-item"
                data-out
                [attr.data-tone]="out.tone ?? null"
                aria-hidden="true"
              >
                @for (part of out.parts; track $index) {
                  @if (part.bold) {
                    <b>{{ part.text }}</b>
                  } @else if (part.dot) {
                    <span class="ui-cac__dot">{{ part.text }}</span>
                  } @else {
                    <ng-container>{{ part.text }}</ng-container>
                  }
                }
              </span>
            }
            @for (entry of [caption()]; track entry.key) {
              <span class="ui-cac__swap-item" [attr.data-tone]="entry.tone ?? null">
                @for (part of entry.parts; track $index) {
                  @if (part.bold) {
                    <b>{{ part.text }}</b>
                  } @else if (part.dot) {
                    <span class="ui-cac__dot">{{ part.text }}</span>
                  } @else {
                    <ng-container>{{ part.text }}</ng-container>
                  }
                }
              </span>
            }
          </span>
        </span>
        @if (action(); as follow) {
          <button
            type="button"
            class="ui-cac__action"
            [title]="follow.label"
            (click)="follow.onClick()"
          >
            <span class="ui-cac__action-label">{{ follow.label }}</span>
            <svg viewBox="0 0 16 16" class="ui-cac__icon" aria-hidden="true">
              <path [attr.d]="icons.arrow" />
            </svg>
          </button>
        }
      </div>
    </div>

    <ng-template #glyphTpl let-source>
      <span
        class="ui-cac__glyph"
        [attr.data-tone]="toneOf(source.site)"
        [attr.data-glyph-source]="source.id"
        aria-hidden="true"
      >
        @if (source.icon && !failed().has(source.id)) {
          <ng-container *ngTemplateOutlet="source.icon" />
        } @else {
          {{ firstGlyph(source.site, source.title) }}
        }
      </span>
    </ng-template>

    <ng-template #markerTpl let-mark let-index="index">
      <button
        type="button"
        class="ui-cac__marker"
        [attr.data-source]="mark.id"
        [attr.data-lit]="litFor(index, mark.id) === mark.id ? '' : null"
        [attr.aria-expanded]="openHere(index, mark.id)"
        [attr.aria-controls]="previewId"
        [attr.aria-label]="'Source ' + mark.n + ': ' + mark.label"
        (pointerover)="markHot(mark.id, index, $event)"
        (pointerout)="markLeave($event)"
        (focusin)="hot.set({ source: mark.id, segment: index })"
        (focusout)="hot.set(null)"
        (click)="toggle(mark.id)"
        [textContent]="number(mark.n)"
      ></button>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CitedAnswer {
  private readonly chipsRef = viewChild<ElementRef<HTMLElement>>("chips");
  private readonly rulerRef = viewChild<ElementRef<HTMLElement>>("ruler");
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly renderer = inject(Renderer2);
  protected readonly id = `dz-cited-answer-${nextId++}`;
  protected readonly previewId = `${this.id}-preview`;
  protected readonly icons = ICONS;
  protected readonly toneOf = toneOf;
  protected readonly hostOf = hostOf;
  protected readonly firstGlyph = firstGlyph;

  readonly segments = input.required<CitedSegment[]>();
  readonly sources = input.required<CitedSource[]>();
  readonly pagesRead = input<number>();
  readonly defaultOpen = input<string>();
  readonly action = input<CitedAction>();
  readonly className = input("");

  readonly onOpenSource = output<CitedSource>();
  readonly onPreviewChange = output<string | null>();

  readonly hot = signal<{ source: string; segment?: number } | null>(null);
  readonly openOverride = signal<string | null | undefined>(undefined);
  readonly copied = signal<{ id: number; source: string } | null>(null);
  readonly visible = signal(Number.POSITIVE_INFINITY);
  readonly showAll = signal(false);
  readonly failed = signal(new Set<string>());
  readonly lastOpen = signal<string | null>(null);
  readonly outCaption = signal<Caption | null>(null);

  protected readonly rootClass = computed(() => cn("ui-cac", this.className()));

  protected readonly positions = computed(
    () => new Map(this.sources().map((source, at) => [source.id, at])),
  );

  protected readonly open = computed<string | null>(() => {
    const override = this.openOverride();
    if (override !== undefined) return override;
    const wanted = this.defaultOpen();
    return wanted && this.positions().has(wanted) ? wanted : null;
  });

  protected readonly marksBySegment = computed(() =>
    this.segments().map((segment) =>
      [...new Set(segment.cite ?? [])]
        .filter((sid) => this.positions().has(sid))
        .map((sid) => {
          const source = this.sources()[this.positions().get(sid)!]!;
          return {
            id: sid,
            n: this.positions().get(sid)! + 1,
            label: `${source.site} – ${source.title}`,
          };
        }),
    ),
  );

  protected readonly paragraphs = computed(() => {
    const groups: Array<Array<{ index: number; view: SegmentView; seg: CitedSegment }>> = [];
    this.segments().forEach((seg, index) => {
      if (seg.paragraph || groups.length === 0) groups.push([]);
      const marks = this.marksBySegment()[index] ?? [];
      const [, lead = "", core = seg.text, tail = ""] = seg.text.match(
        /^(\s*)([\s\S]*?)(\s*)$/,
      ) ?? ["", "", seg.text, ""];
      const cut = marks.length ? Math.max(0, core.search(/\S+$/)) : core.length;
      const keep = core.length - cut > 24 ? core.length : cut;
      groups[groups.length - 1]!.push({
        index,
        seg,
        view: {
          lead,
          keep: core.slice(0, keep),
          rest: core.slice(keep).replace(/\s+$/, ""),
          tail,
          marks,
          state: this.stateOf(seg, index),
        },
      });
    });
    return groups;
  });

  protected readonly sentences = computed(
    () => this.segments().filter((seg) => seg.text.trim()).length,
  );
  protected readonly backed = computed(
    () =>
      this.segments().filter(
        (seg) => seg.text.trim() && seg.cite?.some((sid) => this.positions().has(sid)),
      ).length,
  );

  protected readonly meta = computed(() => {
    const list: string[] = [
      `${numberFormat.format(this.sources().length)} ${this.sources().length === 1 ? "source" : "sources"}`,
    ];
    const pages = this.pagesRead();
    if (Number.isFinite(pages)) {
      list.push(`${numberFormat.format(pages!)} ${pages === 1 ? "page" : "pages"} read`);
    }
    return list;
  });

  protected readonly shownCount = computed(() =>
    this.showAll() ? this.sources().length : Math.min(this.visible(), this.sources().length),
  );
  protected readonly hiddenCount = computed(() => this.sources().length - this.shownCount());
  protected readonly shownChips = computed(() => this.sources().slice(0, this.shownCount()));
  protected readonly handedSources = computed(() => this.sources().slice(0, 3));
  protected readonly hotSource = computed(() => this.hot()?.source ?? null);
  protected readonly previewSource = computed(() => this.sourceOf(this.open() ?? this.lastOpen()));

  protected readonly caption = computed<Caption>(() => {
    const copied = this.copied();
    if (copied) {
      return { key: `copied-${copied.id}`, tone: "ok", parts: [{ text: "Quote copied" }] };
    }
    const hot = this.hot();
    const resolved = hot ? this.sourceOf(hot.source) : null;
    if (resolved && hot?.segment !== undefined) {
      return {
        key: `mark-${hot.segment}-${resolved.id}`,
        parts: [
          { text: resolved.site, bold: true },
          { text: " " },
          { text: "·", dot: true },
          { text: ` ${resolved.title}` },
        ],
      };
    }
    if (resolved) {
      const cited = this.citing(resolved.id).length;
      return {
        key: `src-${resolved.id}`,
        parts: [
          { text: resolved.site, bold: true },
          { text: " " },
          { text: "·", dot: true },
          cited
            ? {
                text: ` cited in ${numberFormat.format(cited)} ${cited === 1 ? "sentence" : "sentences"}`,
              }
            : { text: " read, not cited" },
        ],
      };
    }
    const openSource = this.sourceOf(this.open());
    if (openSource) {
      return {
        key: `open-${openSource.id}`,
        parts: [{ text: "Quote from " }, { text: openSource.site, bold: true }],
      };
    }
    return {
      key: "rest",
      parts: [
        { text: numberFormat.format(this.backed()), bold: true },
        {
          text: ` of ${numberFormat.format(this.sentences())} ${this.sentences() === 1 ? "sentence" : "sentences"} backed by a source`,
        },
      ],
    };
  });

  constructor() {
    this.renderer.listen(
      this.hostRef.nativeElement,
      "error",
      (event: Event) => this.glyphError(event),
      {
        capture: true,
      },
    );

    effect(() => {
      if (this.open()) this.lastOpen.set(this.open());
    });

    afterRenderEffect(() => {
      this.paragraphs();
      this.failed();
      this.trimKeeps();
      this.trimGlyphs();
    });

    effect((onCleanup) => {
      const caption = this.caption();
      if (!this.lastCaption) {
        this.lastCaption = caption;
        return;
      }
      if (caption.key === this.lastCaption.key) return;
      const previous = this.lastCaption;
      this.lastCaption = caption;
      if (reducedMotion()) {
        this.outCaption.set(null);
        return;
      }
      this.outCaption.set(previous);
      const timer = window.setTimeout(() => this.outCaption.set(null), 260);
      onCleanup(() => window.clearTimeout(timer));
    });

    effect((onCleanup) => {
      this.sources();
      const chips = this.chipsRef()?.nativeElement;
      const ruler = this.rulerRef()?.nativeElement;
      if (!chips || !ruler) return;
      const measure = (): void => {
        const widths = [...ruler.querySelectorAll<HTMLElement>("[data-chip]")].map(
          (chip) => chip.offsetWidth,
        );
        if (!widths.length) return;
        const moreWidth = ruler.querySelector<HTMLElement>("[data-more]")?.offsetWidth ?? 36;
        const available = chips.clientWidth;
        if (
          widths.reduce((sum, width) => sum + width, 0) + GAP * Math.max(0, widths.length - 1) <=
          available + 0.5
        ) {
          this.visible.set(widths.length);
          return;
        }
        let used = 0;
        let at = 0;
        for (; at < widths.length; at += 1) {
          const next = used + (at ? GAP : 0) + widths[at]!;
          if (next + GAP + moreWidth > available) break;
          used = next;
        }
        this.visible.set(Math.max(1, at));
      };
      measure();
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(measure);
      observer.observe(chips);
      document.fonts?.ready.then(measure).catch(() => {});
      onCleanup(() => observer.disconnect());
    });

    effect((onCleanup) => {
      if (!this.copied()) return;
      const timer = window.setTimeout(() => this.copied.set(null), 1800);
      onCleanup(() => window.clearTimeout(timer));
    });
  }

  private lastCaption: Caption | null = null;

  /** Angular keeps template whitespace around the first marker; React's JSX does not. */
  private trimKeeps(): void {
    for (const keep of this.hostRef.nativeElement.querySelectorAll<HTMLElement>(".ui-cac__keep")) {
      const nodes = [...keep.childNodes];
      for (let at = 0; at < nodes.length; at += 1) {
        const node = nodes[at]!;
        if (node.nodeType !== 3) continue;
        const next = nodes[at + 1];
        if (next && next.nodeType === 1) {
          node.nodeValue = (node.nodeValue ?? "").replace(/\s+$/, "");
        } else if (!(node.nodeValue ?? "").trim()) {
          node.nodeValue = "";
        }
      }
    }
  }

  /** Angular keeps template whitespace around the initials interpolation; React's JSX does not. */
  private trimGlyphs(): void {
    for (const glyph of this.hostRef.nativeElement.querySelectorAll<HTMLElement>(
      ".ui-cac__glyph",
    )) {
      if (glyph.firstElementChild) continue;
      for (const node of glyph.childNodes) {
        if (node.nodeType === 3) node.nodeValue = (node.nodeValue ?? "").trim();
      }
    }
  }

  protected number(value: number): string {
    return numberFormat.format(value);
  }
  protected numberOf(sid: string): number {
    return (this.positions().get(sid) ?? -1) + 1;
  }
  protected sourceOf(sid: string | null): CitedSource | null {
    if (sid == null) return null;
    const at = this.positions().get(sid);
    return at === undefined ? null : this.sources()[at]!;
  }
  protected citing(sid: string): CitedSegment[] {
    return this.segments().filter((seg) => seg.cite?.includes(sid));
  }
  protected stateOf(seg: CitedSegment, index: number): "hl" | "dim" | undefined {
    const hot = this.hot();
    if (hot) {
      if (hot.segment === undefined) return seg.cite?.includes(hot.source) ? "hl" : "dim";
      return hot.segment === index ? "hl" : undefined;
    }
    const open = this.open();
    return open && seg.cite?.includes(open) ? "hl" : undefined;
  }
  protected litFor(index: number, sid: string): string | undefined {
    const hot = this.hot();
    if (!hot) return undefined;
    if (hot.segment === index) return hot.source;
    const marks = this.marksBySegment()[index] ?? [];
    return hot.segment === undefined && marks.some((mark) => mark.id === hot.source)
      ? hot.source
      : undefined;
  }
  protected openHere(index: number, sid: string): boolean {
    return (
      this.open() === sid && (this.marksBySegment()[index] ?? []).some((mark) => mark.id === sid)
    );
  }
  protected quoteParts(source: CitedSource): Highlight[] {
    return highlightParts(
      source.quote ?? "",
      source.highlight,
      this.citing(source.id)
        .map((seg) => seg.text)
        .join(" "),
    );
  }
  /**
   * React simulates `onPointerEnter`/`onPointerLeave` from the bubbling `pointerover`/`pointerout`
   * pair; the demo storyboard dispatches exactly those. Bind the same pair so a synthetic
   * pointer crossing a boundary lights the marker like a real one.
   */
  private crossed(event: PointerEvent): boolean {
    const from = event.relatedTarget;
    return !(from instanceof Node && (event.currentTarget as Node | null)?.contains(from));
  }
  protected leaveScene(event: PointerEvent): void {
    if (this.crossed(event)) this.hot.set(null);
  }
  protected chipHot(sid: string, event: PointerEvent): void {
    if (event.pointerType === "mouse" && this.crossed(event)) this.hot.set({ source: sid });
  }
  protected chipLeave(event: PointerEvent): void {
    if (event.pointerType === "mouse" && this.crossed(event)) this.hot.set(null);
  }
  protected markHot(sid: string, index: number, event: PointerEvent): void {
    if (event.pointerType === "mouse" && this.crossed(event))
      this.hot.set({ source: sid, segment: index });
  }
  protected markLeave(event: PointerEvent): void {
    if (event.pointerType === "mouse" && this.crossed(event)) this.hot.set(null);
  }
  protected glyphError(event: Event): void {
    const glyph = (event.target as Element | null)?.closest?.("[data-glyph-source]");
    if (!(glyph instanceof HTMLElement)) return;
    const id = glyph.dataset["glyphSource"];
    if (id) this.failed.update((current) => new Set(current).add(id));
  }
  protected toggle(sid: string): void {
    const next = this.open() === sid ? null : sid;
    this.openOverride.set(next);
    this.onPreviewChange.emit(next);
  }
  protected close(): void {
    const open = this.open();
    if (!open) return;
    this.openOverride.set(null);
    this.onPreviewChange.emit(null);
    const chips = this.chipsRef()?.nativeElement;
    const chip = [...(chips?.querySelectorAll<HTMLElement>("[data-source]") ?? [])].find(
      (element) => element.dataset["source"] === open,
    );
    chip?.focus({ preventScroll: true });
  }
  protected copyQuote(source: CitedSource): void {
    const text = `“${source.quote ?? source.title}” – ${source.title}, ${source.site}${source.url ? ` (${source.url})` : ""}`;
    navigator.clipboard?.writeText(text).catch(() => {});
    this.copied.set({ id: Date.now(), source: source.id });
  }
  protected hotKey(event: KeyboardEvent): void {
    if (event.key === "Escape" && this.open()) {
      event.stopPropagation();
      this.close();
    }
  }
  protected openLink(event: Event, source: CitedSource): void {
    if (!this.openSourceObserved) return;
    event.preventDefault();
    this.onOpenSource.emit(source);
  }
  /** Angular's `output()` has no public `observed` flag; the private listener list is the only signal. */
  protected get openSourceObserved(): boolean {
    const emitter = this.onOpenSource as unknown as { listeners: unknown[] | null };
    return (emitter.listeners?.length ?? 0) > 0;
  }
  private previewContains(target: Node): boolean {
    return !!this.previewElement()?.contains(target);
  }
  private chipsContain(target: Node): boolean {
    return !!this.chipsRef()?.nativeElement.contains(target);
  }
  private previewElement(): HTMLElement | null {
    return document.getElementById(this.previewId);
  }
}

const GAP = 4;
