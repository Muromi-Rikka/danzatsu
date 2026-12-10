import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  signal,
  TemplateRef,
  Type,
  viewChild,
} from "@angular/core";
import type { ElementRef } from "@angular/core";
import { NgComponentOutlet, NgTemplateOutlet } from "@angular/common";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/comment-thread/comment-thread.css";

export interface ThreadAuthor {
  name: string;
  avatar?: TemplateRef<unknown> | string | Type<unknown>;
  assistant?: boolean;
}

export interface ThreadMessage {
  id: string;
  author: ThreadAuthor;
  createdAt: number;
  text: string;
  status?: string;
  details?: string[];
}

export interface CommentThreadProps {
  title?: string;
  messages: ThreadMessage[];
  currentUser: ThreadAuthor;
  assistant?: ThreadAuthor;
  onReply?: (text: string) => ThreadMessage | void | Promise<ThreadMessage | void>;
  onClose?: () => void;
  className?: string;
}

const HOST = ":where(:host) { display: contents; }";
const numberFormat = new Intl.NumberFormat("en");

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .map((word) => Array.from(word).find((char) => /[\p{L}\p{N}]/u.test(char)))
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function relativeTime(from: number, now: number): string {
  const seconds = Math.max(0, Math.round((now - from) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  if (days < 365) return `${Math.round(days / 30)}mo ago`;
  return `${Math.round(days / 365)}y ago`;
}

@Component({
  selector: "dz-ctc-glyph",
  styles: [HOST],
  template: `
    <svg viewBox="0 0 16 16" class="ui-ctc__glyph" aria-hidden="true">
      <path [attr.d]="d()" />
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ThreadGlyph {
  readonly d = input.required<string>();
}

@Component({
  selector: "dz-thread-avatar",
  imports: [NgComponentOutlet, NgTemplateOutlet],
  styles: [HOST],
  template: `
    @if (component()) {
      <span class="ui-ctc__avatar">
        <ng-container *ngComponentOutlet="component()" />
      </span>
    } @else if (template()) {
      <span class="ui-ctc__avatar">
        <ng-container *ngTemplateOutlet="template()" />
      </span>
    } @else if (url() && !failed()) {
      <img
        class="ui-ctc__avatar"
        [attr.src]="url()"
        alt=""
        width="20"
        height="20"
        loading="lazy"
        (error)="failed.set(true)"
      />
    } @else {
      <span class="ui-ctc__avatar ui-ctc__avatar--initials" aria-hidden="true">{{
        initials()
      }}</span>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ThreadAvatar {
  readonly author = input.required<ThreadAuthor>();
  protected readonly failed = signal(false);
  protected readonly component = computed(() => {
    const avatar = this.author().avatar;
    return typeof avatar === "function" ? avatar : null;
  });
  protected readonly template = computed(() => {
    const avatar = this.author().avatar;
    return typeof avatar === "string" || typeof avatar === "function" ? null : (avatar ?? null);
  });
  protected readonly url = computed(() => {
    const avatar = this.author().avatar;
    return typeof avatar === "string" ? avatar : null;
  });
  protected readonly initials = computed(() => initialsOf(this.author().name));
}

let uid = 0;

/** The round gradient mark the demo uses as an avatar node. */
@Component({
  selector: "dz-assistant-avatar",
  styles: [HOST],
  template: `
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <defs>
        <linearGradient
          [attr.id]="fillId"
          x1="3"
          y1="3"
          x2="21"
          y2="21"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stop-color="#5b9dff" />
          <stop offset="0.5" stop-color="#2f6bff" />
          <stop offset="1" stop-color="#8b5cf6" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="12" [attr.fill]="fill" />
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssistantAvatar {
  protected readonly fillId = `dz-assistant-avatar-${(uid += 1)}-fill`;
  protected readonly fill = `url(#${this.fillId})`;
}

@Component({
  selector: "dz-comment-thread",
  imports: [ThreadAvatar, ThreadGlyph],
  styles: [HOST],
  template: `
    <section [attr.class]="rootClass()" [attr.aria-label]="title()">
      <header class="ui-ctc__head">
        <h3 class="ui-ctc__title" [attr.title]="title()" dir="auto">{{ title() }}</h3>
        <span class="ui-ctc__count">{{ countLabel() }}</span>
        @if (onClose()) {
          <button
            type="button"
            class="ui-ctc__icon-btn"
            aria-label="Close comment"
            (click)="close()"
          >
            <dz-ctc-glyph d="m4.5 4.5 7 7M11.5 4.5l-7 7" />
          </button>
        }
      </header>
      <div #morph class="ui-ctc__morph">
        <div #scroll class="ui-ctc__scroll" aria-live="polite">
          @for (message of list(); track message.id) {
            <article
              class="ui-ctc__msg"
              [attr.data-delayed]="delayed().has(message.id) ? '' : null"
            >
              <div class="ui-ctc__meta">
                <dz-thread-avatar [author]="message.author" />
                <span class="ui-ctc__name" [attr.title]="message.author.name" dir="auto">
                  {{ message.author.name }}
                </span>
                <time class="ui-ctc__time" [attr.datetime]="isoOf(message.createdAt)">
                  {{ relative(message.createdAt) }}
                </time>
              </div>
              @if (message.text) {
                <p class="ui-ctc__text" dir="auto">
                  @if (isEdit(message)) {
                    <span class="ui-ctc__command">/edit</span> {{ editBody(message) }}
                  } @else {
                    {{ message.text }}
                  }
                </p>
              }
              @if (message.status) {
                <div class="ui-ctc__status">
                  <button
                    type="button"
                    class="ui-ctc__status-btn"
                    [attr.aria-expanded]="isOpen(message.id) ? 'true' : 'false'"
                    [disabled]="!hasDetails(message)"
                    (click)="toggleDetails(message.id)"
                  >
                    <svg viewBox="0 0 16 16" class="ui-ctc__check" aria-hidden="true">
                      <path
                        d="M1.5 8a6.5 6.5 0 1 1 13 0 6.5 6.5 0 0 1-13 0Zm8.9-1.2a.5.5 0 0 0-.8-.6L7.44 9.23 6.35 8.15a.5.5 0 1 0-.7.7l1.5 1.5a.5.5 0 0 0 .76-.06l2.5-3.5Z"
                      />
                    </svg>
                    <span class="ui-ctc__status-text" [attr.title]="message.status" dir="auto">
                      {{ message.status }}
                    </span>
                    @if (hasDetails(message)) {
                      <span class="ui-ctc__chevron">
                        <dz-ctc-glyph d="m5 6.5 3 3 3-3" />
                      </span>
                    }
                  </button>
                  @if (hasDetails(message)) {
                    <div
                      class="ui-ctc__details"
                      [attr.data-open]="isOpen(message.id) ? '' : null"
                      [attr.inert]="isOpen(message.id) ? null : ''"
                    >
                      <ul>
                        @for (detail of message.details ?? []; track $index) {
                          <li dir="auto" [attr.style]="detailStyle($index)">{{ detail }}</li>
                        }
                      </ul>
                    </div>
                  }
                </div>
              }
            </article>
          }
          @if (thinking() && assistant(); as helper) {
            <article class="ui-ctc__msg" [attr.aria-label]="helper.name + ' is thinking'">
              <div class="ui-ctc__meta">
                <dz-thread-avatar [author]="helper" />
                <span class="ui-ctc__name">{{ helper.name }}</span>
              </div>
              <p class="ui-ctc__text">
                <span class="ui-ctc__thinking" data-text="Thinking…">Thinking…</span>
              </p>
            </article>
          }
        </div>
      </div>
      <form class="ui-ctc__composer" (submit)="onSubmit($event)">
        <input
          class="ui-ctc__input"
          [value]="draft()"
          [attr.placeholder]="placeholder()"
          aria-label="Reply"
          (input)="draft.set($any($event.target).value)"
        />
        <button
          type="submit"
          class="ui-ctc__send"
          aria-label="Send reply"
          [disabled]="!draft().trim() || thinking()"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M8 12.5v-9M4.25 7.25 8 3.5l3.75 3.75" />
          </svg>
        </button>
      </form>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommentThread {
  readonly title = input("Comment");
  readonly messages = input.required<ThreadMessage[]>();
  readonly currentUser = input.required<ThreadAuthor>();
  readonly assistant = input<ThreadAuthor>();
  readonly onReply =
    input<(text: string) => ThreadMessage | void | Promise<ThreadMessage | void>>();
  readonly onClose = input<(() => void) | undefined>();
  readonly className = input("");

  protected readonly list = signal<ThreadMessage[]>([]);
  protected readonly delayed = signal<Set<string>>(new Set());
  protected readonly open = signal<Set<string>>(new Set());
  protected readonly draft = signal("");
  protected readonly thinking = signal(false);
  protected readonly now = signal(Date.now());
  private readonly scrollRef = viewChild<ElementRef<HTMLDivElement>>("scroll");
  private readonly morphRef = viewChild<ElementRef<HTMLDivElement>>("morph");

  protected readonly rootClass = computed(() => cn("ui-ctc", this.className()));
  protected readonly countLabel = computed(() => {
    const count = this.list().length;
    return `${numberFormat.format(count)} ${count === 1 ? "message" : "messages"}`;
  });
  protected readonly placeholder = computed(() => {
    const assistant = this.assistant();
    return assistant ? `Reply, or ask @${assistant.name}…` : "Add comment…";
  });

  constructor() {
    effect((onCleanup) => {
      const timer = window.setInterval(() => this.now.set(Date.now()), 30000);
      onCleanup(() => window.clearInterval(timer));
    });

    effect(() => {
      this.list().length;
      this.thinking();
      const scroll = this.scrollRef()?.nativeElement;
      if (scroll) scroll.scrollTo({ top: scroll.scrollHeight, behavior: "smooth" });
    });

    effect((onCleanup) => {
      const wrapper = this.morphRef()?.nativeElement;
      const inner = this.scrollRef()?.nativeElement;
      if (!wrapper || !inner) return;
      const sync = (): void => {
        wrapper.style.height = `${inner.offsetHeight}px`;
      };
      sync();
      let observer: ResizeObserver | undefined;
      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(sync);
        observer.observe(inner);
      }
      const frame = requestAnimationFrame(() => wrapper.setAttribute("data-smooth", ""));
      onCleanup(() => {
        observer?.disconnect();
        cancelAnimationFrame(frame);
      });
    });
  }

  ngOnInit(): void {
    this.list.set(this.messages());
    this.delayed.set(
      new Set(
        this.messages()
          .filter((message) => message.author.assistant)
          .map((message) => message.id),
      ),
    );
  }

  protected isoOf(value: number): string {
    return new Date(value).toISOString();
  }

  protected relative(from: number): string {
    return relativeTime(+from, this.now());
  }

  protected isEdit(message: ThreadMessage): boolean {
    return /^\/edit\b/i.test(message.text.trim());
  }

  protected editBody(message: ThreadMessage): string {
    return message.text.trim().replace(/^\/edit\s*/i, "");
  }

  protected hasDetails(message: ThreadMessage): boolean {
    return !!message.details?.length;
  }

  protected isOpen(id: string): boolean {
    return this.open().has(id);
  }

  protected detailStyle(index: number): string {
    return cssText({ "--i": index });
  }

  private lockScroll(locked: boolean): void {
    const scroll = this.scrollRef()?.nativeElement;
    if (scroll) scroll.style.maxHeight = locked ? `${scroll.offsetHeight}px` : "";
  }

  protected toggleDetails(id: string): void {
    this.lockScroll(false);
    this.open.update((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  protected close(): void {
    this.onClose()?.();
  }

  protected async send(): Promise<void> {
    const text = this.draft().trim();
    if (!text || this.thinking()) return;
    this.draft.set("");
    this.now.set(Date.now());
    this.lockScroll(true);
    this.list.update((current) => [
      ...current,
      { id: `m-${Date.now()}`, author: this.currentUser(), createdAt: Date.now(), text },
    ]);
    const reply = this.onReply()?.(text);
    if (reply) {
      this.thinking.set(true);
      try {
        const message = await reply;
        if (message) {
          this.list.update((current) => [...current, { ...message, createdAt: Date.now() }]);
        }
      } finally {
        this.thinking.set(false);
        this.now.set(Date.now());
      }
    }
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    void this.send();
  }
}
