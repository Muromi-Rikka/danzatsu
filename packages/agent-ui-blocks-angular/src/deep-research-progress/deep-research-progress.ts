import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  TemplateRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/deep-research-progress/deep-research-progress.css";

export type ResearchSourceStatus = "queued" | "reading" | "read" | "failed" | "skipped";
export type ResearchSectionStatus = "queued" | "writing" | "done";

export interface ResearchSource {
  id: string;
  title: string;
  domain: string;
  logo?: TemplateRef<unknown>;
  full?: string | boolean;
  color?: string;
  status: ResearchSourceStatus;
  quote?: string;
  mark?: string;
  sections?: string[];
}

export interface ResearchSection {
  id: string;
  title: string;
  status: ResearchSectionStatus;
  summary?: string;
  words?: number;
  cites?: string[];
  deeper?: boolean;
}

export interface DeepResearchProgressProps {
  question: string;
  sources: ResearchSource[];
  sections: ResearchSection[];
  agent?: { id: string; name: string; model?: string; logo?: TemplateRef<unknown> };
  elapsed?: number;
  status?: "running" | "done" | "stopped";
  onStop?: () => void;
  onDeeper?: (sectionId: string) => void;
  onOpen?: () => void;
  rows?: number;
  className?: string;
}

function countOf(value: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;
}

function groupOf(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

function compactOf(value: number): string {
  return value >= 10000
    ? new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(
        value,
      )
    : groupOf(value);
}

const LIGHT = 26;
const BEND = 12;
const ROW = 36;

function clockOf(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(whole / 60);
  return `${minutes}:${String(whole % 60).padStart(2, "0")}`;
}

function summaryOf(section: ResearchSection): string {
  if (section.summary) return section.summary;
  if (section.status === "queued") return "Waiting for sources";
  if (section.status === "writing") return "Writing…";
  return "";
}

function drawerFootOf(source: ResearchSource): string {
  if (source.status === "skipped") return "Skipped – not relevant";
  if (source.status === "reading") return "Reading now";
  return "Not cited yet";
}

function glyphOf(id: string): boolean[] {
  let hash = 0x811c9dc5;
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.codePointAt(index) ?? 0;
    hash = Math.imul(hash, 0x01000193);
  }
  hash >>>= 0;
  return Array.from({ length: 9 }, (_, cell) => ((hash >> cell) & 1) === 1);
}

const CELLS = Array.from({ length: 9 }, (_, cell) => ({
  id: `cell-${cell}`,
  delay: (Math.floor(cell / 3) + (cell % 3)) * 120,
}));

function wirePath(x0: number, y0: number, x1: number, y1: number): string {
  const across = Math.abs(x1 - x0);
  const down = y1 >= y0 ? 1 : -1;
  const radius = Math.min(BEND, across / 2, Math.abs(y1 - y0) || BEND);
  if (Math.abs(y1 - y0) < 1) return `M ${x0} ${y0} L ${x1} ${y1}`;
  const mid = (x0 + x1) / 2;
  return [
    `M ${x0} ${y0}`,
    `L ${mid - radius} ${y0}`,
    `Q ${mid} ${y0} ${mid} ${y0 + down * radius}`,
    `L ${mid} ${y1 - down * radius}`,
    `Q ${mid} ${y1} ${mid + radius} ${y1}`,
    `L ${x1} ${y1}`,
  ].join(" ");
}

interface Wires {
  d: string;
  length: number;
  width: number;
  height: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const NO_WIRES: Wires = { d: "", length: 0, width: 0, height: 0, x0: 0, y0: 0, x1: 0, y1: 0 };

function pathLength(d: string): number {
  const probe = document.createElementNS("http://www.w3.org/2000/svg", "path");
  probe.setAttribute("d", d);
  return typeof probe.getTotalLength === "function" ? probe.getTotalLength() : 0;
}

@Component({
  selector: "dz-rshc-mark",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <span class="ui-rshc__mark" [attr.data-busy]="busy() ? '' : null" aria-hidden="true">
      @for (cell of cells; track cell.id; let index = $index) {
        <i
          [attr.data-on]="bits()[index] ? '' : null"
          [attr.style]="'animation-delay: ' + cell.delay + 'ms'"
        ></i>
      }
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ResearchMark {
  readonly id = input.required<string>();
  readonly busy = input(false);
  protected readonly cells = CELLS;
  protected readonly bits = computed(() => glyphOf(this.id()));
}

@Component({
  selector: "dz-rshc-check",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <svg
      [attr.width]="size()"
      [attr.height]="size()"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 13l4 4L19 7" />
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ResearchCheck {
  readonly size = input(10);
}

@Component({
  selector: "dz-rshc-tile",
  imports: [NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <span
      class="ui-rshc__tile"
      [attr.data-small]="small() ? '' : null"
      [attr.data-full]="source().full ? '' : null"
      [attr.data-tint]="tint() ? '' : null"
      [attr.style]="tint() ? 'background: ' + tint() : null"
      aria-hidden="true"
    >
      @if (source().logo) {
        <ng-container [ngTemplateOutlet]="source().logo ?? null" />
      } @else {
        <span class="ui-rshc__letter">{{ source().domain.slice(0, 1).toUpperCase() }}</span>
      }
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ResearchTile {
  readonly source = input.required<ResearchSource>();
  readonly small = input(false);
  protected readonly tint = computed(() => {
    const source = this.source();
    return !source.logo && source.color ? source.color : "";
  });
}

interface SourceRow {
  source: ResearchSource;
  index: number;
  shown: boolean;
  feeds: string[];
  foot: string;
}

interface SectionRow {
  section: ResearchSection;
  index: number;
  summary: string;
  cites: ResearchSource[];
  more: number;
  canDeeper: boolean;
  words: string;
}

@Component({
  selector: "dz-deep-research-progress",
  imports: [ResearchMark, ResearchCheck, ResearchTile, NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <section
      [attr.class]="rootClass()"
      [attr.aria-label]="'Deep research: ' + question()"
      [attr.data-status]="status()"
    >
      <header class="ui-rshc__head">
        @if (agent(); as agent) {
          <span class="ui-rshc__agent">
            <dz-rshc-mark [id]="agent.id" [busy]="status() === 'running'" />
            <span class="ui-rshc__agent-name" dir="auto">{{ agent.name }}</span>
            @if (agent.model) {
              <span class="ui-rshc__model">
                @if (agent.logo) {
                  <span class="ui-rshc__model-logo">
                    <ng-container [ngTemplateOutlet]="agent.logo ?? null" />
                  </span>
                }
                <span dir="auto">{{ agent.model }}</span>
              </span>
            }
          </span>
        }
        <span class="ui-rshc__state" [attr.data-status]="status()">
          {{
            status() === "done" ? "Ready" : status() === "stopped" ? "Stopped" : clockOf(elapsed())
          }}
        </span>
        @if (status() === "running" && onStop()) {
          <button type="button" class="ui-rshc__btn" style="color-scheme: light" (click)="stop()">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <rect x="5" y="5" width="14" height="14" rx="3.5" />
            </svg>
            Stop
          </button>
        }
      </header>
      <div #body class="ui-rshc__body">
        <svg
          class="ui-rshc__wires"
          [attr.width]="wires().width"
          [attr.height]="wires().height"
          [attr.viewBox]="'0 0 ' + wires().width + ' ' + wires().height"
          aria-hidden="true"
        >
          @if (wires().d) {
            <path class="ui-rshc__wire" [attr.d]="wires().d" />
            <circle class="ui-rshc__port" [attr.cx]="wires().x0" [attr.cy]="wires().y0" r="3.25" />
            <circle class="ui-rshc__port" [attr.cx]="wires().x1" [attr.cy]="wires().y1" r="3.25" />
            <g class="ui-rshc__light">
              <path #light [attr.d]="wires().d" [attr.style]="lightStyle()" />
            </g>
          }
        </svg>
        <div class="ui-rshc__col ui-rshc__col--src">
          <div class="ui-rshc__col-head">
            <span>Sources</span>
            @if (reading(); as entry) {
              <span class="ui-rshc__now" aria-hidden="true">Reading</span>
            }
          </div>
          @if (sources().length === 0) {
            <div class="ui-rshc__empty">
              {{ status() === "running" ? "Searching the web…" : "No sources" }}
            </div>
          }
          <ul
            #list
            class="ui-rshc__srcs"
            role="listbox"
            aria-label="Sources"
            [attr.data-more]="more() ? '' : null"
            [attr.style]="'min-height: ' + (rows() * rowHeight + 4) + 'px'"
            (keydown)="onListKeyDown($event)"
          >
            @for (row of sourceRows(); track row.source.id) {
              <li
                [attr.data-id]="row.source.id"
                role="option"
                [attr.aria-selected]="open() === row.source.id"
                [attr.aria-label]="
                  row.source.title + ', ' + row.source.domain + ', ' + row.source.status
                "
                [attr.tabindex]="row.index === active() ? 0 : -1"
                class="ui-rshc__src"
                [attr.data-status]="row.source.status"
                [attr.data-open]="row.shown ? '' : null"
                (click)="toggleOpen(row.source.id)"
                (keydown)="onSourceKey($event, row.source.id)"
                (pointerenter)="hover.set(row.source.id)"
                (pointerleave)="onLeave(row.source.id)"
                (focus)="onSourceFocus(row.index, row.source.id)"
                (blur)="onSourceBlur($event, row.source.id)"
              >
                <dz-rshc-tile [source]="row.source" />
                <span class="ui-rshc__src-text">
                  <span class="ui-rshc__src-title" dir="auto">{{ row.source.title }}</span>
                  <span class="ui-rshc__src-domain" dir="auto">{{ row.source.domain }}</span>
                </span>
                <span class="ui-rshc__src-state" aria-hidden="true">
                  @if (row.source.status === "read") {
                    <dz-rshc-check />
                  } @else if (row.source.status === "reading" && status() === "running") {
                    <span class="ui-rshc__spin"></span>
                  } @else if (row.source.status === "skipped") {
                    Skipped
                  }
                </span>
                @if (row.shown) {
                  <span class="ui-rshc__pop">
                    <span class="ui-rshc__pop-head">
                      <dz-rshc-tile [source]="row.source" />
                      <span class="ui-rshc__pop-who">
                        <b dir="auto">{{ row.source.title }}</b>
                        <span dir="auto">{{ row.source.domain }}</span>
                      </span>
                    </span>
                    @if (row.source.quote) {
                      <span class="ui-rshc__quote">
                        @if (markText(row.source)) {
                          {{ quoteBefore(row.source) }}<mark>{{ markText(row.source) }}</mark
                          >{{ quoteAfter(row.source) }}
                        } @else {
                          {{ row.source.quote }}
                        }
                      </span>
                    }
                    <span class="ui-rshc__pop-foot">
                      @if (row.feeds.length) {
                        <span>Cited in</span>
                        @for (title of row.feeds; track title) {
                          <span class="ui-rshc__chip" dir="auto">{{ title }}</span>
                        }
                      } @else {
                        <span>{{ row.foot }}</span>
                      }
                    </span>
                  </span>
                }
              </li>
            }
          </ul>
        </div>
        <div class="ui-rshc__col ui-rshc__col--rep">
          <div class="ui-rshc__col-head">
            <span class="ui-rshc__doc">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path
                  d="M3.5 10C3.5 6.22876 3.5 4.34315 4.7448 3.17157C5.98959 2 7.99306 2 12 2H12.7727C16.0339 2 17.6645 2 18.7969 2.79784C19.1214 3.02643 19.4094 3.29752 19.6523 3.60289C20.5 4.66867 20.5 6.20336 20.5 9.27273V11.8182C20.5 14.7814 20.5 16.2629 20.0311 17.4462C19.2772 19.3486 17.6829 20.8491 15.6616 21.5586C14.4044 22 12.8302 22 9.68182 22C7.88275 22 6.98322 22 6.26478 21.7478C5.10979 21.3424 4.19875 20.4849 3.76796 19.3979C3.5 18.7217 3.5 17.8751 3.5 16.1818V10Z"
                />
                <path d="M8 7H16M8 11.5H16M8 16H12" />
              </svg>
              Report
            </span>
          </div>
          @if (sections().length === 0) {
            <p class="ui-rshc__empty">
              {{
                status() === "running" ? "The outline comes once it has searched" : "No sections"
              }}
            </p>
          }
          <ol class="ui-rshc__secs">
            @for (row of sectionRows(); track row.section.id) {
              <li
                [attr.data-sec]="row.section.id"
                class="ui-rshc__sec"
                [attr.data-status]="row.section.status"
                [attr.data-now]="row.section.status === 'writing' ? '' : null"
              >
                <span class="ui-rshc__sec-icon" aria-hidden="true">
                  @if (row.section.status === "done") {
                    <dz-rshc-check [size]="16" />
                  } @else if (row.section.status === "writing") {
                    <span class="ui-rshc__spin"></span>
                  } @else {
                    <span class="ui-rshc__dash"></span>
                  }
                </span>
                <span class="ui-rshc__sec-text">
                  <span class="ui-rshc__sec-title">
                    <span class="ui-rshc__sec-n">{{ row.index + 1 }}</span>
                    <span
                      dir="auto"
                      [attr.data-shine]="row.section.status === 'writing' ? '' : null"
                      >{{ row.section.title }}</span
                    >
                    @if (row.section.deeper) {
                      <span class="ui-rshc__tag">Deeper</span>
                    }
                    <span class="ui-rshc__words">{{ row.words }}</span>
                    @if (row.canDeeper) {
                      <button
                        type="button"
                        class="ui-rshc__deeper"
                        [attr.aria-label]="'Dig deeper into ' + row.section.title"
                        title="Dig deeper"
                        (click)="digDeeper(row.section.id)"
                      >
                        <svg
                          width="13"
                          height="13"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M17.5 17.5L22 22" />
                          <path
                            d="M20 11C20 6.02944 15.9706 2 11 2C6.02944 2 2 6.02944 2 11C2 15.9706 6.02944 20 11 20C15.9706 20 20 15.9706 20 11Z"
                          />
                          <path d="M11 7.5V14.5M7.5 11H14.5" />
                        </svg>
                      </button>
                    }
                  </span>
                  <span class="ui-rshc__sec-line">
                    <span class="ui-rshc__sec-sum" dir="auto">{{ row.summary }}</span>
                    @if (row.section.cites?.length) {
                      <span
                        class="ui-rshc__cites"
                        [attr.aria-label]="row.section.cites!.length + ' citations'"
                      >
                        @for (cited of row.cites; track cited.id) {
                          <span class="ui-rshc__cite">
                            <dz-rshc-tile [source]="cited" [small]="true" />
                          </span>
                        }
                        @if (row.more) {
                          <span class="ui-rshc__more">{{ "+" + row.more }}</span>
                        }
                      </span>
                    }
                  </span>
                </span>
              </li>
            }
          </ol>
        </div>
      </div>
      <footer class="ui-rshc__foot">
        <div class="ui-rshc__stats">
          <div class="ui-rshc__stat">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              class="ui-rshc__stat-icon"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="M8 12C8 18 12 22 12 22C12 22 16 18 16 12C16 6 12 2 12 2C12 2 8 6 8 12Z" />
              <path d="M21 15H3" />
              <path d="M21 9H3" />
            </svg>
            <span>Sources</span>
            <b
              >{{ read() }}<i> / {{ sourceTotal() }}</i></b
            >
          </div>
          <div class="ui-rshc__stat">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              class="ui-rshc__stat-icon"
            >
              <path
                d="M14 16C14 14.1144 14 13.1716 14.5858 12.5858C15.1716 12 16.1144 12 18 12C19.8856 12 20.8284 12 21.4142 12.5858C22 13.1716 22 14.1144 22 16C22 17.8856 22 18.8284 21.4142 19.4142C20.8284 20 19.8856 20 18 20C16.1144 20 15.1716 20 14.5858 19.4142C14 18.8284 14 17.8856 14 16Z"
              />
              <path d="M14 16V11.8626C14 8.19569 16.5157 5.08584 20 4" />
              <path
                d="M2 16C2 14.1144 2 13.1716 2.58579 12.5858C3.17157 12 4.11438 12 6 12C7.88562 12 8.82843 12 9.41421 12.5858C10 13.1716 10 14.1144 10 16C10 17.8856 10 18.8284 9.41421 19.4142C8.82843 20 7.88562 20 6 20C4.11438 20 3.17157 20 2.58579 19.4142C2 18.8284 2 17.8856 2 16Z"
              />
              <path d="M2 16V11.8626C2 8.19569 4.51571 5.08584 8 4" />
            </svg>
            <span>Citations</span>
            <b>{{ groupOf(citations()) }}</b>
          </div>
          <div class="ui-rshc__stat">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              class="ui-rshc__stat-icon"
            >
              <path d="M3 6H21" />
              <path d="M3 10H15" />
              <path d="M3 14H21" />
              <path d="M3 18H11" />
            </svg>
            <span>Words</span>
            <b>{{ compactOf(words()) }}</b>
          </div>
        </div>
        @if (status() === "done" && onOpen()) {
          <button
            type="button"
            class="ui-rshc__btn ui-rshc__btn--primary"
            style="color-scheme: light"
            (click)="openReport()"
          >
            Open report
          </button>
        } @else {
          <div
            class="ui-rshc__stat ui-rshc__stat--ring"
            [attr.aria-label]="written() + ' of ' + sections().length + ' sections written'"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              aria-hidden="true"
              class="ui-rshc__ring"
            >
              <circle cx="8" cy="8" r="6" />
              <circle
                cx="8"
                cy="8"
                r="6"
                [attr.pathLength]="100"
                data-fill=""
                [attr.style]="'stroke-dasharray: ' + percent() + ', 100'"
              />
            </svg>
            <b>{{ written() }}/{{ sections().length }}</b>
            <span>sections</span>
          </div>
        }
      </footer>
      <span class="ui-rshc__sr" aria-live="polite">{{ announcement() }}</span>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DeepResearchProgress {
  readonly question = input.required<string>();
  readonly sources = input.required<ResearchSource[]>();
  readonly sections = input.required<ResearchSection[]>();
  readonly agent = input<DeepResearchProgressProps["agent"]>();
  readonly elapsed = input(0);
  readonly status = input<"running" | "done" | "stopped">("running");
  readonly onStop = input<(() => void) | undefined>();
  readonly onDeeper = input<((sectionId: string) => void) | undefined>();
  readonly onOpen = input<(() => void) | undefined>();
  readonly rows = input(4);
  readonly className = input("");

  protected readonly rowHeight = ROW;
  protected readonly lightStyle = computed(
    () => `stroke-dasharray: ${LIGHT} ${Math.max(1, this.wires().length)}`,
  );

  protected readonly active = signal(0);
  protected readonly open = signal<string | null>(null);
  protected readonly hover = signal<string | null>(null);
  protected readonly more = signal(false);
  protected readonly wires = signal<Wires>(NO_WIRES);

  private readonly bodyRef = viewChild<ElementRef<HTMLElement>>("body");
  private readonly listRef = viewChild<ElementRef<HTMLUListElement>>("list");
  private readonly lightRef = viewChild<ElementRef<SVGPathElement>>("light");

  protected readonly rootClass = computed(() => cn("ui-rshc", this.className()));

  protected readonly reading = computed(() =>
    this.sources().find((entry) => entry.status === "reading"),
  );
  protected readonly read = computed(
    () => this.sources().filter((entry) => entry.status === "read").length,
  );
  protected readonly sourceTotal = computed(
    () => this.sources().filter((entry) => entry.status !== "skipped").length,
  );
  protected readonly citations = computed(() =>
    this.sections().reduce((total, section) => total + (section.cites?.length ?? 0), 0),
  );
  protected readonly words = computed(() =>
    this.sections().reduce((total, section) => total + (section.words ?? 0), 0),
  );
  protected readonly written = computed(
    () => this.sections().filter((section) => section.status === "done").length,
  );
  private readonly writing = computed(() =>
    this.sections().find((section) => section.status === "writing"),
  );
  protected readonly percent = computed(() =>
    this.sections().length ? Math.round((this.written() / this.sections().length) * 100) : 0,
  );

  protected readonly announcement = computed(() => {
    if (this.status() === "done") {
      return `Report ready – ${this.sections().length} sections, ${groupOf(this.words())} words, ${this.read()} sources`;
    }
    if (this.status() === "stopped") return "Research stopped";
    const writing = this.writing();
    if (writing) return `Writing ${writing.title}`;
    const reading = this.reading();
    return reading ? `Reading ${reading.title}` : "Searching";
  });

  protected readonly sourceRows = computed<SourceRow[]>(() => {
    const sections = this.sections();
    return this.sources().map((source, index) => {
      const feeds = (
        source.sections ??
        sections
          .filter((section) => section.cites?.includes(source.id))
          .map((section) => section.id)
      )
        .map((id) => sections.find((section) => section.id === id)?.title)
        .filter((title): title is string => title !== undefined);
      return {
        source,
        index,
        shown: this.hover() === source.id || this.open() === source.id,
        feeds,
        foot: drawerFootOf(source),
      };
    });
  });

  protected readonly sectionRows = computed<SectionRow[]>(() => {
    const sources = this.sources();
    return this.sections().map((section, index) => ({
      section,
      index,
      summary: summaryOf(section),
      cites: (section.cites ?? [])
        .slice(0, 3)
        .map((id) => sources.find((source) => source.id === id))
        .filter((source): source is ResearchSource => source !== undefined),
      more: Math.max(0, (section.cites?.length ?? 0) - 3),
      canDeeper:
        this.onDeeper() !== undefined &&
        this.status() === "running" &&
        section.status !== "done" &&
        !section.deeper,
      words: countOf(section.words ?? 0) ? `${compactOf(countOf(section.words ?? 0))} words` : "",
    }));
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    effect((onCleanup) => {
      const body = this.bodyRef()?.nativeElement;
      if (!body) return;
      const sources = this.sources();
      const sections = this.sections();
      const measure = (): void => {
        const width = Math.ceil(body.clientWidth);
        const height = Math.ceil(body.clientHeight);
        const stacked = getComputedStyle(body).getPropertyValue("--ui-rshc-stacked").trim() === "1";
        const source =
          sources.find((entry) => entry.status === "reading") ??
          [...sources].toReversed().find((entry) => entry.status === "read");
        const next: Wires = { ...NO_WIRES, width, height };
        if (!stacked && source && width > 0) {
          const feeds =
            source.sections ??
            sections
              .filter((section) => section.cites?.includes(source.id))
              .map((section) => section.id);
          const target =
            sections.find((section) => section.status !== "done" && feeds.includes(section.id)) ??
            sections.find((section) => section.status !== "done");
          const row = [...body.querySelectorAll<HTMLElement>(".ui-rshc__src")].find(
            (item) => item.dataset.id === source.id,
          );
          const section = target
            ? [...body.querySelectorAll<HTMLElement>(".ui-rshc__sec")].find(
                (item) => item.dataset.sec === target.id,
              )
            : undefined;
          if (row && section) {
            const box = body.getBoundingClientRect();
            const from = row.getBoundingClientRect();
            const to = section.getBoundingClientRect();
            const x0 = Number((from.right - box.left + 4).toFixed(2));
            const y0 = Number((from.top + from.height / 2 - box.top).toFixed(2));
            const x1 = Number((to.left - box.left - 6).toFixed(2));
            const y1 = Number((to.top + to.height / 2 - box.top).toFixed(2));
            if (x1 - x0 > 8 && from.height > 0) {
              const d = wirePath(x0, y0, x1, y1);
              next.d = d;
              next.length = pathLength(d);
              next.x0 = x0;
              next.y0 = y0;
              next.x1 = x1;
              next.y1 = y1;
            }
          }
        }
        this.wires.update((current) =>
          current.d === next.d &&
          current.length === next.length &&
          current.width === next.width &&
          current.height === next.height
            ? current
            : next,
        );
      };
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(body);
      const frame = requestAnimationFrame(measure);
      onCleanup(() => {
        observer.disconnect();
        cancelAnimationFrame(frame);
      });
    });

    effect((onCleanup) => {
      const path = this.lightRef()?.nativeElement;
      const wires = this.wires();
      if (!path || !wires.length || this.status() !== "running") return;
      if (typeof path.animate !== "function") return;
      if (
        typeof matchMedia === "function" &&
        matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        return;
      }
      const animation = path.animate(
        [{ strokeDashoffset: "0" }, { strokeDashoffset: `${-(wires.length + LIGHT)}` }],
        {
          duration: Math.max(1200, (wires.length + LIGHT) * 9),
          iterations: Infinity,
          easing: "linear",
        },
      );
      onCleanup(() => animation.cancel());
    });

    effect(() => {
      const list = this.listRef()?.nativeElement;
      const readingId = this.reading()?.id;
      if (!list || !readingId) return;
      const row = [...list.querySelectorAll<HTMLElement>(".ui-rshc__src")].find(
        (item) => item.dataset.id === readingId,
      );
      row?.scrollIntoView?.({ block: "nearest" });
    });

    afterNextRender(() => {
      const list = this.listRef()?.nativeElement;
      if (!list) return;
      const check = (): void =>
        this.more.set(
          list.scrollHeight - list.clientHeight - list.scrollTop > 1 && list.clientHeight > 0,
        );
      check();
      const observer = new ResizeObserver(check);
      observer.observe(list);
      list.addEventListener("scroll", check, { passive: true });
      destroyRef.onDestroy(() => {
        observer.disconnect();
        list.removeEventListener("scroll", check);
      });
    });
  }

  protected clockOf(seconds: number): string {
    return clockOf(seconds);
  }

  protected stop(): void {
    this.onStop()?.();
  }

  protected digDeeper(sectionId: string): void {
    this.onDeeper()?.(sectionId);
  }

  protected openReport(): void {
    this.onOpen()?.();
  }

  protected groupOf(value: number): string {
    return groupOf(value);
  }

  protected compactOf(value: number): string {
    return compactOf(value);
  }

  protected quoteBefore(source: ResearchSource): string {
    const mark = source.mark;
    const at = mark && source.quote ? source.quote.indexOf(mark) : -1;
    return at >= 0 && source.quote ? source.quote.slice(0, at) : (source.quote ?? "");
  }

  protected markText(source: ResearchSource): string {
    const mark = source.mark;
    const at = mark && source.quote ? source.quote.indexOf(mark) : -1;
    return at >= 0 ? (mark ?? "") : "";
  }

  protected quoteAfter(source: ResearchSource): string {
    const mark = source.mark;
    const at = mark && source.quote ? source.quote.indexOf(mark) : -1;
    return at >= 0 && mark && source.quote ? source.quote.slice(at + mark.length) : "";
  }

  protected toggleOpen(id: string): void {
    this.open.update((current) => (current === id ? null : id));
  }

  protected onLeave(id: string): void {
    this.hover.update((current) => (current === id ? null : current));
  }

  protected onSourceFocus(index: number, id: string): void {
    this.active.set(index);
    this.hover.set(id);
  }

  protected onSourceBlur(event: FocusEvent, id: string): void {
    const current = event.currentTarget as HTMLElement;
    if (!current.contains(event.relatedTarget as Node | null)) {
      this.hover.update((value) => (value === id ? null : value));
    }
  }

  protected onSourceKey(event: KeyboardEvent, id: string): void {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    this.toggleOpen(id);
  }

  private moveTo(index: number): void {
    const count = this.sources().length;
    if (!count) return;
    const next = Math.min(count - 1, Math.max(0, index));
    this.active.set(next);
    const list = this.listRef()?.nativeElement;
    list?.querySelectorAll<HTMLElement>(".ui-rshc__src")[next]?.focus();
  }

  protected onListKeyDown(event: KeyboardEvent): void {
    if (event.defaultPrevented) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      this.moveTo(this.active() + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      this.moveTo(this.active() - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      this.moveTo(0);
    } else if (event.key === "End") {
      event.preventDefault();
      this.moveTo(this.sources().length - 1);
    } else if (event.key === "Escape") {
      this.open.set(null);
      this.hover.set(null);
    } else if (event.key === "Enter" || event.key === " ") {
      const entry = this.sources()[this.active()];
      if (!entry) return;
      event.preventDefault();
      this.toggleOpen(entry.id);
    }
  }
}
