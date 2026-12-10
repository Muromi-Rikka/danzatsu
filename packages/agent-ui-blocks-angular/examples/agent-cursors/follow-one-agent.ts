import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  signal,
  viewChild,
} from "@angular/core";
import { AgentCursors } from "@danzatsu/agent-ui-blocks-angular/agent-cursors";
import type { CursorAgent, CursorBlock } from "@danzatsu/agent-ui-blocks-angular/agent-cursors";

const AGENTS = [
  { id: "writer", name: "Writer" },
  { id: "research", name: "Researcher" },
] as const;

const BLOCKS: CursorBlock[] = [
  { id: "title", kind: "title", text: "Pulse 2.0 – launch brief" },
  {
    id: "why",
    text: "Teams lose about 40% of their week to status updates. Pulse turns that work into a short daily brief.",
  },
  {
    id: "roll",
    text: "Launch week starts with a short post, a demo video and an email to the waitlist.",
  },
];

@Component({
  selector: "dz-example",
  imports: [AgentCursors],
  template: `
    <ng-template #writerMark>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M12 2.8a5 5 0 0 1 4.3 2.4l3.2 1.9a5 5 0 0 1 .1 5.1 5 5 0 0 1-1.6 6.4l-3.7.1a5 5 0 0 1-4.3 2.5l-3.2-1.9a5 5 0 0 1-.1-5.1 5 5 0 0 1 1.6-6.4l3.7-.1z"
          fill="none"
          stroke="currentColor"
          stroke-width="1.4"
        />
      </svg>
    </ng-template>
    <ng-template #researchMark>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M12 2.6 13.9 8l5.5-1.9-3.4 4.4 4.4 3.4-5.5 1.9.1 5.7-3.9-4.1-4 4 .3-5.7L2.4 14l4.3-3.5L3.4 6l5.5 2z"
          fill="currentColor"
        />
      </svg>
    </ng-template>
    <dz-agent-cursors
      title="Product / Launches"
      [agents]="agents()"
      [blocks]="blocks"
      [cursors]="cursors"
      [following]="following()"
      (onFollowingChange)="following.set($event)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly writerMark = viewChild<TemplateRef<unknown>>("writerMark");
  private readonly researchMark = viewChild<TemplateRef<unknown>>("researchMark");
  protected readonly blocks = BLOCKS;
  protected readonly following = signal<string | null>("writer");
  protected readonly agents = computed<CursorAgent[]>(() => [
    { ...AGENTS[0], avatar: this.writerMark() },
    { ...AGENTS[1], avatar: this.researchMark() },
  ]);
  protected readonly cursors = {
    writer: { block: "why", at: 12, select: 7, doing: "Tightening the sentence" },
    research: { block: "roll", at: 22, doing: "Checking the dates" },
  };
}
