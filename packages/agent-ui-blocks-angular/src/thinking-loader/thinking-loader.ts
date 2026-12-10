import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/thinking-loader/thinking-loader.css";

export interface ThinkingLoaderProps {
  /** Labels the pill rolls through while it works */
  phases?: string[];
  /** How long each label stays, in ms (floored at 200) */
  interval?: number;
  /** Controlled phase index – freezes the roll */
  phase?: number;
  /** Wraps around instead of stopping at the last label */
  loop?: boolean;
  /** The work finished: spinner swaps for a check and the label settles */
  done?: boolean;
  /** The settled label – a string or a function of the seconds spent */
  doneLabel?: string | ((seconds: number) => string);
  size?: "sm" | "md";
  variant?: "pill" | "plain";
  className?: string;
}

const DEFAULT_PHASES = ["Thinking", "Searching the web", "Reading sources", "Writing response"];
const RAYS = Array.from({ length: 8 }, (_, index) => index);

function secondsLabel(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${String(minutes % 60).padStart(2, "0")}m`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

interface RollState {
  key: number;
  text: string;
}

const defaultDoneLabel = (seconds: number): string => `Thought for ${secondsLabel(seconds)}`;

@Component({
  selector: "dz-thinking-loader",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <span
      #pill
      [attr.class]="rootClass()"
      [attr.data-size]="size()"
      [attr.data-variant]="variant()"
      [attr.data-done]="done() ? 'true' : null"
      role="status"
      aria-live="polite"
    >
      <span class="ui-tlc__icon" aria-hidden="true">
        <svg class="ui-tlc__spinner" viewBox="0 0 16 16">
          @for (ray of rays; track ray) {
            <line
              x1="8"
              y1="1.75"
              x2="8"
              y2="4.75"
              [attr.transform]="'rotate(' + ray * 45 + ' 8 8)'"
              [attr.style]="rayStyle(ray)"
            />
          }
        </svg>
        <svg class="ui-tlc__check" viewBox="0 0 16 16">
          <path d="M3.5 8.4 6.6 11.3 12.5 4.9" pathLength="1" />
        </svg>
      </span>
      <span #textBox class="ui-tlc__text">
        @for (entry of outList(); track entry.key) {
          <span
            class="ui-tlc__label ui-tlc__label--out"
            aria-hidden="true"
            dir="auto"
            (animationend)="out.set(null)"
          >
            {{ entry.text }}
          </span>
        }
        @for (entry of currentList(); track entry.key) {
          <span
            #label
            [attr.class]="labelClass(entry)"
            [attr.data-text]="entry.text"
            [attr.title]="entry.text"
            dir="auto"
          >
            {{ entry.text }}
          </span>
        }
      </span>
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThinkingLoader {
  readonly phases = input<string[]>();
  readonly interval = input<number>();
  readonly phase = input<number>();
  readonly loop = input(false);
  readonly done = input(false);
  readonly doneLabel = input<string | ((seconds: number) => string)>(defaultDoneLabel);
  readonly size = input<"sm" | "md">("md");
  readonly variant = input<"pill" | "plain">("pill");
  readonly className = input("");

  protected readonly rays = RAYS;
  protected readonly out = signal<RollState | null>(null);

  private readonly pill = viewChild<ElementRef<HTMLSpanElement>>("pill");
  private readonly textBox = viewChild<ElementRef<HTMLSpanElement>>("textBox");
  private readonly label = viewChild<ElementRef<HTMLSpanElement>>("label");
  private readonly destroyRef = inject(DestroyRef);

  private readonly index = signal(0);
  private readonly startedAt = signal(Date.now());
  private readonly frozen = signal<number | null>(null);
  private readonly current = signal<RollState>({ key: 0, text: "" });
  private initialized = false;

  protected readonly rootClass = computed(() => cn("ui-tlc", this.className()));

  private readonly labels = computed(() => {
    const source = this.phases();
    return Array.isArray(source) ? source.map((label) => String(label ?? "")) : [];
  });

  protected readonly safe = computed(() => {
    const labels = this.labels();
    return labels.length > 0 ? labels : DEFAULT_PHASES.slice(0, 1);
  });

  private readonly step = computed(() => {
    const value = this.interval();
    return value !== undefined && Number.isFinite(value) && value > 0 ? Math.max(value, 200) : 2200;
  });

  private readonly seconds = computed(() => {
    const fixed = this.frozen();
    if (fixed !== null) return fixed;
    return Math.max(1, Math.round((Date.now() - this.startedAt()) / 1000));
  });

  protected readonly active = computed(() => {
    const controlled = this.phase();
    const base =
      controlled !== undefined && Number.isFinite(controlled)
        ? Math.floor(controlled)
        : this.index();
    return Math.min(Math.max(base, 0), Math.max(this.safe().length - 1, 0));
  });

  private readonly doneText = computed(() => {
    const label = this.doneLabel();
    return typeof label === "function" ? label(this.seconds()) : label;
  });

  private readonly text = computed(
    () => (this.done() ? this.doneText() : this.safe()[this.active()]) ?? "",
  );

  protected readonly currentList = computed(() => [this.current()]);
  protected readonly outList = computed(() => {
    const entry = this.out();
    return entry ? [entry] : [];
  });

  constructor() {
    // Freezing on done, restarting the clock when work resumes.
    effect(() => {
      const finished = this.done();
      const fixed = this.frozen();
      if (finished && fixed === null) {
        this.frozen.set(Math.max(1, Math.round((Date.now() - this.startedAt()) / 1000)));
      } else if (!finished && fixed !== null) {
        this.frozen.set(null);
        this.startedAt.set(Date.now());
        this.index.set(0);
      }
    });

    effect((onCleanup) => {
      const finished = this.done();
      const controlled = this.phase();
      const count = this.safe().length;
      if (finished || (controlled !== undefined && Number.isFinite(controlled)) || count < 2) {
        return;
      }
      const every = this.step();
      const wrap = this.loop();
      const timer = window.setInterval(() => {
        this.index.update((current) => (current + 1 < count ? current + 1 : wrap ? 0 : current));
      }, every);
      onCleanup(() => window.clearInterval(timer));
    });

    // The label rolls: the outgoing text fades while the incoming one animates in.
    effect(() => {
      const next = this.text();
      if (!this.initialized) {
        this.initialized = true;
        this.current.set({ key: 0, text: next });
        return;
      }
      const shown = this.current();
      if (next !== shown.text) {
        this.out.set(shown);
        this.current.set({ key: shown.key + 1, text: next });
      }
    });

    afterRenderEffect({
      write: () => {
        this.current();
        this.measure();
      },
    });

    afterNextRender(() => {
      const parent = this.pill()?.nativeElement.parentElement;
      if (!parent || typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(() => this.measure());
      observer.observe(parent);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  protected labelClass(entry: RollState): string {
    return cn(
      "ui-tlc__label",
      entry.key > 0 && "ui-tlc__label--in",
      !this.done() && "ui-tlc__shine",
    );
  }

  protected rayStyle(ray: number): string {
    return `animation-delay: ${(ray - 8) * 100}ms;`;
  }

  // The text box glides to the incoming label's width, or cuts to what fits the row.
  private measure(): void {
    const pill = this.pill()?.nativeElement;
    const box = this.textBox()?.nativeElement;
    const label = this.label()?.nativeElement;
    if (!pill || !box || !label) return;
    const natural = label.scrollWidth + 1;
    const parent = pill.parentElement;
    const saved = { width: box.style.width, transition: box.style.transition };
    box.style.transition = "none";
    box.style.width = `${natural}px`;
    const style = parent ? getComputedStyle(parent) : null;
    const contentWidth =
      parent && style
        ? parent.clientWidth -
          Number.parseFloat(style.paddingLeft) -
          Number.parseFloat(style.paddingRight)
        : 0;
    const available = parent
      ? Math.floor(contentWidth - (pill.offsetWidth - box.offsetWidth))
      : natural;
    box.style.width = saved.width;
    box.getBoundingClientRect();
    box.style.transition = saved.transition;
    const cut = available > 0 && natural > available;
    pill.toggleAttribute("data-cut", cut);
    box.style.width = `${cut ? available : natural}px`;
  }
}
