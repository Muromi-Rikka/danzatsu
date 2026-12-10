import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
} from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/response-stream/response-stream.css";

export type ResponseStatus = "streaming" | "stopped" | "failed" | "done";

export interface ResponseSteer {
  id: string;
  text: string;
  kind: "steer" | "queued";
}

export interface ResponseBend {
  at: number;
  text?: string;
}

export interface ResponseStreamProps {
  text: string;
  status: ResponseStatus;
  error?: string;
  steer?: ResponseSteer[];
  bends?: ResponseBend[];
  agent?: { id: string; name: string; color?: string };
  meta?: { tokens?: number; ms?: number };
  onStop?: () => void;
  onContinue?: () => void;
  onRetry?: () => void;
  onDismiss?: () => void;
  onRemoveSteer?: (id: string) => void;
  onCopy?: (text: string) => void;
  onRegenerate?: () => void;
  escToStop?: boolean;
  className?: string;
}

const NO_STEER: ResponseSteer[] = [];
const NO_BENDS: ResponseBend[] = [];
const DEFAULT_AGENT = { id: "assistant", name: "Assistant" };
const PIXEL_DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];
const FRESH = 48;

const ICONS = {
  stop: "M5 9.5c0-2.12 0-3.18.66-3.84C6.32 5 7.38 5 9.5 5h5c2.12 0 3.18 0 3.84.66.66.66.66 1.72.66 3.84v5c0 2.12 0 3.18-.66 3.84-.66.66-1.72.66-3.84.66h-5c-2.12 0-3.18 0-3.84-.66C5 17.68 5 16.62 5 14.5v-5Z",
  play: "M18.89 12.85c-.35 1.34-2.02 2.29-5.36 4.19-3.23 1.83-4.84 2.75-6.14 2.38a3.2 3.2 0 0 1-1.42-.84C5 17.62 5 15.75 5 12s0-5.62.97-6.58a3.2 3.2 0 0 1 1.42-.84c1.3-.37 2.91.55 6.14 2.38 3.34 1.9 5.01 2.85 5.36 4.19.15.55.15 1.15 0 1.7Z",
  retry: "M20 12a8 8 0 1 1-2.34-5.66M20 4v4.5h-4.5",
  close: "M18 6 6 18M6 6l12 12",
  copy: "M9 15c0-2.83 0-4.24.88-5.12C10.76 9 12.17 9 15 9h1c2.83 0 4.24 0 5.12.88.88.88.88 2.3.88 5.12v1c0 2.83 0 4.24-.88 5.12-.88.88-2.3.88-5.12.88h-1c-2.83 0-4.24 0-5.12-.88C9 20.24 9 18.83 9 16v-1ZM17 9c0-2.96-.04-4.49-.9-5.53a3.5 3.5 0 0 0-.47-.47C14.52 2 12.85 2 9.5 2c-3.29 0-5 .03-6.03.97a3.5 3.5 0 0 0-.47.47C2 4.52 2 6.17 2 9.5c0 3.35 0 5.02.91 6.13.14.17.3.33.47.47.98.81 2.62.89 5.62.9",
  check: "M5 14.5s1.5 0 3.5 3.5c0 0 5.56-9.17 10.5-11",
  steer: "M4 20v-5a6 6 0 0 1 6-6h10m0 0-4-4m4 4-4 4",
  clock: "M12 8v4l2 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  alert: "M12 8v5m0 3.5v.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
};

/** Anguar exposes no public "is bound" flag on outputs; the emitter keeps its subscriptions here. */
function hasListeners(emitter: unknown): boolean {
  if (typeof emitter !== "object" || emitter === null || !("listeners" in emitter)) return false;
  const listeners = emitter.listeners;
  return Array.isArray(listeners) && listeners.length > 0;
}

/** The agent's nine-cell mark, drawn from its id from a stable hash. */
function cellsOf(id: string): number[] {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) {
    hash = (hash * 31 + id.charCodeAt(index)) >>> 0;
  }
  for (let round = 0; round < 64; round += 1) {
    const bits = (hash >> (round % 26)) & 63;
    const cells = [0, 1, 2].flatMap((cell) => {
      const first = (bits >> (cell * 2)) & 1;
      return [first, (bits >> (cell * 2 + 1)) & 1, first];
    });
    if (cells.filter(Boolean).length >= 5) return cells;
    hash = (hash * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
}

/** A trailing half word waits until it is whole; a stopped or failed answer cuts it too. */
function trimToWords(text: string, status: ResponseStatus): string {
  if (status === "done" || !text || /\s$/.test(text)) return text;
  const at = text.search(/\S+$/);
  if (at <= 0) return status === "streaming" ? "" : text;
  return text.slice(0, at);
}

function duration(ms: number): string {
  if (ms >= 60_000) return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1_000)}s`;
  return `${(ms / 1_000).toFixed(ms < 10_000 ? 1 : 0)}s`;
}

const tokenFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const compactFormat = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

function tokens(count: number): string {
  return `${(count >= 10_000 ? compactFormat : tokenFormat).format(count)} tokens`;
}

interface Word {
  w: string;
  n: number;
}

type Block =
  | { kind: "code"; lang: string; code: string; n: number }
  | { kind: "text"; words: Word[] };

interface RenderedCode {
  kind: "code";
  n: number;
  lang: string;
  code: string;
  fresh: boolean;
  last: boolean;
}

interface RenderedText {
  kind: "text";
  n: number;
  old: string;
  recent: Word[];
  last: boolean;
}

type RenderedBlock = RenderedCode | RenderedText;

interface PlacedBend {
  at: number;
  text?: string;
}

interface RenderedGroup {
  start: number;
  bend?: PlacedBend;
  blocks: RenderedBlock[];
}

/** Fenced code becomes a block; every other run of text becomes one paragraph of words. */
function parseBlocks(text: string, start: number): { blocks: Block[]; next: number } {
  const blocks: Block[] = [];
  let n = start;
  for (const chunk of text.split(/(```[^\n]*\n?[\s\S]*?(?:```|$))/g)) {
    if (!chunk) continue;
    if (chunk.startsWith("```")) {
      const fence = /^```([^\n]*)\n?([\s\S]*?)(```)?$/.exec(chunk);
      if (fence) {
        blocks.push({
          kind: "code",
          lang: fence[1]!.trim(),
          code: fence[2]!.replace(/\n$/, ""),
          n: n++,
        });
        continue;
      }
    }
    const words = (
      chunk
        .replace(/^\n+/, "")
        .replace(/\n+(?=[ \t]*$)/, "")
        .match(/\s*\S+\s*/g) ?? []
    ).map((w) => ({ w, n: n++ }));
    if (words.length > 0) blocks.push({ kind: "text", words });
  }
  return { blocks, next: n };
}

@Component({
  selector: "dz-response-stream",
  styles: [
    ":where(:host) { display: contents; }",
    ':where([data-motion="off"]) .ui-rstrc__w { animation: none !important; filter: none !important; }',
  ],
  template: `
    <article
      [attr.class]="rootClass()"
      [attr.data-status]="status()"
      [attr.data-leaving]="leaving() ? 'true' : null"
      [attr.aria-label]="agentLabel()"
      [attr.aria-busy]="busy() ? 'true' : null"
    >
      @if (steer().length > 0) {
        <ul class="ui-rstrc__chips" aria-label="Sent while it writes">
          @for (chip of chips(); track chip.id) {
            <li class="ui-rstrc__chip" [attr.data-kind]="chip.kind">
              <span class="ui-rstrc__chip-icon">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.6"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path [attr.d]="chip.kind === 'steer' ? icons.steer : icons.clock" />
                </svg>
              </span>
              <span
                class="ui-rstrc__badge"
                [attr.data-tone]="chip.kind === 'steer' ? 'blue' : null"
              >
                {{
                  chip.kind === "steer" ? "Steer" : chip.id === firstQueued() ? "Next" : "Queued"
                }}
              </span>
              <span class="ui-rstrc__chip-text" [attr.title]="chip.text" dir="auto">{{
                chip.text
              }}</span>
              @if (hasRemoveSteer()) {
                <button
                  type="button"
                  class="ui-rstrc__x"
                  [attr.aria-label]="'Remove “' + chip.text.slice(0, 60) + '”'"
                  (click)="onRemoveSteer.emit(chip.id)"
                >
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path [attr.d]="icons.close" />
                  </svg>
                </button>
              }
            </li>
          }
          @if (steer().length > 3) {
            <li>
              <button
                type="button"
                class="ui-rstrc__more"
                [attr.aria-expanded]="showAllSteer()"
                (click)="showAllSteer.set(!showAllSteer())"
              >
                {{ showAllSteer() ? "Show less" : "+ " + (steer().length - 3) + " more" }}
              </button>
            </li>
          }
        </ul>
      }

      <header class="ui-rstrc__head">
        <span
          class="ui-rstrc__mark"
          [attr.data-busy]="busy() ? 'true' : null"
          [attr.style]="markStyle() || null"
          aria-hidden="true"
        >
          @for (cell of markCells(); track $index; let i = $index) {
            <i
              [attr.data-on]="cell ? '' : null"
              [attr.style]="'animation-delay: ' + pixelDelays[i] + 'ms'"
            ></i>
          }
        </span>
        <span class="ui-rstrc__name" [attr.title]="agent().name" dir="auto">{{
          agent().name || "Assistant"
        }}</span>
        <span class="ui-rstrc__state">{{ busy() ? "Writing" : "" }}</span>
      </header>

      <div class="ui-rstrc__body">
        @if (total() === 0) {
          <p class="ui-rstrc__p ui-rstrc__p--empty">
            <span class="ui-rstrc__wait">{{ busy() ? "Thinking" : "No answer yet" }}</span>
            @if (busy()) {
              <span class="ui-rstrc__caret" aria-hidden="true"></span>
            }
          </p>
        } @else {
          @for (group of groups(); track group.start; let gi = $index) {
            @if (gi > 0) {
              <div
                class="ui-rstrc__bend"
                role="separator"
                [attr.aria-label]="
                  group.bend?.text ? 'Changed course: ' + group.bend?.text : 'Changed course'
                "
              >
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.6"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path [attr.d]="icons.steer" />
                </svg>
                <span [attr.title]="group.bend?.text ?? null">{{
                  group.bend?.text ? "Steered · " + group.bend?.text : "Steered"
                }}</span>
              </div>
            }
            @for (block of group.blocks; track block.n) {
              @if (block.kind === "code") {
                <pre class="ui-rstrc__code" [attr.data-new]="block.fresh ? '' : null">
                  @if (block.lang) {
                    <span class="ui-rstrc__lang">{{ block.lang }}</span>
                  }
                  <code>{{ block.code }}</code>
                  @if (block.last) {
                    <span class="ui-rstrc__caret" aria-hidden="true"></span>
                  }
                </pre>
              } @else {
                <p class="ui-rstrc__p" dir="auto">
                  <span [textContent]="block.old"></span>
                  @for (word of block.recent; track word.n) {
                    <span class="ui-rstrc__w">{{ word.w }}</span>
                  }
                  @if (block.last) {
                    <span class="ui-rstrc__caret" aria-hidden="true"></span>
                  }
                </p>
              }
            }
          }
        }
        @if (status() === "failed") {
          <p class="ui-rstrc__fail" dir="auto">{{ error() || "Something went wrong" }}</p>
        }
        @if (status() === "stopped") {
          <div class="ui-rstrc__cut" aria-hidden="true">
            <span>Stopped</span>
          </div>
        }
      </div>

      <footer class="ui-rstrc__foot">
        @if (busy()) {
          <button type="button" class="ui-rstrc__btn" (click)="onStop.emit()">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path [attr.d]="icons.stop" />
            </svg>
            Stop
            @if (escToStop()) {
              <kbd class="ui-rstrc__kbd">Esc</kbd>
            }
          </button>
        }
        @if (status() === "stopped") {
          <button
            type="button"
            class="ui-rstrc__btn ui-rstrc__btn--primary"
            (click)="onContinue.emit()"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path [attr.d]="icons.play" />
            </svg>
            Continue
          </button>
          <button type="button" class="ui-rstrc__btn" (click)="dismiss()">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path [attr.d]="icons.close" />
            </svg>
            Dismiss
          </button>
        }
        @if (status() === "failed") {
          <span class="ui-rstrc__badge" data-tone="red">
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path [attr.d]="icons.alert" />
            </svg>
            Failed
          </span>
          <button
            type="button"
            class="ui-rstrc__btn ui-rstrc__btn--primary"
            (click)="onRetry.emit()"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path [attr.d]="icons.retry" />
            </svg>
            Retry
          </button>
        }
        @if (status() === "done") {
          <button
            type="button"
            class="ui-rstrc__icon"
            [attr.aria-label]="copied() ? 'Copied' : 'Copy answer'"
            [attr.title]="copied() ? 'Copied' : 'Copy'"
            [attr.data-done]="copied() ? 'true' : null"
            (click)="copy()"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path [attr.d]="copied() ? icons.check : icons.copy" />
            </svg>
          </button>
          @if (hasRegenerate()) {
            <button
              type="button"
              class="ui-rstrc__icon"
              aria-label="Regenerate answer"
              title="Regenerate"
              (click)="onRegenerate.emit()"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path [attr.d]="icons.retry" />
              </svg>
            </button>
          }
          @if (showMeta()) {
            <span class="ui-rstrc__meta">{{ metaText() }}</span>
          }
        }
      </footer>

      <span class="ui-rstrc__sr" aria-live="polite">{{ announcement() }}</span>
      <span class="ui-rstrc__sr" role="status">{{ statusLine() }}</span>
    </article>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResponseStream {
  readonly text = input.required<string>();
  readonly status = input.required<ResponseStatus>();
  readonly error = input<string>();
  readonly steer = input<ResponseSteer[]>(NO_STEER);
  readonly bends = input<ResponseBend[]>(NO_BENDS);
  readonly agent = input<{ id: string; name: string; color?: string }>(DEFAULT_AGENT);
  readonly meta = input<{ tokens?: number; ms?: number }>();
  readonly escToStop = input(true);
  readonly className = input("");

  readonly onStop = output<void>();
  readonly onContinue = output<void>();
  readonly onRetry = output<void>();
  readonly onDismiss = output<void>();
  readonly onRemoveSteer = output<string>();
  readonly onCopy = output<string>();
  readonly onRegenerate = output<void>();

  protected readonly icons = ICONS;
  protected readonly pixelDelays = PIXEL_DELAYS;
  protected readonly leaving = signal(false);
  protected readonly copied = signal(false);
  protected readonly showAllSteer = signal(false);
  protected readonly announcement = signal("");

  private announced = 0;
  private readonly timers: number[] = [];

  protected readonly rootClass = computed(() => cn("ui-rstrc", this.className()));
  protected readonly agentLabel = computed(() => `${this.agent().name || "Assistant"} answer`);
  protected readonly busy = computed(() => this.status() === "streaming");
  protected readonly firstQueued = computed(
    () => this.steer().find((chip) => chip.kind === "queued")?.id,
  );
  protected readonly chips = computed(() =>
    this.showAllSteer() ? this.steer() : this.steer().slice(0, 3),
  );
  protected readonly markId = computed(() => this.agent().id || this.agent().name || "assistant");
  protected readonly markCells = computed(() => cellsOf(this.markId()));
  protected readonly markStyle = computed(() =>
    this.agent().color ? cssText({ "--ui-rstrc-mark": this.agent().color }) : "",
  );
  protected readonly shown = computed(() => trimToWords(this.text(), this.status()));

  protected readonly placed = computed<PlacedBend[]>(() => {
    const shown = this.shown();
    const placed: PlacedBend[] = [];
    for (const bend of this.bends()) {
      if (!Number.isFinite(bend.at) || bend.at <= 0 || bend.at >= shown.length) continue;
      let at = Math.round(bend.at);
      while (at < shown.length && !/\s/.test(shown[at - 1] ?? "")) at += 1;
      if (at >= shown.length) continue;
      let duplicate = false;
      for (const other of placed) if (other.at === at) duplicate = true;
      if (duplicate) continue;
      placed.push(bend.text === undefined ? { at } : { at, text: bend.text });
    }
    placed.sort((a, b) => a.at - b.at);
    return placed;
  });

  private readonly parsed = computed(() => {
    const shown = this.shown();
    const placed = this.placed();
    const groups: Array<{ start: number; text: string; bend?: PlacedBend; blocks: Block[] }> = [];
    let from = 0;
    for (const bend of placed) {
      groups.push({
        start: from,
        text: shown.slice(from, bend.at),
        bend: groups.length > 0 ? placed[groups.length - 1] : undefined,
        blocks: [],
      });
      from = bend.at;
    }
    groups.push({
      start: from,
      text: shown.slice(from),
      bend: placed.length > 0 ? placed[placed.length - 1] : undefined,
      blocks: [],
    });

    let counter = 0;
    for (const group of groups) {
      const result = parseBlocks(group.text, counter);
      group.blocks = result.blocks;
      counter = result.next;
    }
    return { groups, total: counter };
  });

  protected readonly total = computed(() => this.parsed().total);

  protected readonly groups = computed<RenderedGroup[]>(() => {
    const parsed = this.parsed();
    return parsed.groups.map((group, groupIndex) => ({
      start: group.start,
      bend: group.bend,
      blocks: group.blocks.map((block, blockIndex): RenderedBlock => {
        const last =
          this.busy() &&
          groupIndex === parsed.groups.length - 1 &&
          blockIndex === group.blocks.length - 1;
        if (block.kind === "code") {
          return {
            kind: "code",
            n: block.n,
            lang: block.lang,
            code: block.code,
            fresh: block.n >= parsed.total - FRESH,
            last,
          };
        }
        const fresh = block.words.findIndex((word) => word.n >= parsed.total - FRESH);
        return {
          kind: "text",
          n: block.words[0]!.n,
          old:
            fresh === -1
              ? block.words.map((word) => word.w).join("")
              : block.words
                  .slice(0, fresh)
                  .map((word) => word.w)
                  .join(""),
          recent: fresh === -1 ? [] : block.words.slice(fresh),
          last,
        };
      }),
    }));
  });

  protected readonly statusLine = computed(() => {
    const status = this.status();
    if (status === "stopped") return "Answer stopped";
    if (status === "failed") return `Answer failed${this.error() ? ` – ${this.error()}` : ""}`;
    if (status === "done") return "Answer finished";
    return "Writing an answer";
  });

  protected readonly showMeta = computed(() => {
    const meta = this.meta();
    return meta !== undefined && (meta.ms !== undefined || meta.tokens !== undefined);
  });

  protected readonly metaText = computed(() => {
    const meta = this.meta();
    if (!meta) return "";
    return [
      meta.ms !== undefined && Number.isFinite(meta.ms) ? duration(Math.max(0, meta.ms)) : null,
      meta.tokens !== undefined && Number.isFinite(meta.tokens)
        ? tokens(Math.max(0, meta.tokens))
        : null,
    ]
      .filter(Boolean)
      .join(" · ");
  });

  constructor() {
    effect((onCleanup) => {
      onCleanup(() => {
        for (const timer of this.timers) window.clearTimeout(timer);
        this.timers.length = 0;
      });
    });

    effect((onCleanup) => {
      if (!this.escToStop() || this.status() !== "streaming") return;
      const onKey = (event: KeyboardEvent): void => {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        const target = event.target;
        if (
          target instanceof HTMLElement &&
          (target.isContentEditable ||
            target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT")
        ) {
          return;
        }
        this.onStop.emit();
      };
      document.addEventListener("keydown", onKey);
      onCleanup(() => document.removeEventListener("keydown", onKey));
    });

    effect(() => {
      if (this.status() !== "stopped") this.leaving.set(false);
    });

    effect(() => {
      const shown = this.shown();
      const status = this.status();
      if (shown.length < this.announced) this.announced = 0;
      const fresh = shown.slice(this.announced);
      const stops = status === "streaming" ? [...fresh.matchAll(/[.!?…:](?=\s)/g)] : [];
      const cut =
        status === "streaming"
          ? stops.length > 0
            ? (stops[stops.length - 1]!.index ?? -1)
            : -1
          : fresh.length - 1;
      if (cut < 0) return;
      const sentence = fresh.slice(0, cut + 1).trim();
      this.announced += cut + 1;
      if (!sentence) return;
      this.announcement.set(sentence.length > 400 ? `${sentence.slice(0, 400)}…` : sentence);
    });
  }

  protected hasRemoveSteer(): boolean {
    return hasListeners(this.onRemoveSteer);
  }

  protected hasRegenerate(): boolean {
    return hasListeners(this.onRegenerate);
  }

  private later(run: () => void, ms: number): void {
    this.timers.push(window.setTimeout(run, ms));
  }

  protected dismiss(): void {
    if (this.leaving()) return;
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    this.leaving.set(true);
    this.later(() => this.onDismiss.emit(), reduced ? 0 : 260);
  }

  protected copy(): void {
    const shown = this.shown();
    try {
      void navigator.clipboard?.writeText(shown);
    } catch {
      // Clipboard access can be blocked; the callback still gets the text.
    }
    this.onCopy.emit(shown);
    this.copied.set(true);
    this.later(() => this.copied.set(false), 1_400);
  }
}
