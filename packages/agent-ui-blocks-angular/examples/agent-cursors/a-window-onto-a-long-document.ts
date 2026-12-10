import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  viewChild,
} from "@angular/core";
import { AgentCursors } from "@danzatsu/agent-ui-blocks-angular/agent-cursors";
import type { CursorAgent, CursorBlock } from "@danzatsu/agent-ui-blocks-angular/agent-cursors";

const AGENTS = [{ id: "research", name: "Researcher" }] as const;

const BLOCKS: CursorBlock[] = [
  { id: "title", kind: "title", text: "Pulse 2.0 – launch brief" },
  {
    id: "why",
    text: "Teams lose about 40% of their week to status updates. Pulse turns that work into a short daily brief, so nobody has to write one.",
  },
  { id: "h-roll", kind: "heading", text: "Rollout" },
  {
    id: "waitlist",
    text: "Waitlist opens Nov 3, with a short post, a demo video and an email to everyone who signed up early.",
  },
  {
    id: "everyone",
    text: "Everyone else gets it the second week of November, once the first hundred teams have settled in.",
  },
  { id: "h-what", kind: "heading", text: "What ships" },
  { id: "i1", kind: "item", text: "Daily briefs for every project, written from the work itself" },
  { id: "i2", kind: "item", text: "Nudges when a task has been quiet for too long" },
  { id: "i3", kind: "item", text: "A weekly roll-up a team lead can read in a minute" },
  {
    id: "close",
    text: "The first release stays small on purpose: one brief, one nudge, no dashboards to configure.",
  },
];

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
      [height]="620"
      [cursors]="cursors"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly mark = viewChild<TemplateRef<unknown>>("mark");
  protected readonly blocks = BLOCKS;
  protected readonly agents = computed<CursorAgent[]>(() => [
    { ...AGENTS[0], avatar: this.mark() },
  ]);
  protected readonly cursors = {
    research: { block: "everyone", at: 24, doing: "Reading the rollout" },
  };
}
