import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  input,
  output,
  signal,
  type OnInit,
  viewChild,
} from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/prompt-library/prompt-library.css";

export interface PromptVariable {
  description?: string;
  default?: string;
}

export interface PromptTemplate {
  id: string;
  title: string;
  category?: string;
  body: string;
  variables?: Record<string, PromptVariable>;
}

export interface PromptLibraryProps {
  templates: PromptTemplate[];
  value?: string;
  defaultValue?: string;
  onSelect?: (id: string) => void;
  onUse?: (prompt: string, template: PromptTemplate, values: Record<string, string>) => void;
  onCopy?: (prompt: string) => void;
  title?: string;
  useLabel?: string;
  className?: string;
}

const TONES = ["blue", "violet", "amber", "green", "red", "gray"];
const VARS_RE = /\{([A-Za-z0-9_-]+)\}/g;
const numberFormat = new Intl.NumberFormat("en");
const STROKE = {
  stroke: "currentColor",
  "stroke-width": 1.1,
  "stroke-linecap": "round",
  "stroke-linejoin": "round",
};

interface Part {
  kind: "text" | "var";
  text?: string;
  name?: string;
  tail?: string;
}

function partsOf(body: string): Part[] {
  const parts: Part[] = [];
  let at = 0;
  for (const match of body.matchAll(VARS_RE)) {
    if (match.index! > at) parts.push({ kind: "text", text: body.slice(at, match.index) });
    const end = match.index! + match[0].length;
    const tail = /^[.,;:!?)\]"'’…]+/.exec(body.slice(end))?.[0] ?? "";
    parts.push({ kind: "var", name: match[1], tail });
    at = end + tail.length;
  }
  if (at < body.length) parts.push({ kind: "text", text: body.slice(at) });
  return parts;
}

const varsOf = (body: string): string[] => [
  ...new Set([...body.matchAll(VARS_RE)].map((match) => match[1]!)),
];

const compose = (body: string, values: Record<string, string>): string =>
  body.replace(VARS_RE, (whole, name: string) => (values[name]?.trim() ? values[name] : whole));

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

interface CaptionPart {
  text: string;
  bold?: boolean;
}

interface Caption {
  key: string;
  tone?: string;
  parts: CaptionPart[];
}

let nextId = 0;

@Component({
  selector: "dz-prompt-panel",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      class="ui-plic__panel"
      [attr.data-out]="out() ? '' : null"
      [attr.aria-hidden]="out() ? true : null"
      [attr.inert]="out() ? '' : null"
    >
      <div class="ui-plic__panel-head">
        <span class="ui-plic__panel-title" dir="auto" [attr.title]="template().title">{{
          template().title
        }}</span>
        @if (template().category) {
          <span
            class="ui-plic__tag"
            [attr.data-tone]="tone()"
            dir="auto"
            [attr.title]="template().category!"
            >{{ template().category }}</span
          >
        }
        @if (names().length > 0) {
          <span class="ui-plic__count">
            @if (names().length <= 12) {
              <span class="ui-plic__bars" aria-hidden="true">
                @for (name of names(); track name) {
                  <span
                    class="ui-plic__bar"
                    [attr.data-on]="values()[name]?.trim() ? '' : null"
                  ></span>
                }
              </span>
            }
            {{ filled() }} of {{ names().length }} filled
          </span>
        }
      </div>
      <p class="ui-plic__body" dir="auto">
        @for (piece of pieces(); track $index) {
          @if (piece.kind === "text") {
            <ng-container>{{ piece.text }}</ng-container>
          } @else {
            <span class="ui-plic__glue"
              ><span
                class="ui-plic__token"
                [attr.data-filled]="values()[piece.name!]?.trim() ? '' : null"
                [attr.data-flash]="flashOf(piece.name!)"
                (pointerenter)="hintOn(piece.name!, $event)"
                (pointerleave)="hintOff($event)"
                ><span class="ui-plic__sizer" aria-hidden="true">{{
                  values()[piece.name!] || piece.name
                }}</span
                ><input
                  class="ui-plic__input"
                  [attr.data-var]="piece.name"
                  size="1"
                  [value]="values()[piece.name!] ?? ''"
                  [attr.placeholder]="piece.name"
                  [attr.aria-label]="labelOf(piece.name!)"
                  [attr.spellcheck]="false"
                  autocomplete="off"
                  (input)="change(piece.name!, $event)"
                  (focus)="onHint.emit(piece.name!)"
                  (blur)="onHint.emit(null)"
                  (keydown)="key(piece.name!, $event)" /></span
              >{{ piece.tail }}</span
            >
          }
        }
      </p>
      <div class="ui-plic__label" [id]="idBase() + '-preview'">Preview</div>
      <div
        class="ui-plic__preview"
        dir="auto"
        [attr.aria-labelledby]="idBase() + '-preview'"
        role="region"
      >
        @for (piece of pieces(); track $index) {
          @if (piece.kind === "text") {
            <ng-container>{{ piece.text }}</ng-container>
          } @else {
            <span class="ui-plic__glue"
              ><span
                [class]="values()[piece.name!]?.trim() ? 'ui-plic__fill' : 'ui-plic__hole'"
                [attr.data-flash]="values()[piece.name!]?.trim() ? flashOf(piece.name!) : null"
                >{{
                  values()[piece.name!]?.trim() ? values()[piece.name!] : "{" + piece.name + "}"
                }}</span
              >{{ piece.tail }}</span
            >
          }
        }
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PromptPanel {
  readonly template = input.required<PromptTemplate>();
  readonly tone = input("gray");
  readonly values = input.required<Record<string, string>>();
  readonly flash = input<{ name: string; n: number } | null>(null);
  readonly idBase = input.required<string>();
  readonly out = input(false);

  readonly onChange = output<{ name: string; value: string }>();
  readonly onHint = output<string | null>();
  readonly onEnter = output<string>();

  protected readonly pieces = computed(() => partsOf(this.template().body));
  protected readonly names = computed(() => varsOf(this.template().body));
  protected readonly filled = computed(
    () => this.names().filter((name) => this.values()[name]?.trim()).length,
  );

  protected flashOf(name: string): string | undefined {
    const flash = this.flash();
    return flash && flash.name === name ? (flash.n % 2 ? "a" : "b") : undefined;
  }
  protected labelOf(name: string): string {
    const description = this.template().variables?.[name]?.description;
    return description ? `${name} – ${description}` : name;
  }
  protected change(name: string, event: Event): void {
    this.onChange.emit({ name, value: (event.target as HTMLInputElement).value });
  }
  protected hintOn(name: string, event: PointerEvent): void {
    if (event.pointerType === "mouse") this.onHint.emit(name);
  }
  protected hintOff(event: PointerEvent): void {
    if (event.pointerType === "mouse") this.onHint.emit(null);
  }
  protected key(name: string, event: KeyboardEvent): void {
    if (event.key === "Enter") {
      event.preventDefault();
      this.onEnter.emit(name);
    }
  }
}

@Component({
  selector: "dz-prompt-library",
  imports: [PromptPanel],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div #root [attr.class]="rootClass()" role="group" [attr.aria-labelledby]="id + '-title'">
      <div class="ui-plic__card">
        <div class="ui-plic__cols">
          <div class="ui-plic__side">
            <div class="ui-plic__side-head">
              <span [id]="id + '-title'" class="ui-plic__title" [attr.title]="title()">{{
                title()
              }}</span>
              <span class="ui-plic__total">{{ number(templates().length) }}</span>
            </div>
            <label class="ui-plic__search" [attr.for]="id + '-search'">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <circle
                  cx="7.25"
                  cy="7.25"
                  r="4.25"
                  [attr.stroke]="stroke.stroke"
                  [attr.stroke-width]="stroke['stroke-width']"
                  [attr.stroke-linecap]="stroke['stroke-linecap']"
                  [attr.stroke-linejoin]="stroke['stroke-linejoin']"
                />
                <path
                  d="m10.5 10.5 3 3"
                  [attr.stroke]="stroke.stroke"
                  [attr.stroke-width]="stroke['stroke-width']"
                  [attr.stroke-linecap]="stroke['stroke-linecap']"
                  [attr.stroke-linejoin]="stroke['stroke-linejoin']"
                />
              </svg>
              <input
                [id]="id + '-search'"
                type="search"
                [value]="search()"
                placeholder="Search templates"
                aria-label="Search templates"
                [attr.aria-controls]="id + '-list'"
                (input)="search.set($any($event.target).value)"
                (keydown)="searchKey($event)"
              />
            </label>
            <div
              #list
              [id]="id + '-list'"
              class="ui-plic__list"
              [attr.data-scroll]="filtered().length > 12 ? '' : null"
              role="listbox"
              aria-label="Templates"
              tabindex="0"
              (keydown)="listKey($event)"
            >
              <span
                class="ui-plic__glide"
                aria-hidden="true"
                [attr.data-on]="glide().on ? '' : null"
                [attr.data-moved]="glide().moved ? '' : null"
                [attr.style]="glideStyle()"
              ></span>
              @for (entry of filtered(); track entry.id) {
                <div
                  class="ui-plic__option"
                  role="option"
                  [attr.data-id]="entry.id"
                  [attr.aria-selected]="entry.id === selected()?.id"
                  [attr.tabindex]="
                    entry.id === selected()?.id || (!selectedVisible() && entry === filtered()[0])
                      ? 0
                      : -1
                  "
                  (click)="select(entry.id)"
                  (keydown)="optionKey(entry.id, $event)"
                >
                  <span class="ui-plic__option-title" dir="auto" [attr.title]="entry.title">{{
                    entry.title
                  }}</span>
                  @if (entry.category) {
                    <span
                      class="ui-plic__tag"
                      [attr.data-tone]="toneOf(entry)"
                      dir="auto"
                      [attr.title]="entry.category!"
                      >{{ entry.category }}</span
                    >
                  }
                </div>
              }
              @if (filtered().length === 0) {
                <div class="ui-plic__empty">
                  {{ templates().length ? "No templates match" : "No templates yet" }}
                </div>
              }
            </div>
          </div>
          <div class="ui-plic__main">
            @for (entry of outPanels(); track entry.key) {
              <dz-prompt-panel
                [template]="entry.template"
                [tone]="toneOf(entry.template)"
                [values]="valuesFor(entry.template)"
                [flash]="null"
                [idBase]="id + '-out'"
                [out]="true"
              />
            }
            @for (current of mainPanels(); track current.id) {
              <dz-prompt-panel
                [template]="current"
                [tone]="toneOf(current)"
                [values]="values()"
                [flash]="flash()"
                [idBase]="id"
                (onChange)="setVar($event.name, $event.value)"
                (onHint)="hint.set($event)"
                (onEnter)="nextVar($event)"
              />
            }
          </div>
        </div>
        <div class="ui-plic__foot">
          <span class="ui-plic__caption">
            <span class="ui-plic__swap">
              @if (outCaption(); as out) {
                <span
                  class="ui-plic__swap-item"
                  data-out
                  [attr.data-tone]="out.tone ?? null"
                  aria-hidden="true"
                >
                  @for (part of out.parts; track $index) {
                    @if (part.bold) {
                      <b>{{ part.text }}</b>
                    } @else {
                      <ng-container>{{ part.text }}</ng-container>
                    }
                  }
                </span>
              }
              @for (item of captionItems(); track item.key) {
                <span class="ui-plic__swap-item" [attr.data-tone]="item.tone ?? null">
                  @for (part of item.parts; track $index) {
                    @if (part.bold) {
                      <b>{{ part.text }}</b>
                    } @else {
                      <ng-container>{{ part.text }}</ng-container>
                    }
                  }
                </span>
              }
            </span>
          </span>
          <button
            type="button"
            class="ui-plic__copy"
            aria-label="Copy prompt"
            [disabled]="!selected()"
            (click)="copyPrompt()"
          >
            <span
              class="ui-plic__copy-icon"
              [attr.data-done]="toast()?.kind === 'copied' ? '' : null"
            >
              @if (toast()?.kind === "copied") {
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="m3.5 8.25 3 3 6-6.5"
                    [attr.stroke]="stroke.stroke"
                    [attr.stroke-width]="1.4"
                    [attr.stroke-linecap]="stroke['stroke-linecap']"
                    [attr.stroke-linejoin]="stroke['stroke-linejoin']"
                  />
                </svg>
              } @else {
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <rect
                    x="5.5"
                    y="5.5"
                    width="8"
                    height="8"
                    rx="1.75"
                    [attr.stroke]="stroke.stroke"
                    [attr.stroke-width]="stroke['stroke-width']"
                    [attr.stroke-linecap]="stroke['stroke-linecap']"
                    [attr.stroke-linejoin]="stroke['stroke-linejoin']"
                  />
                  <path
                    d="M10.5 5.5V4.25A1.75 1.75 0 0 0 8.75 2.5h-4.5A1.75 1.75 0 0 0 2.5 4.25v4.5c0 .97.78 1.75 1.75 1.75H5.5"
                    [attr.stroke]="stroke.stroke"
                    [attr.stroke-width]="stroke['stroke-width']"
                    [attr.stroke-linecap]="stroke['stroke-linecap']"
                    [attr.stroke-linejoin]="stroke['stroke-linejoin']"
                  />
                </svg>
              }
            </span>
            <span class="ui-plic__copy-text">Copy</span>
          </button>
          <button
            type="button"
            class="ui-plic__use"
            [attr.aria-disabled]="!ready()"
            [attr.data-pulse]="pulse() ? (pulse() % 2 ? 'a' : 'b') : null"
            [title]="useLabel()"
            (click)="send()"
            (pointerenter)="hoverUse.set(true)"
            (pointerleave)="hoverUse.set(false)"
            (focusin)="hoverUse.set(true)"
            (focusout)="hoverUse.set(false)"
          >
            <span class="ui-plic__use-label">{{ useLabel() }}</span>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M3.5 8h9M9 4.5 12.5 8 9 11.5"
                [attr.stroke]="stroke.stroke"
                [attr.stroke-width]="1.25"
                [attr.stroke-linecap]="stroke['stroke-linecap']"
                [attr.stroke-linejoin]="stroke['stroke-linejoin']"
              />
            </svg>
          </button>
        </div>
      </div>
      <span class="ui-plic__sr" role="status" aria-live="polite">{{ announce() }}</span>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PromptLibrary implements OnInit {
  private readonly rootRef = viewChild<ElementRef<HTMLElement>>("root");
  private readonly listRef = viewChild<ElementRef<HTMLElement>>("list");
  protected readonly id = `dz-prompt-library-${nextId++}`;
  protected readonly stroke = STROKE;

  readonly templates = input.required<PromptTemplate[]>();
  readonly value = input<string>();
  readonly defaultValue = input<string>();
  readonly title = input("Prompts");
  readonly useLabel = input("Use prompt");
  readonly className = input("");

  readonly onSelect = output<string>();
  readonly onUse = output<{
    prompt: string;
    template: PromptTemplate;
    values: Record<string, string>;
  }>();
  readonly onCopy = output<string>();

  readonly innerValue = signal<string | undefined>(undefined);
  readonly search = signal("");
  readonly overrides = signal<Record<string, Record<string, string>>>({});
  readonly flash = signal<{ name: string; n: number } | null>(null);
  readonly hint = signal<string | null>(null);
  readonly hoverUse = signal(false);
  readonly toast = signal<{ id: number; kind: "copied" | "used" } | null>(null);
  readonly announce = signal("");
  readonly outSwap = signal<{ id: string; key: number } | null>(null);
  readonly glide = signal({ y: 0, h: 0, on: false, moved: false });
  readonly pulse = signal(0);
  readonly tokenValue = signal(0);
  readonly outCaption = signal<Caption | null>(null);

  protected readonly rootClass = computed(() => cn("ui-plic", this.className()));
  protected readonly currentId = computed(
    () => this.value() ?? this.innerValue() ?? this.templates()[0]?.id,
  );
  protected readonly selected = computed(
    () => this.templates().find((entry) => entry.id === this.currentId()) ?? this.templates()[0],
  );
  private readonly tones = computed(() => {
    const tones = new Map<string, string>();
    for (const entry of this.templates()) {
      if (entry.category && !tones.has(entry.category)) {
        tones.set(entry.category, TONES[tones.size % TONES.length]!);
      }
    }
    return tones;
  });
  protected readonly filtered = computed(() => {
    const needle = this.search().trim().toLowerCase();
    if (!needle) return this.templates();
    return this.templates().filter((entry) =>
      [entry.title, entry.category ?? "", entry.body].some((text) =>
        text.toLowerCase().includes(needle),
      ),
    );
  });
  protected readonly selectedVisible = computed(() =>
    this.filtered().some((entry) => entry.id === this.selected()?.id),
  );
  protected readonly values = computed<Record<string, string>>(() =>
    this.selected() ? this.valuesFor(this.selected()!) : {},
  );
  protected readonly missing = computed(() =>
    this.selected()
      ? varsOf(this.selected()!.body).filter((name) => !this.values()[name]?.trim())
      : [],
  );
  protected readonly ready = computed(() => !!this.selected() && this.missing().length === 0);
  protected readonly composed = computed(() =>
    this.selected() ? compose(this.selected()!.body, this.values()) : "",
  );
  protected readonly outTemplate = computed(() => {
    const out = this.outSwap();
    return out ? this.templates().find((entry) => entry.id === out.id) : undefined;
  });
  /** Re-creates the outgoing panel per swap, like React's `key={out-${key}}`. */
  protected readonly outPanels = computed(() => {
    const out = this.outSwap();
    const template = this.outTemplate();
    return out && template ? [{ template, key: `${out.id}-${out.key}` }] : [];
  });
  /** Re-creates the live panel per template, like React's `key={selected.id}`. */
  protected readonly mainPanels = computed(() => {
    const selected = this.selected();
    return selected ? [selected] : [];
  });
  /** Re-creates the caption per caption key, like React's keyed swap item. */
  protected readonly captionItems = computed(() => [this.caption()]);
  protected readonly glideStyle = computed(() => {
    const glide = this.glide();
    return `transform: translateY(${glide.y}px); height: ${glide.h}px;`;
  });
  protected readonly caption = computed<Caption>(() => {
    const toast = this.toast();
    if (toast) {
      return {
        key: `${toast.kind}-${toast.id}`,
        tone: "ok",
        parts: [{ text: toast.kind === "copied" ? "Copied to clipboard" : "Prompt sent" }],
      };
    }
    const hinted = this.hint();
    if (hinted && this.selected() && varsOf(this.selected()!.body).includes(hinted)) {
      const description = this.selected()?.variables?.[hinted]?.description;
      return {
        key: `hint-${hinted}`,
        parts: [
          { text: hinted, bold: true },
          { text: " · " },
          {
            text: description ?? (this.values()[hinted]?.trim() ? "filled" : "fill this in"),
          },
        ],
      };
    }
    if (this.hoverUse() && !this.ready()) {
      return { key: "missing", parts: [{ text: `Fill ${this.missing().length} more to use` }] };
    }
    const estimate = Math.round(this.tokenValue());
    return {
      key: "tokens",
      parts: this.selected()
        ? [{ text: `~${numberFormat.format(estimate)} ${estimate === 1 ? "token" : "tokens"}` }]
        : [],
    };
  });

  ngOnInit(): void {
    // React seeds the uncontrolled value from `defaultValue` once; it is not a live fallback.
    const fallback = this.defaultValue();
    if (fallback !== undefined && this.innerValue() === undefined && this.value() === undefined) {
      this.innerValue.set(fallback);
    }
  }

  constructor() {
    effect((onCleanup) => {
      const target = wordsOf(this.composed());
      if (!this.tweenSeeded || reducedMotion()) {
        this.tweenSeeded = true;
        this.tokenValue.set(target);
        return;
      }
      const from = this.tokenValue();
      if (from === target) return;
      const start = performance.now();
      let frame = 0;
      const tick = (now: number): void => {
        const t = Math.min(1, (now - start) / 420);
        this.tokenValue.set(from + (target - from) * easeOutQuart(t));
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      onCleanup(() => cancelAnimationFrame(frame));
    });

    effect(() => {
      const selected = this.selected();
      if (selected && this.lastId !== selected.id) {
        if (this.lastId && !reducedMotion()) {
          this.outSwap.set({ id: this.lastId, key: Date.now() });
        }
        this.lastId = selected.id;
        this.hint.set(null);
        this.flash.set(null);
      }
    });

    effect((onCleanup) => {
      if (!this.outSwap()) return;
      const timer = window.setTimeout(() => this.outSwap.set(null), 260);
      onCleanup(() => window.clearTimeout(timer));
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
      if (reducedMotion()) return;
      this.outCaption.set(previous);
      const timer = window.setTimeout(() => this.outCaption.set(null), 260);
      onCleanup(() => window.clearTimeout(timer));
    });

    afterRenderEffect((onCleanup) => {
      const list = this.listRef()?.nativeElement;
      if (!list) return;
      const measure = (): void => {
        const current = this.selected();
        const option = current
          ? list.querySelector<HTMLElement>(`.ui-plic__option[data-id="${current.id}"]`)
          : null;
        const glide = this.glide();
        const next = option
          ? { y: option.offsetTop, h: option.offsetHeight, on: true, moved: glide.on }
          : { y: glide.y, h: glide.h, on: false, moved: false };
        if (
          next.y === glide.y &&
          next.h === glide.h &&
          next.on === glide.on &&
          next.moved === glide.moved
        ) {
          return;
        }
        this.glide.set(next);
      };
      measure();
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(measure);
      observer.observe(list);
      onCleanup(() => observer.disconnect());
    });

    effect((onCleanup) => {
      if (!this.toast()) return;
      const timer = window.setTimeout(() => this.toast.set(null), 1800);
      onCleanup(() => window.clearTimeout(timer));
    });

    effect((onCleanup) => {
      if (!this.announce()) return;
      const timer = window.setTimeout(() => this.announce.set(""), 2000);
      onCleanup(() => window.clearTimeout(timer));
    });

    effect(() => {
      const ready = this.ready();
      const selectedId = this.selected()?.id;
      if (ready && !this.wasReady && this.lastTemplate === selectedId) {
        this.pulse.update((count) => count + 1);
        this.announce.set("All variables filled");
      }
      this.wasReady = ready;
      this.lastTemplate = selectedId;
    });
  }

  private lastId: string | undefined;
  private tweenSeeded = false;
  private lastCaption: Caption | null = null;
  private wasReady = false;
  private lastTemplate: string | undefined;

  protected number(value: number): string {
    return numberFormat.format(value);
  }
  protected toneOf(template: PromptTemplate): string {
    return (
      (template as PromptTemplate & { tone?: string }).tone ??
      this.tones().get(template.category ?? "") ??
      "gray"
    );
  }
  protected valuesFor(template: PromptTemplate): Record<string, string> {
    return {
      ...defaultValues(template),
      ...this.overrides()[template.id],
    };
  }
  protected select(next: string): void {
    if (next === this.currentId()) return;
    if (this.value() === undefined) this.innerValue.set(next);
    this.onSelect.emit(next);
  }
  protected searchKey(event: KeyboardEvent): void {
    if (event.key === "ArrowDown" && this.filtered().length) {
      event.preventDefault();
      const entry =
        this.filtered().find((item) => item.id === this.selected()?.id) ?? this.filtered()[0]!;
      this.select(entry.id);
      this.focusOption(entry.id);
    } else if (event.key === "Escape" && this.search()) {
      event.preventDefault();
      this.search.set("");
    }
  }
  protected listKey(event: KeyboardEvent): void {
    if (!this.filtered().length) return;
    const at = this.filtered().findIndex((entry) => entry.id === this.selected()?.id);
    let next = -1;
    if (event.key === "ArrowDown") next = at < 0 ? 0 : Math.min(this.filtered().length - 1, at + 1);
    else if (event.key === "ArrowUp")
      next = at < 0 ? this.filtered().length - 1 : Math.max(0, at - 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = this.filtered().length - 1;
    else return;
    event.preventDefault();
    this.select(this.filtered()[next]!.id);
    this.focusOption(this.filtered()[next]!.id);
  }
  protected optionKey(id: string, event: KeyboardEvent): void {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      this.select(id);
    }
  }
  protected setVar(name: string, next: string): void {
    const selected = this.selected();
    if (!selected) return;
    const templateId = selected.id;
    this.overrides.update((current) => ({
      ...current,
      [templateId]: { ...this.valuesFor(selected), ...current[templateId], [name]: next },
    }));
    this.flash.update((current) => ({ name, n: (current?.n ?? 0) + 1 }));
  }
  protected send(): void {
    const selected = this.selected();
    if (!this.ready() || !selected) return;
    this.onUse.emit({ prompt: this.composed(), template: selected, values: this.values() });
    this.toast.set({ id: Date.now(), kind: "used" });
    this.announce.set(`${selected.title} used`);
  }
  protected nextVar(name: string): void {
    const root = this.rootRef()?.nativeElement;
    const inputs = [
      ...(root?.querySelectorAll<HTMLInputElement>(
        ".ui-plic__panel:not([data-out]) .ui-plic__input",
      ) ?? []),
    ];
    const at = inputs.findIndex((input) => input.dataset["var"] === name);
    const next = [...inputs.slice(at + 1), ...inputs.slice(0, at)].find(
      (input) => !input.value.trim(),
    );
    if (next) next.focus();
    else this.send();
  }
  protected async copyPrompt(): Promise<void> {
    try {
      await navigator.clipboard?.writeText(this.composed());
    } catch {
      // clipboard unavailable
    }
    this.onCopy.emit(this.composed());
    this.toast.set({ id: Date.now(), kind: "copied" });
    this.announce.set("Prompt copied");
  }
  private focusOption(id: string): void {
    const list = this.listRef()?.nativeElement;
    list?.querySelector<HTMLElement>(`.ui-plic__option[data-id="${id}"]`)?.focus();
  }
}
