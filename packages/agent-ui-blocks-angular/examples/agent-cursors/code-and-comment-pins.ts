import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  TemplateRef,
  computed,
  inject,
  signal,
  viewChild,
} from "@angular/core";
import { AgentCursors } from "@danzatsu/agent-ui-blocks-angular/agent-cursors";
import type {
  CursorAgent,
  CursorBlock,
  CursorComment,
} from "@danzatsu/agent-ui-blocks-angular/agent-cursors";

const AGENTS = [{ id: "research", name: "Researcher" }] as const;

const BLOCKS: CursorBlock[] = [
  { id: "title", kind: "title", text: "Pulse 2.0 – launch brief" },
  { id: "why", text: "Teams lose about 40% of their week to status updates." },
  {
    id: "config",
    kind: "code",
    text: 'const rollout = {\n  waitlist: "Nov 3",\n  everyone: "second week of November",\n};',
  },
];

const NOTE = "Q3 survey of 1,240 teams: 38%, not 40%.";

@Component({
  selector: "dz-example",
  imports: [AgentCursors],
  template: `
    <ng-template #mark>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M12 2.8a5 5 0 0 1 4.3 2.4l3.2 1.9a5 5 0 0 1 .1 5.1 5 5 0 0 1-1.6 6.4l-3.7.1a5 5 0 0 1-4.3 2.5l-3.2-1.9a5 5 0 0 1-.1-5.1 5 5 0 0 1 1.6-6.4l3.7-.1z"
          fill="none"
          stroke="currentColor"
          stroke-width="1.4"
        />
      </svg>
    </ng-template>
    <dz-agent-cursors
      title="Product / Launches"
      [agents]="agents()"
      [blocks]="blocks"
      [comments]="typedComments()"
      [cursors]="cursors()"
      (onResolveComment)="resolve($event)"
      (onReply)="reply($event)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly destroyRef = inject(DestroyRef);
  private readonly mark = viewChild<TemplateRef<unknown>>("mark");
  private readonly text = signal("");
  private readonly comments = signal<CursorComment[]>([
    { id: "n1", agent: "research", block: "why", x: 0.62, y: 102, text: "", open: true },
  ]);

  protected readonly blocks = BLOCKS;
  protected readonly agents = computed<CursorAgent[]>(() => [
    { ...AGENTS[0], avatar: this.mark() },
  ]);
  protected readonly typedComments = computed(() =>
    this.comments().map((comment) =>
      comment.id === "n1" ? Object.assign({}, comment, { text: this.text() }) : comment,
    ),
  );
  protected readonly cursors = computed(() => ({
    research: {
      block: "n1",
      at: this.text().length,
      doing: "Adding the source",
      typing: this.text().length < NOTE.length,
    },
  }));

  constructor() {
    let index = 0;
    const handle = window.setInterval(() => {
      index += 1;
      this.text.set(NOTE.slice(0, index));
      if (index >= NOTE.length) window.clearInterval(handle);
    }, 40);
    this.destroyRef.onDestroy(() => window.clearInterval(handle));
  }

  protected resolve(comment: CursorComment): void {
    this.comments.update((current) => current.filter((entry) => entry.id !== comment.id));
  }

  protected reply(event: { comment: CursorComment; text: string }): void {
    this.comments.update((current) =>
      current.map((entry) =>
        entry.id === event.comment.id ? { ...entry, text: event.text, open: false } : entry,
      ),
    );
  }
}
