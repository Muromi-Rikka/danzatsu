import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  TemplateRef,
  afterRenderEffect,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
  viewChildren,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/voice-session/voice-session.css";

export type VoiceStatus = "connecting" | "listening" | "thinking" | "speaking" | "ended";
export type VoiceSpeaker = "person" | "agent";
export type VoiceTone = "blue" | "green" | "red";

export interface VoiceTurn {
  id: string;
  speaker: VoiceSpeaker;
  text: string;
  spoken?: number;
  interrupted?: boolean;
  responseMs?: number;
  latency?: VoiceLatencyPart[];
}

export interface VoiceSettingsItem {
  id: string;
  label: string;
  icon?: TemplateRef<unknown>;
  checked?: boolean;
  onSelect?: () => void;
}

export interface VoiceSettingsSection {
  title?: string;
  items: VoiceSettingsItem[];
}

export interface VoiceLatencyPart {
  id: string;
  label: string;
  ms: number;
  icon?: TemplateRef<unknown>;
}

export interface VoiceSessionProps {
  agent: { id: string; name: string; color?: string };
  title?: string;
  subtitle?: string;
  personName?: string;
  personAvatar?: string;
  status: VoiceStatus;
  turns: VoiceTurn[];
  levels?: { person?: number; agent?: number };
  initialLevels?: { person?: number; agent?: number }[];
  startedAt?: number;
  budgetMs?: number;
  paused?: boolean;
  onPauseChange?: (paused: boolean) => void;
  onBargeIn?: () => void;
  settings?: VoiceSettingsSection[];
  showTranscript?: boolean;
  className?: string;
}

const STATUS_WORD: Record<VoiceStatus, string> = {
  connecting: "Connecting",
  listening: "Listening",
  thinking: "Thinking",
  speaking: "Speaking",
  ended: "Ended",
};

const STATUS_TONE: Record<VoiceStatus, VoiceTone | undefined> = {
  connecting: undefined,
  listening: "green",
  thinking: "blue",
  speaking: "blue",
  ended: "red",
};

const LANES = 2;
const LANE_BAND = 30;
const LANE_GAP = 24;
const LANE_NAME_H = 16;
const TRACK_H = LANES * LANE_BAND + (LANES - 1) * LANE_GAP;
const BARS = 24;
const SAMPLE_MS = 90;
const BAR_W = 3;
const BAR_GAP = 2;
const COLORS = 5;

const laneTop = (index: number): number =>
  index * (LANE_BAND + LANE_GAP) + (LANE_BAND - LANE_NAME_H) / 2;
const laneCenter = (index: number): number => index * (LANE_BAND + LANE_GAP) + LANE_BAND / 2;

const pad2 = (value: number): string => String(value).padStart(2, "0");
const round4 = (value: number): number => Math.round(value * 10_000) / 10_000;

function median(values: number[]): number | undefined {
  if (values.length === 0) return undefined;
  const sorted = [...values].toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round(((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2)
    : (sorted[middle] ?? 0);
}

function pixelBits(id: string): boolean[] {
  let hash = 2_166_136_261;
  for (const char of id) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16_777_619);
  }
  return Array.from({ length: 9 }, (_, index) => ((hash >>> index) & 1) === 1 || index === 4);
}

const PIXELS = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((index) => ({
  key: `${index % 3}:${Math.floor(index / 3)}`,
  delay: (Math.floor(index / 3) + (index % 3)) * 120,
}));

function measuredOf(turn: VoiceTurn | undefined): number | undefined {
  if (!turn) return undefined;
  if (
    typeof turn.responseMs === "number" &&
    Number.isFinite(turn.responseMs) &&
    turn.responseMs >= 0
  ) {
    return turn.responseMs;
  }
  return turn.latency && turn.latency.length > 0
    ? turn.latency.reduce((sum, part) => sum + part.ms, 0)
    : undefined;
}

interface LevelSample {
  person?: number;
  agent?: number;
}

const GEAR_PATHS = [
  "M3 7h3m0 0a2 2 0 1 0 4 0 2 2 0 0 0-4 0m4 0h11",
  "M3 17h11m0 0a2 2 0 1 0 4 0 2 2 0 0 0-4 0m4 0h3",
];
const CHECK_PATH = "M5 12.5l4.5 4.5L19 7.5";
const CLOCK_PATHS = ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M12 7.5V12l3 2"];
const TURNS_PATHS = [
  "M8 9h8M8 13h5",
  "M12 20.5c4.7 0 8.5-3.6 8.5-8s-3.8-8-8.5-8-8.5 3.6-8.5 8c0 1.6.5 3.1 1.3 4.3L4 20l3.9-.9a8.9 8.9 0 0 0 4.1 1.4z",
];
const GAUGE_PATHS = [
  "M3.5 15a8.5 8.5 0 1 1 17 0",
  "M12 15l3.5-4.5",
  "M12 16a1 1 0 1 0 0-2 1 1 0 0 0 0 2z",
];
const PAUSE_PATHS = [
  "M6 5.5A1.5 1.5 0 0 1 7.5 4h1A1.5 1.5 0 0 1 10 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-1A1.5 1.5 0 0 1 6 18.5z",
  "M14 5.5A1.5 1.5 0 0 1 15.5 4h1A1.5 1.5 0 0 1 18 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-1a1.5 1.5 0 0 1-1.5-1.5z",
];
const MIC_PATHS = [
  "M7 6.5a4.5 4.5 0 0 1 9 0v5a4.5 4.5 0 0 1-9 0z",
  "M11.5 19h-.42C7.57 19 4.58 16.46 4 13m7.5 6h.42c3.51 0 6.5-2.54 7.08-6m-7.5 6v3",
];

const MENU_SEQ = { value: 0 };

@Component({
  selector: "dz-vsnc-mark",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <span class="ui-vsnc__mark" aria-hidden="true" [attr.data-busy]="busy() ? '' : null">
      @for (pixel of pixels; track pixel.key; let index = $index) {
        <i
          [attr.data-on]="bits()[index] ? '' : null"
          [attr.style]="'animation-delay: ' + pixel.delay + 'ms'"
        ></i>
      }
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class VoiceMark {
  readonly id = input.required<string>();
  readonly busy = input(false);
  protected readonly pixels = PIXELS;
  protected readonly bits = computed(() => pixelBits(this.id()));
}

@Component({
  selector: "dz-vsnc-avatar",
  styles: [":where(:host) { display: contents; }"],
  template: `
    @if (src()) {
      <img class="ui-vsnc__avatar" alt="" [attr.src]="src()" />
    } @else {
      <span class="ui-vsnc__avatar" aria-hidden="true">{{ name().slice(0, 1).toUpperCase() }}</span>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class VoiceAvatar {
  readonly src = input<string>();
  readonly name = input.required<string>();
}

interface WordPart {
  key: string;
  text: string;
  said: boolean;
}

interface TurnRow {
  turn: VoiceTurn;
  person: boolean;
  words: WordPart[];
  interrupted: boolean;
}

interface PausePart {
  id: string;
  label: string;
  ms: number;
  pct: number;
  color: string;
  icon?: TemplateRef<unknown>;
}

interface MenuSection {
  title?: string;
  index: number;
  items: { item: VoiceSettingsItem; index: number; checked: boolean | undefined }[];
}

@Component({
  selector: "dz-voice-session",
  imports: [VoiceMark, VoiceAvatar, NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <section
      #section
      [attr.class]="rootClass()"
      [attr.data-status]="status()"
      [attr.data-resizing]="resizing() ? '' : null"
      [attr.aria-label]="'Voice call with ' + face()"
    >
      <div #body class="ui-vsnc__body">
        <header class="ui-vsnc__head">
          <dz-vsnc-mark [id]="agent().id" [busy]="liveSpeaking()" />
          <h3 class="ui-vsnc__title" dir="auto">{{ face() }}</h3>
          @if (subtitle()) {
            <span class="ui-vsnc__sub" dir="auto">{{ subtitle() }}</span>
          }
          <span class="ui-vsnc__settings" (keydown)="onMenuKey($event)">
            <button
              #icon
              type="button"
              class="ui-vsnc__icon"
              aria-label="Call settings"
              aria-haspopup="menu"
              [attr.aria-expanded]="open()"
              [attr.aria-controls]="menuId"
              [attr.data-on]="open() ? '' : null"
              (click)="open.set(!open())"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path [attr.d]="gearPaths[0]" />
                <path [attr.d]="gearPaths[1]" />
              </svg>
            </button>
            <div
              class="ui-vsnc__menu"
              [attr.id]="menuId"
              role="menu"
              aria-label="Call settings"
              [attr.hidden]="open() ? null : ''"
            >
              @for (section of menuSections(); track section.index) {
                <div class="ui-vsnc__menu-section" role="group" [attr.aria-label]="section.title">
                  @if (section.title) {
                    <div class="ui-vsnc__menu-title" aria-hidden="true">{{ section.title }}</div>
                  }
                  @for (entry of section.items; track entry.item.id) {
                    <button
                      #item
                      type="button"
                      data-item=""
                      class="ui-vsnc__menu-item"
                      [attr.role]="entry.checked === undefined ? 'menuitem' : 'menuitemcheckbox'"
                      [attr.aria-checked]="entry.checked === undefined ? null : entry.checked"
                      tabindex="-1"
                      (click)="choose(entry.item, entry.checked)"
                    >
                      <span class="ui-vsnc__menu-icon" aria-hidden="true">
                        @if (entry.item.icon) {
                          <ng-container [ngTemplateOutlet]="entry.item.icon" />
                        }
                      </span>
                      <span class="ui-vsnc__menu-label" dir="auto">{{ entry.item.label }}</span>
                      @if (entry.checked !== undefined) {
                        <span
                          class="ui-vsnc__menu-check"
                          [attr.data-on]="entry.checked ? 'true' : null"
                          aria-hidden="true"
                        >
                          <svg
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path [attr.d]="checkPath" />
                          </svg>
                        </span>
                      }
                    </button>
                  }
                </div>
              }
            </div>
          </span>
        </header>

        <div class="ui-vsnc__panel">
          <div class="ui-vsnc__row">
            <b class="ui-vsnc__turn">{{ turnCount() ? "Turn " + turnCount() : "Waiting" }}</b>
            <span class="ui-vsnc__badge" [attr.data-tone]="tone()" role="status">
              {{ still() ? "Paused" : statusWord() }}
            </span>
          </div>
          <div class="ui-vsnc__words">
            @if (turnRows().length === 0) {
              <p class="ui-vsnc__hint">{{ statusWord() + "…" }}</p>
            }
            @for (row of turnRows(); track row.turn.id) {
              <p class="ui-vsnc__line" [attr.data-speaker]="row.turn.speaker">
                <span class="ui-vsnc__speaker" dir="auto">
                  @if (row.person) {
                    <dz-vsnc-avatar [src]="personAvatar()" [name]="personName()" />
                  } @else {
                    <dz-vsnc-mark [id]="agent().id" [busy]="liveSpeaking()" />
                  }
                  <span>{{ row.person ? personName() : agent().name }}</span>
                </span>
                <span class="ui-vsnc__text" dir="auto">
                  <span>
                    @for (word of row.words; track word.key) {
                      <span class="ui-vsnc__w" [attr.data-said]="word.said ? 'true' : null">{{
                        word.text
                      }}</span>
                    }
                    @if (row.interrupted) {
                      <span class="ui-vsnc__cut">interrupted</span>
                    }
                  </span>
                </span>
              </p>
            }
          </div>
          <div class="ui-vsnc__lanes">
            <span class="ui-vsnc__lane-name" dir="auto" [attr.style]="'top: ' + laneTop(0) + 'px'">
              <dz-vsnc-avatar [src]="personAvatar()" [name]="personName()" />
              <span>{{ personName() }}</span>
            </span>
            <span class="ui-vsnc__lane-name" dir="auto" [attr.style]="'top: ' + laneTop(1) + 'px'">
              <dz-vsnc-mark [id]="agent().id" [busy]="liveSpeaking()" />
              <span>{{ agent().name }}</span>
            </span>
            @if (pauseMs() !== undefined || pauseLive()) {
              <div
                class="ui-vsnc__pause"
                [attr.data-live]="pauseLive() ? '' : null"
                [attr.data-slow]="pauseSlow() ? '' : null"
                [attr.style]="
                  'top: 32px; width: ' +
                  (pauseLive() ? round4((liveMs() / scale()) * 100) : pauseWidth()) +
                  '%'
                "
              >
                <button
                  type="button"
                  class="ui-vsnc__pause-label"
                  [attr.aria-label]="pauseLabel()"
                  [disabled]="pauseLive()"
                >
                  <b>{{ numberLabel() + " ms" }}</b>
                  <span class="ui-vsnc__tag" aria-hidden="true">
                    <span class="ui-vsnc__tag-head">
                      <b>{{ numberLabel() + " ms" }}</b>
                      @if (delta() !== undefined) {
                        <span>{{
                          Math.abs(delta()!) + " ms " + (delta()! >= 0 ? "under" : "over")
                        }}</span>
                      }
                    </span>
                    @if (pauseParts().length) {
                      <span class="ui-vsnc__parts">
                        @for (part of pauseParts(); track part.id) {
                          <span class="ui-vsnc__part">
                            <i [attr.style]="'background: ' + part.color"></i>
                            <span class="ui-vsnc__part-label">{{ part.label }}</span>
                            <span class="ui-vsnc__part-pct">{{ part.pct + "%" }}</span>
                          </span>
                        }
                      </span>
                    }
                  </span>
                </button>
              </div>
            }
            <div class="ui-vsnc__track" [attr.style]="'height: ' + trackHeight + 'px'">
              <canvas #canvas class="ui-vsnc__canvas" aria-hidden="true"></canvas>
            </div>
          </div>
        </div>

        <div class="ui-vsnc__panel">
          <div class="ui-vsnc__big-row">
            <span class="ui-vsnc__big">
              <b>{{ Math.round(measured() ?? 0) }}</b>
              <span>ms</span>
              <span class="ui-vsnc__big-label">voice to voice</span>
            </span>
            @if (delta() !== undefined && delta() !== 0) {
              <span class="ui-vsnc__badge" [attr.data-tone]="delta()! > 0 ? 'green' : 'red'">
                {{ Math.abs(delta()!) + " ms " + (delta()! > 0 ? "under" : "over") }}
              </span>
            }
          </div>
          <div
            class="ui-vsnc__bar"
            role="img"
            [attr.aria-label]="barLabel()"
            [attr.data-waiting]="measured() === undefined ? '' : null"
          >
            @for (part of pauseParts(); track part.id) {
              <span
                class="ui-vsnc__seg"
                [attr.data-dim]="hot() !== null && hot() !== part.id ? '' : null"
                [attr.style]="
                  'width: calc(' +
                  part.width +
                  '% - ' +
                  gapShare() +
                  'px); background: ' +
                  part.color
                "
              ></span>
            }
            @if (pauseParts().length) {
              <i class="ui-vsnc__budget" [attr.style]="'left: ' + budgetLeft() + '%'"></i>
            }
          </div>
          @if (pauseParts().length) {
            <dl class="ui-vsnc__legend" [attr.data-waiting]="measured() === undefined ? '' : null">
              @for (part of pauseParts(); track part.id) {
                <div
                  class="ui-vsnc__legend-item"
                  tabindex="0"
                  [attr.aria-label]="
                    part.label + ': ' + Math.round(part.ms) + ' ms, ' + part.pct + '% of the wait'
                  "
                  [attr.data-hot]="hot() === part.id ? '' : null"
                  [attr.data-dim]="hot() !== null && hot() !== part.id ? '' : null"
                  [attr.style]="'--ui-vsnc-c: ' + part.color"
                  (mouseenter)="hot.set(part.id)"
                  (mouseleave)="hot.set(null)"
                  (focus)="hot.set(part.id)"
                  (blur)="hot.set(null)"
                >
                  <dt dir="auto">
                    @if (part.icon) {
                      <span class="ui-vsnc__legend-icon" aria-hidden="true">
                        <ng-container [ngTemplateOutlet]="part.icon" />
                      </span>
                    } @else {
                      <span class="ui-vsnc__swatch" aria-hidden="true"></span>
                    }
                    <span class="ui-vsnc__legend-label">{{ part.label }}</span>
                  </dt>
                  <dd>{{ Math.round(part.ms) + " ms" }}</dd>
                </div>
              }
            </dl>
          } @else {
            <p class="ui-vsnc__legend-wait" aria-hidden="true"></p>
          }
        </div>

        <p class="ui-vsnc__sr" aria-live="polite">{{ srText() }}</p>

        <footer class="ui-vsnc__foot">
          <span class="ui-vsnc__stats">
            <span class="ui-vsnc__stat" title="Call time">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path [attr.d]="clockPaths[0]" />
                <path [attr.d]="clockPaths[1]" />
              </svg>
              {{ callClock() }}
            </span>
            <span class="ui-vsnc__stat">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path [attr.d]="turnsPaths[0]" />
                <path [attr.d]="turnsPaths[1]" />
              </svg>
              {{ turnCount() + " " + (turnCount() === 1 ? "turn" : "turns") }}
            </span>
            @if (p50() !== undefined) {
              <span class="ui-vsnc__stat" title="Median voice to voice">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path [attr.d]="gaugePaths[0]" />
                  <path [attr.d]="gaugePaths[1]" />
                  <path [attr.d]="gaugePaths[2]" />
                </svg>
                {{ "P50 " + p50() + " ms" }}
              </span>
            }
          </span>
          <span class="ui-vsnc__actions">
            <button
              type="button"
              class="ui-vsnc__btn"
              [attr.aria-pressed]="still()"
              (click)="togglePause()"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path [attr.d]="pausePaths[0]" />
                <path [attr.d]="pausePaths[1]" />
              </svg>
              {{ still() ? "Resume" : "Pause" }}
            </button>
            <button
              type="button"
              class="ui-vsnc__btn ui-vsnc__btn--main"
              [disabled]="status() === 'ended' || onBargeIn() === undefined"
              (click)="bargeIn()"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path [attr.d]="micPaths[0]" />
                <path [attr.d]="micPaths[1]" />
              </svg>
              Barge in
            </button>
          </span>
        </footer>
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VoiceSession {
  readonly agent = input.required<{ id: string; name: string; color?: string }>();
  readonly title = input<string>();
  readonly subtitle = input<string>();
  readonly personName = input("You");
  readonly personAvatar = input<string>();
  readonly status = input.required<VoiceStatus>();
  readonly turns = input.required<VoiceTurn[]>();
  readonly levels = input<{ person?: number; agent?: number }>();
  readonly initialLevels = input<{ person?: number; agent?: number }[]>();
  readonly startedAt = input<number>();
  readonly budgetMs = input(800);
  readonly paused = input<boolean>();
  readonly onPauseChange = output<boolean>();
  readonly onBargeIn = input<(() => void) | undefined>();
  readonly settings = input<VoiceSettingsSection[]>();
  readonly showTranscript = input(true);
  readonly className = input("");

  protected readonly menuId = `dz-vsnc-menu-${(MENU_SEQ.value += 1)}`;
  protected readonly gearPaths = GEAR_PATHS;
  protected readonly checkPath = CHECK_PATH;
  protected readonly clockPaths = CLOCK_PATHS;
  protected readonly turnsPaths = TURNS_PATHS;
  protected readonly gaugePaths = GAUGE_PATHS;
  protected readonly pausePaths = PAUSE_PATHS;
  protected readonly micPaths = MIC_PATHS;
  protected readonly trackHeight = TRACK_H;

  protected readonly ownPaused = signal(false);
  protected readonly still = computed(() => this.paused() ?? this.ownPaused());
  protected readonly open = signal(false);
  protected readonly picked = signal<Record<string, boolean>>({});
  protected readonly hot = signal<string | null>(null);
  protected readonly resizing = signal(false);
  protected readonly samples = signal<LevelSample[]>([]);
  protected readonly pauseAccount = signal<{ total: number; since: number | undefined }>({
    total: 0,
    since: undefined,
  });

  private lastHeight: number | undefined;
  private resizeTimer: number | undefined;
  private seeded = false;

  private readonly sectionRef = viewChild<ElementRef<HTMLElement>>("section");
  private readonly bodyRef = viewChild<ElementRef<HTMLElement>>("body");
  private readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>("canvas");
  private readonly iconRef = viewChild<ElementRef<HTMLButtonElement>>("icon");
  private readonly itemRefs = viewChildren<ElementRef<HTMLButtonElement>>("item");

  protected readonly rootClass = computed(() => cn("ui-vsnc", this.className()));
  protected readonly face = computed(() => this.title() ?? this.agent().name);
  protected readonly statusWord = computed(() => STATUS_WORD[this.status()]);
  protected readonly tone = computed(() => STATUS_TONE[this.status()]);
  protected readonly liveSpeaking = computed(
    () => this.status() === "speaking" || this.status() === "thinking",
  );

  protected readonly sections = computed(() => this.settings() ?? []);
  protected readonly menuSections = computed<MenuSection[]>(() => {
    const picked = this.picked();
    let total = 0;
    return this.sections().map((section, index) => {
      const start = total;
      total += section.items.length;
      return {
        title: section.title,
        index,
        items: section.items.map((item, position) => ({
          item,
          index: start + position,
          checked: item.checked === undefined ? undefined : (picked[item.id] ?? item.checked),
        })),
      };
    });
  });

  protected readonly clock = useNow(
    () => !this.still() && this.status() !== "ended",
    () => undefined,
  );

  protected readonly elapsed = computed(() => {
    const startedAt = this.startedAt();
    if (startedAt === undefined) return 0;
    const account = this.pauseAccount();
    const clock = this.clock();
    return Math.max(
      0,
      clock -
        startedAt -
        account.total -
        (account.since === undefined ? 0 : Math.max(0, clock - account.since)),
    );
  });
  protected readonly callClock = computed(
    () =>
      `${pad2(Math.floor(this.elapsed() / 60_000))}:${pad2(Math.floor(this.elapsed() / 1000) % 60)}`,
  );

  private readonly agentTurns = computed(() =>
    this.turns().filter((turn) => turn.speaker === "agent"),
  );
  private readonly lastAgent = computed(() => this.agentTurns().at(-1));
  protected readonly turnCount = computed(
    () => this.turns().filter((turn) => turn.speaker === "person").length,
  );
  protected readonly p50 = computed(() =>
    median(
      this.agentTurns()
        .map((turn) => measuredOf(turn))
        .filter((value): value is number => value !== undefined),
    ),
  );

  protected readonly pauseParts = computed<PausePart[]>(() => {
    const parts = this.lastAgent()?.latency ?? [];
    const total = this.totalForPct();
    return parts.map((part, index) => ({
      id: part.id,
      label: part.label,
      ms: part.ms,
      pct: Math.round((part.ms / total) * 100),
      color: `var(--ui-vsnc-p${String((index % COLORS) + 1)})`,
      icon: part.icon,
      width: round4((part.ms / this.scale()) * 100),
    }));
  });
  private readonly partsList = computed(() => this.lastAgent()?.latency ?? []);
  private readonly partsTotal = computed(() =>
    this.partsList().reduce((sum, part) => sum + part.ms, 0),
  );
  protected readonly measured = computed(
    () => measuredOf(this.lastAgent()) ?? (this.partsTotal() || undefined),
  );
  private readonly totalForPct = computed(() => this.measured() ?? (this.partsTotal() || 1));
  protected readonly scale = computed(() =>
    Math.max(this.budgetMs() * 1.25, this.measured() ?? 0, 1),
  );
  protected readonly budgetLeft = computed(() =>
    round4(Math.min(100, (this.budgetMs() / this.scale()) * 100)),
  );
  protected readonly gapShare = computed(() =>
    round4(
      this.partsList().length > 1
        ? (BAR_GAP * (this.partsList().length - 1)) / this.partsList().length
        : 0,
    ),
  );
  protected readonly delta = computed(() =>
    this.measured() === undefined ? undefined : Math.round(this.budgetMs() - this.measured()!),
  );
  protected readonly barLabel = computed(() => {
    const measured = this.measured();
    const parts = this.partsList();
    if (measured === undefined || parts.length === 0) {
      return "Voice to voice latency not measured yet";
    }
    return `${Math.round(measured)} ms of a ${Math.round(this.budgetMs())} ms budget: ${parts
      .map((part) => `${part.label} ${Math.round(part.ms)} ms`)
      .join(", ")}`;
  });

  protected readonly pauseMs = computed(() => this.measured());
  protected readonly pauseLive = computed(
    () => this.pauseMs() === undefined && this.status() === "thinking",
  );
  protected readonly liveMs = computed(() =>
    Math.min(this.budgetMs() * 1.25, Math.max(0, this.elapsed()) || 0),
  );
  protected readonly pauseWidth = computed(() =>
    this.pauseMs() !== undefined ? round4((this.pauseMs()! / this.scale()) * 100) : 0,
  );
  protected readonly pauseSlow = computed(
    () => this.pauseMs() !== undefined && this.pauseMs()! > this.budgetMs(),
  );
  protected readonly numberLabel = computed(() =>
    String(Math.round(this.pauseLive() ? this.liveMs() : (this.pauseMs() ?? 0))),
  );
  protected readonly pauseLabel = computed(() => {
    const parts = this.partsList();
    return `Pause ${Math.round(this.pauseLive() ? this.liveMs() : (this.pauseMs() ?? 0))} ms${
      parts.length
        ? `: ${parts.map((part) => `${part.label} ${Math.round(part.ms)} ms`).join(", ")}`
        : ""
    }`;
  });

  protected readonly turnRows = computed<TurnRow[]>(() => {
    const turnList = this.turns();
    const lastPersonIndex = turnList.map((turn) => turn.speaker).lastIndexOf("person");
    const shown = !this.showTranscript()
      ? []
      : lastPersonIndex === -1
        ? turnList.slice(-1)
        : turnList.slice(lastPersonIndex, lastPersonIndex + 2);
    return shown.map((turn) => {
      const person = turn.speaker === "person";
      const words = turn.text.trim().split(/\s+/).filter(Boolean);
      const saidChars = typeof turn.spoken === "number" ? turn.spoken : Number.POSITIVE_INFINITY;
      const starts: number[] = [];
      let at = 0;
      for (const word of words) {
        starts.push(at);
        at += word.length + 1;
      }
      return {
        turn,
        person,
        interrupted: turn.interrupted === true,
        words: words.map((word, index) => ({
          key: `${turn.id}-${String(index)}`,
          text: index < words.length - 1 ? `${word} ` : word,
          said: turn.interrupted === true || (starts[index] ?? 0) < saidChars,
        })),
      };
    });
  });

  protected readonly latest = computed(() => this.turns().at(-1));
  protected readonly srText = computed(() => {
    const latest = this.latest();
    return latest
      ? `${latest.speaker === "person" ? this.personName() : this.agent().name}: ${latest.text}`
      : "";
  });

  constructor() {
    const destroyRef = inject(DestroyRef);

    /* Bindings land during the first render, so measure only once a render has finished. */
    afterRenderEffect(() => {
      this.measure();
      this.drawWave();
    });

    afterNextRender(() => {
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(() => {
        this.measure();
        this.drawWave();
      });
      const body = this.bodyRef()?.nativeElement;
      if (body) observer.observe(body);
      const canvas = this.canvasRef()?.nativeElement;
      if (canvas) observer.observe(canvas);
      destroyRef.onDestroy(() => observer.disconnect());
    });

    effect(() => {
      if (this.seeded) return;
      this.seeded = true;
      const initial = this.initialLevels();
      if (initial) this.samples.set(initial.slice(-BARS));
    });

    effect((onCleanup) => {
      if (this.still() || this.status() === "ended") return;
      const id = setInterval(() => {
        const current = this.levels();
        this.samples.update((previous) =>
          [...previous, { person: current?.person ?? 0, agent: current?.agent ?? 0 }].slice(-BARS),
        );
      }, SAMPLE_MS);
      onCleanup(() => clearInterval(id));
    });

    effect((onCleanup) => {
      const still = this.still();
      const clock = this.clock();
      const account = this.pauseAccount();
      if (still && account.since === undefined) {
        this.pauseAccount.set({ total: account.total, since: clock });
      } else if (!still && account.since !== undefined) {
        this.pauseAccount.set({
          total: account.total + Math.max(0, clock - account.since),
          since: undefined,
        });
      }
      onCleanup(() => undefined);
    });

    effect(() => {
      this.samples();
      this.drawWave();
    });

    afterRenderEffect(() => {
      if (!this.open()) return;
      this.itemRefs()[0]?.nativeElement.focus();
    });

    destroyRef.onDestroy(() => {
      window.clearTimeout(this.resizeTimer);
    });
  }

  private measure(): void {
    const body = this.bodyRef()?.nativeElement;
    const section = this.sectionRef()?.nativeElement;
    if (!body || !section) return;
    const next = Math.ceil(body.getBoundingClientRect().height);
    if (next <= 0) return;
    const before = this.lastHeight;
    this.lastHeight = next;
    if (before !== undefined && Math.abs(before - next) > 0.5) {
      this.resizing.set(true);
      window.clearTimeout(this.resizeTimer);
      this.resizeTimer = window.setTimeout(() => this.resizing.set(false), 360);
    }
    /* Straight on the element: a template binding lands a render later, so the card would
       transition from a height it has already outgrown. */
    section.style.height = `${next}px`;
  }

  private drawWave(): void {
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas) return;
    const width = canvas.clientWidth;
    const heightPx = canvas.clientHeight;
    if (!width || !heightPx) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      ctx = null;
    }
    if (!ctx) return;
    const samples = this.samples();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(heightPx * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, heightPx);
    const style = getComputedStyle(canvas);
    const ink = [
      style.getPropertyValue("--ui-vsnc-person").trim() || "#000",
      style.getPropertyValue("--ui-vsnc-agent").trim() || "#0060e2",
    ];
    const count = Math.max(1, Math.floor((width + BAR_GAP) / (BAR_W + BAR_GAP)));
    const visible = samples.slice(-count);
    for (let lane = 0; lane < LANES; lane += 1) {
      const center = laneCenter(lane);
      ctx.fillStyle = ink[lane] ?? "#000";
      for (let index = 0; index < count; index += 1) {
        const sample = visible[visible.length - count + index];
        const level = sample ? ((lane === 0 ? sample.person : sample.agent) ?? 0) : 0;
        const half = Math.max(1.5, Math.min(LANE_BAND / 2, level * (LANE_BAND / 2)));
        const x = width - (count - index) * (BAR_W + BAR_GAP) + BAR_GAP;
        const r = Math.min(1.5, BAR_W / 2, (half * 2) / 2);
        ctx.beginPath();
        ctx.moveTo(x + r, center - half);
        ctx.lineTo(x + BAR_W - r, center - half);
        ctx.arcTo(x + BAR_W, center - half, x + BAR_W, center - half + r, r);
        ctx.lineTo(x + BAR_W, center + half - r);
        ctx.arcTo(x + BAR_W, center + half, x + BAR_W - r, center + half, r);
        ctx.lineTo(x + r, center + half);
        ctx.arcTo(x, center + half, x, center + half - r, r);
        ctx.lineTo(x, center - half + r);
        ctx.arcTo(x, center - half, x + r, center - half, r);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  protected round4(value: number): number {
    return round4(value);
  }

  protected laneTop(index: number): number {
    return laneTop(index);
  }

  protected Math = Math;

  protected togglePause(): void {
    const next = !this.still();
    if (this.paused() === undefined) this.ownPaused.set(next);
    this.onPauseChange.emit(next);
  }

  protected closeMenu(): void {
    this.open.set(false);
    this.iconRef()?.nativeElement.focus();
  }

  protected choose(item: VoiceSettingsItem, checked: boolean | undefined): void {
    if (checked !== undefined) {
      const current = this.picked()[item.id] ?? checked;
      this.picked.update((map) => ({ ...map, [item.id]: !current }));
    }
    item.onSelect?.();
    if (checked === undefined) this.open.set(false);
  }

  protected onMenuKey(event: KeyboardEvent): void {
    const items = this.itemRefs();
    if (items.length === 0) return;
    const buttons = items.map((item) => item.nativeElement);
    const active = buttons.findIndex((node) => node === document.activeElement);
    const focusAt = (index: number): void => {
      buttons[(index + buttons.length) % buttons.length]?.focus();
    };
    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusAt(active < 0 ? 0 : active + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      focusAt(active <= 0 ? buttons.length - 1 : active - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusAt(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusAt(buttons.length - 1);
    } else if (event.key === "Escape") {
      event.preventDefault();
      this.closeMenu();
    }
  }

  protected bargeIn(): void {
    this.onBargeIn()?.();
  }
}
