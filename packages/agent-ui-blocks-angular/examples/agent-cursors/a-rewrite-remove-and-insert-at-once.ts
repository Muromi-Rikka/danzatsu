import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  signal,
  viewChild,
} from "@angular/core";
import { acceptSuggestion, AgentCursors } from "@danzatsu/agent-ui-blocks-angular/agent-cursors";
import type {
  CursorAgent,
  CursorBlock,
  CursorSuggestion,
} from "@danzatsu/agent-ui-blocks-angular/agent-cursors";

const AGENTS = [{ id: "research", name: "Researcher" }] as const;

const BLOCKS: CursorBlock[] = [
  { id: "title", kind: "title", text: "Pulse 2.0 – launch brief" },
  {
    id: "why",
    text: "Teams lose about 40% of their week to status updates.",
  },
];

const SUGGESTION: CursorSuggestion = {
  id: "s2",
  agent: "research",
  block: "why",
  at: 11,
  remove: 9,
  insert: "38%",
  note: "Q3 survey of 1,240 teams",
};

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
      [blocks]="blocks()"
      [suggestions]="suggestions()"
      [cursors]="cursors"
      (onAccept)="accept($event)"
      (onReject)="reject($event)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly mark = viewChild<TemplateRef<unknown>>("mark");
  protected readonly blocks = signal(BLOCKS);
  protected readonly suggestions = signal<CursorSuggestion[]>([SUGGESTION]);
  protected readonly agents = computed<CursorAgent[]>(() => [
    { ...AGENTS[0], avatar: this.mark() },
  ]);
  protected readonly cursors = {
    research: { block: "why", at: 16, select: 9, doing: "Fixing the number" },
  };

  protected accept(suggestion: CursorSuggestion): void {
    const next = acceptSuggestion(this.blocks(), this.suggestions(), suggestion.id);
    this.blocks.set(next.blocks);
    this.suggestions.set(next.suggestions);
  }

  protected reject(suggestion: CursorSuggestion): void {
    this.suggestions.update((current) => current.filter((entry) => entry.id !== suggestion.id));
  }
}
