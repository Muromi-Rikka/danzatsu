import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from "@angular/core";
import {
  Popover as UiPopover,
  PopoverContent as UiPopoverContent,
  PopoverTrigger as UiPopoverTrigger,
} from "@ui-sdk/angular/popover";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/comments-panel/comments-panel.css";

export interface CommentAuthor {
  name: string;
  avatar?: string;
}

export interface PanelComment {
  id: string;
  author: CommentAuthor;
  createdAt: number;
  text: string;
}

export type EditRunState = "idle" | "running" | "done";

export interface CommentsPanelProps {
  comments: PanelComment[];
  currentUser: CommentAuthor;
  title?: string;
  onRunEdit?: (comment: PanelComment) => Promise<unknown> | void;
  onAdd?: (comment: PanelComment) => void;
  onClose?: () => void;
  className?: string;
}

const ICONS = {
  close: "M4.5 4.5l7 7M11.5 4.5l-7 7",
  sort: "M2.5 4.5h11M4.5 8h7M6.5 11.5h3",
  check: "m3.5 8.5 3 3 6-7",
  resolve: "M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12ZM5.5 8.2l1.7 1.7 3.3-3.8",
  checkSolid:
    "M1.5 8a6.5 6.5 0 1 1 13 0 6.5 6.5 0 0 1-13 0Zm8.9-1.2a.5.5 0 0 0-.8-.6L7.44 9.23 6.35 8.15a.5.5 0 1 0-.7.7l1.5 1.5a.5.5 0 0 0 .76-.06l2.5-3.5Z",
  play: "M5 3.6a.8.8 0 0 1 1.2-.7l6.3 3.9a1.4 1.4 0 0 1 0 2.4l-6.3 3.9a.8.8 0 0 1-1.2-.7V3.6Z",
  up: "M8 12.5v-9M4 7.5l4-4 4 4",
};

const TAB_LABELS = { all: "All", questions: "Questions", edits: "Edits" } as const;
type Filter = keyof typeof TAB_LABELS;

const TABS: Filter[] = ["all", "questions", "edits"];
const HOST = ":where(:host) { display: contents; }";
const numberFormat = new Intl.NumberFormat("en");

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

const isEdit = (comment: PanelComment): boolean => /^\/edit\b\s*\S/i.test(comment.text.trim());
const isQuestion = (comment: PanelComment): boolean =>
  !isEdit(comment) && comment.text.trim().endsWith("?");

@Component({
  selector: "dz-panel-glyph",
  styles: [HOST],
  template: `
    <svg
      viewBox="0 0 16 16"
      [attr.class]="rootClass()"
      [attr.data-solid]="solid() ? 'true' : null"
      aria-hidden="true"
    >
      <path [attr.d]="d()" />
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class PanelGlyph {
  readonly d = input.required<string>();
  readonly solid = input(false);
  readonly className = input("");
  protected readonly rootClass = computed(() => cn("ui-cpc__glyph", this.className()));
}

@Component({
  selector: "dz-panel-avatar",
  styles: [HOST],
  template: `
    @if (url() && !failed()) {
      <img
        class="ui-cpc__avatar"
        [attr.src]="url()"
        alt=""
        width="20"
        height="20"
        loading="lazy"
        (error)="failed.set(true)"
      />
    } @else {
      <span class="ui-cpc__avatar ui-cpc__avatar--initials" aria-hidden="true">{{
        initials()
      }}</span>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class PanelAvatar {
  readonly author = input.required<CommentAuthor>();
  protected readonly failed = signal(false);
  protected readonly url = computed(() => this.author().avatar ?? null);
  protected readonly initials = computed(() => {
    const name = this.author().name;
    return name
      .trim()
      .split(/\s+/)
      .map((word) => word.match(/[\p{L}\p{N}]/u)?.[0] ?? "")
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase();
  });
}

@Component({
  selector: "dz-comments-panel",
  imports: [PanelAvatar, PanelGlyph, UiPopover, UiPopoverContent, UiPopoverTrigger],
  styles: [HOST],
  template: `
    <section [attr.class]="rootClass()" [attr.aria-label]="title()">
      <header class="ui-cpc__head">
        <h3 class="ui-cpc__title" [attr.title]="title()" dir="auto">{{ title() }}</h3>
        @if (onClose()) {
          <button
            type="button"
            class="ui-cpc__icon-btn"
            [attr.aria-label]="'Close ' + title().toLowerCase()"
            (click)="close()"
          >
            <dz-panel-glyph [d]="icons.close" />
          </button>
        }
      </header>
      <div class="ui-cpc__bar">
        <div class="ui-cpc__tabs" role="tablist" aria-label="Filter comments">
          @for (key of tabs; track key) {
            <button
              type="button"
              role="tab"
              class="ui-cpc__tab"
              [attr.aria-selected]="filter() === key ? 'true' : 'false'"
              (click)="filter.set(key)"
            >
              {{ labels[key] }}
              @if (key === "edits" && counts().edits > 0) {
                <span class="ui-cpc__count">{{ format(counts().edits) }}</span>
              }
            </button>
          }
        </div>
        <div class="ui-cpc__sort">
          <div
            uiPopover
            style="display: contents"
            [open]="menuOpen()"
            (openChange)="menuOpen.set($event)"
          >
            <button
              uiPopoverTrigger
              type="button"
              class="ui-popover__trigger ui-cpc__icon-btn"
              aria-label="Sort comments"
              aria-haspopup="menu"
            >
              <dz-panel-glyph [d]="icons.sort" />
            </button>
            <div
              *uiPopoverContent="{ inline: true, initialFocus: menuFocus }"
              style="display: contents"
            >
              <div class="ui-cpc__menu" role="menu">
                <button
                  type="button"
                  role="menuitemradio"
                  class="ui-cpc__menu-item"
                  [attr.aria-checked]="newestFirst() ? 'true' : 'false'"
                  (click)="pickSort(true)"
                >
                  Newest first
                  @if (newestFirst()) {
                    <dz-panel-glyph [d]="icons.check" className="ui-cpc__menu-check" />
                  }
                </button>
                <button
                  type="button"
                  role="menuitemradio"
                  class="ui-cpc__menu-item"
                  [attr.aria-checked]="newestFirst() ? 'false' : 'true'"
                  (click)="pickSort(false)"
                >
                  Oldest first
                  @if (!newestFirst()) {
                    <dz-panel-glyph [d]="icons.check" className="ui-cpc__menu-check" />
                  }
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div #morph class="ui-cpc__morph">
        <ul #list class="ui-cpc__list" aria-live="polite">
          @if (visible().length === 0) {
            <li class="ui-cpc__empty">{{ emptyLabel() }}</li>
          }
          @for (comment of visible(); track comment.id) {
            <li
              class="ui-cpc__item"
              [attr.data-resolved]="resolved().has(comment.id) ? 'true' : null"
            >
              <div class="ui-cpc__meta">
                <dz-panel-avatar [author]="comment.author" />
                <span class="ui-cpc__name" [attr.title]="comment.author.name" dir="auto">
                  {{ comment.author.name }}
                </span>
                <time class="ui-cpc__time" [attr.datetime]="isoOf(comment.createdAt)">
                  {{ relative(comment.createdAt) }}
                </time>
                <button
                  type="button"
                  class="ui-cpc__resolve"
                  [attr.aria-pressed]="resolved().has(comment.id) ? 'true' : 'false'"
                  [attr.aria-label]="
                    resolved().has(comment.id) ? 'Reopen comment' : 'Resolve comment'
                  "
                  [title]="resolved().has(comment.id) ? 'Reopen' : 'Resolve'"
                  (click)="toggleResolve(comment.id)"
                >
                  <dz-panel-glyph [d]="icons.resolve" />
                </button>
              </div>
              <p class="ui-cpc__text" dir="auto">
                @if (isEditComment(comment)) {
                  <span class="ui-cpc__command">/Edit</span> {{ editBody(comment) }}
                } @else {
                  {{ comment.text }}
                }
              </p>
              @if (isEditComment(comment) && !resolved().has(comment.id)) {
                <div class="ui-cpc__actions">
                  @if (runState(comment) === "done") {
                    <span class="ui-cpc__done" role="status">
                      <dz-panel-glyph [d]="icons.checkSolid" [solid]="true" />
                      Edit applied
                    </span>
                    <button type="button" class="ui-cpc__link" (click)="undo(comment.id)">
                      Undo
                    </button>
                  } @else {
                    <button
                      type="button"
                      class="ui-cpc__btn"
                      [disabled]="runState(comment) === 'running'"
                      (click)="runEdit(comment)"
                    >
                      @if (runState(comment) === "running") {
                        <span class="ui-cpc__spinner" aria-hidden="true"></span>
                        <span class="ui-cpc__shimmer" data-text="Running…">Running…</span>
                      } @else {
                        <dz-panel-glyph [d]="icons.play" [solid]="true" />
                        Run edit
                      }
                    </button>
                  }
                </div>
              }
            </li>
          }
        </ul>
      </div>
      <form class="ui-cpc__composer" (submit)="onSubmit($event)">
        <dz-panel-avatar [author]="currentUser()" />
        <input
          class="ui-cpc__input"
          [value]="draft()"
          placeholder="Add a comment or /edit…"
          aria-label="Add a comment"
          (input)="draft.set($any($event.target).value)"
        />
        <button
          type="submit"
          class="ui-cpc__send"
          aria-label="Send comment"
          [disabled]="!draft().trim()"
        >
          <dz-panel-glyph [d]="icons.up" />
        </button>
      </form>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommentsPanel {
  readonly comments = input.required<PanelComment[]>();
  readonly currentUser = input.required<CommentAuthor>();
  readonly title = input("Comments");
  readonly onRunEdit = input<((comment: PanelComment) => Promise<unknown> | void) | undefined>();
  readonly onAdd = output<PanelComment>();
  readonly onClose = input<(() => void) | undefined>();
  readonly className = input("");

  protected readonly icons = ICONS;
  protected readonly tabs = TABS;
  protected readonly labels = TAB_LABELS;
  protected readonly menuFocus = ".ui-cpc__menu-item[aria-checked='true']";
  protected readonly list = signal<PanelComment[]>([]);
  protected readonly filter = signal<Filter>("all");
  protected readonly newestFirst = signal(true);
  protected readonly menuOpen = signal(false);
  protected readonly runs = signal<Record<string, EditRunState>>({});
  protected readonly resolved = signal<Set<string>>(new Set());
  protected readonly draft = signal("");
  protected readonly now = signal(Date.now());
  private readonly listRef = viewChild<ElementRef<HTMLUListElement>>("list");
  private readonly morphRef = viewChild<ElementRef<HTMLDivElement>>("morph");

  protected readonly rootClass = computed(() => cn("ui-cpc", this.className()));
  protected readonly open = computed(() =>
    this.list().filter((comment) => !this.resolved().has(comment.id)),
  );
  protected readonly pendingEdits = computed(
    () =>
      this.open().filter((comment) => isEdit(comment) && this.runs()[comment.id] !== "done").length,
  );
  protected readonly counts = computed(() => {
    const open = this.open();
    return {
      all: open.length,
      questions: open.filter(isQuestion).length,
      edits: this.pendingEdits(),
    };
  });
  protected readonly visible = computed(() => {
    const filter = this.filter();
    return [
      ...this.list().filter(
        (comment) =>
          filter === "all" || (filter === "questions" ? isQuestion(comment) : isEdit(comment)),
      ),
    ].sort((left, right) => (+right.createdAt - +left.createdAt) * (this.newestFirst() ? 1 : -1));
  });
  protected readonly emptyLabel = computed(() =>
    this.filter() === "questions"
      ? "No open questions."
      : this.filter() === "edits"
        ? "No edits to run."
        : "No comments yet.",
  );

  constructor() {
    effect((onCleanup) => {
      const timer = window.setInterval(() => this.now.set(Date.now()), 30000);
      onCleanup(() => window.clearInterval(timer));
    });

    effect((onCleanup) => {
      const wrapper = this.morphRef()?.nativeElement;
      const inner = this.listRef()?.nativeElement;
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
    this.list.set(this.comments());
  }

  protected format(value: number): string {
    return numberFormat.format(value);
  }

  protected isoOf(value: number): string {
    return new Date(value).toISOString();
  }

  protected relative(from: number): string {
    return relativeTime(+from, this.now());
  }

  protected isEditComment(comment: PanelComment): boolean {
    return isEdit(comment);
  }

  protected editBody(comment: PanelComment): string {
    return comment.text.trim().replace(/^\/edit\s*/i, "");
  }

  protected runState(comment: PanelComment): EditRunState {
    return this.runs()[comment.id] ?? "idle";
  }

  protected close(): void {
    this.onClose()?.();
  }

  protected async runEdit(comment: PanelComment): Promise<void> {
    this.runs.update((current) => ({ ...current, [comment.id]: "running" }));
    try {
      const run = this.onRunEdit();
      if (run) {
        await run(comment);
      } else {
        const { promise, resolve } = Promise.withResolvers<void>();
        window.setTimeout(resolve, 1100);
        await promise;
      }
      this.runs.update((current) => ({ ...current, [comment.id]: "done" }));
    } catch {
      this.runs.update((current) => ({ ...current, [comment.id]: "idle" }));
    }
  }

  protected undo(id: string): void {
    this.runs.update((current) => ({ ...current, [id]: "idle" }));
  }

  protected toggleResolve(id: string): void {
    this.resolved.update((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  protected pickSort(newestFirst: boolean): void {
    this.newestFirst.set(newestFirst);
    this.menuOpen.set(false);
  }

  protected add(): void {
    const text = this.draft().trim();
    if (!text) return;
    const comment: PanelComment = {
      id: `c-${Date.now()}`,
      author: this.currentUser(),
      createdAt: Date.now(),
      text,
    };
    this.list.update((current) => [comment, ...current]);
    this.draft.set("");
    this.filter.set("all");
    this.newestFirst.set(true);
    this.now.set(Date.now());
    this.onAdd.emit(comment);
    requestAnimationFrame(() =>
      this.listRef()?.nativeElement.scrollTo({ top: 0, behavior: "smooth" }),
    );
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    this.add();
  }
}
