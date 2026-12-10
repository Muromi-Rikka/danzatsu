import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { DomSanitizer } from "@angular/platform-browser";
import type { SafeHtml } from "@angular/platform-browser";
import { Button } from "@danzatsu/agent-ui-angular/button";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import { highlightCode } from "../lib/highlight";
import "@danzatsu/agent-ui-core/css/code-block/code-block.css";

export interface CodeBlockProps {
  code: string;
  language?: string;
  filename?: string;
  showLineNumbers?: boolean;
  highlightLines?: readonly number[];
  wrap?: boolean;
  maxHeight?: number | string;
  copyable?: boolean;
  onCopy?: (code: string) => void;
  className?: string;
  style?: Record<string, string | number | undefined>;
}

const COPY_PATH =
  "M5.5 2A1.5 1.5 0 0 0 4 3.5V4h5A3 3 0 0 1 12 7v5h.5a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 12.5 2h-7ZM3.5 5A1.5 1.5 0 0 0 2 6.5v6A1.5 1.5 0 0 0 3.5 14H9a1.5 1.5 0 0 0 1.5-1.5v-6A1.5 1.5 0 0 0 9 5H3.5Z";
const CHECK_PATH =
  "M1.5 8a6.5 6.5 0 1 1 13 0 6.5 6.5 0 0 1-13 0Zm8.9-1.2a.5.5 0 0 0-.8-.6L7.44 9.23 6.35 8.15a.5.5 0 1 0-.7.7l1.5 1.5a.5.5 0 0 0 .76-.06l2.5-3.5Z";

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(area);
    area.select();
    const ok = typeof document.execCommand === "function" ? document.execCommand("copy") : false;
    area.remove();
    return ok;
  }
}

function heightOf(maxHeight: number | string | undefined): string | undefined {
  if (maxHeight === undefined) return undefined;
  return typeof maxHeight === "number" ? `${maxHeight}px` : maxHeight;
}

@Component({
  selector: "dz-code-block",
  imports: [Button],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <figure [attr.class]="rootClass()" [attr.style]="styleText()">
      @if (showHead()) {
        <figcaption class="ui-cb__head">
          <span class="ui-cb__file" [attr.title]="filename() ?? null">{{ label() }}</span>
          @if (copyable()) {
            <dz-button
              [unstyled]="true"
              type="button"
              className="ui-cb__copy"
              [dataCopied]="copied() ? '' : undefined"
              [ariaLabel]="copied() ? 'Copied' : 'Copy code'"
              [title]="copied() ? 'Copied' : 'Copy code'"
              (onAction)="copy()"
            >
              <span
                class="ui-cb__glyphs"
                [attr.data-copied]="copied() ? '' : null"
                aria-hidden="true"
              >
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path [attr.d]="copyPath" fill="currentColor" />
                </svg>
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path [attr.d]="checkPath" fill="currentColor" />
                </svg>
              </span>
            </dz-button>
          }
        </figcaption>
      }
      <div
        #scroll
        class="ui-cb__scroll"
        [attr.data-wrap]="wrap() ? '' : null"
        [attr.style]="maxHeightText()"
        [attr.tabindex]="scrollable() ? 0 : null"
        [attr.role]="scrollable() ? 'region' : null"
        [attr.aria-label]="scrollable() ? (label() ?? 'Code') + ' code' : null"
      >
        @if (html()) {
          <div
            class="ui-cb__html"
            [attr.data-line-numbers]="showLineNumbers() ? '' : null"
            [innerHTML]="trustedHtml()"
          ></div>
        } @else {
          <pre class="ui-cb__plain"><code>{{ display() }}</code></pre>
        }
      </div>
      <span class="ui-cb__status" role="status">{{ copied() ? "Copied" : "" }}</span>
    </figure>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CodeBlock {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly scrollRef = viewChild<ElementRef<HTMLElement>>("scroll");

  readonly code = input.required<string>();
  readonly language = input<string>();
  readonly filename = input<string>();
  readonly showLineNumbers = input(false);
  readonly highlightLines = input<readonly number[]>();
  readonly wrap = input(false);
  readonly maxHeight = input<number | string>();
  readonly copyable = input(true);
  readonly className = input("");
  readonly style = input<Record<string, string | number | undefined>>();
  readonly onCopy = output<string>();

  protected readonly copyPath = COPY_PATH;
  protected readonly checkPath = CHECK_PATH;
  protected readonly copied = signal(false);
  protected readonly scrollable = signal(false);

  protected readonly rootClass = computed(() => cn("ui-cb", this.className()));
  protected readonly styleText = computed(() => cssText(this.style()));
  protected readonly maxHeightText = computed(() => {
    const height = heightOf(this.maxHeight());
    return height === undefined ? "" : `max-height: ${height};`;
  });
  protected readonly display = computed(() => {
    const code = this.code();
    return code.endsWith("\n") ? code.slice(0, -1) : code;
  });
  protected readonly label = computed(() => this.filename() ?? this.language());
  protected readonly showHead = computed(
    () => this.copyable() || Boolean(this.filename() || this.language()),
  );
  protected readonly html = computed(() =>
    highlightCode({
      code: this.code(),
      language: this.language(),
      showLineNumbers: this.showLineNumbers(),
      highlightLines: this.highlightLines() as number[] | undefined,
    }),
  );
  protected readonly trustedHtml = computed<SafeHtml>(() =>
    this.sanitizer.bypassSecurityTrustHtml(this.html() ?? ""),
  );

  constructor() {
    effect((onCleanup) => {
      if (!this.copied()) return;
      const timer = window.setTimeout(() => this.copied.set(false), 1400);
      onCleanup(() => window.clearTimeout(timer));
    });

    effect((onCleanup) => {
      const element = this.scrollRef()?.nativeElement;
      if (!element) return;
      const check = () => {
        const next =
          element.scrollWidth > element.clientWidth + 1 ||
          element.scrollHeight > element.clientHeight + 1;
        this.scrollable.set(next);
      };
      check();
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(check);
      observer.observe(element);
      const content = element.firstElementChild;
      if (content) observer.observe(content);
      onCleanup(() => observer.disconnect());
    });
  }

  protected async copy(): Promise<void> {
    if (!(await copyText(this.code()))) return;
    this.copied.set(true);
    this.onCopy.emit(this.code());
  }
}
