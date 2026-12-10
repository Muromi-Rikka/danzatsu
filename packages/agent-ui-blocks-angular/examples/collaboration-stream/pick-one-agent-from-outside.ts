import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { CollaborationStream } from "@danzatsu/agent-ui-blocks-angular/collaboration-stream";
import type {
  StreamAgent,
  StreamMessage,
} from "@danzatsu/agent-ui-blocks-angular/collaboration-stream";

const AGENTS: StreamAgent[] = [
  { id: "orch", name: "Orchestrator", model: "Gemini 3.8 Pro" },
  { id: "research", name: "Researcher", model: "Gemini 3.8 Flash" },
  { id: "writer", name: "Writer", model: "DeepSeek V4" },
  { id: "coder", name: "Coder", model: "Claude Opus 5.5" },
];

const MESSAGES: StreamMessage[] = [
  {
    id: "m1",
    from: "you",
    to: "orch",
    kind: "ask",
    text: "Launch the new pricing page by Friday – per-seat plans, keep a free tier.",
    at: "14:02",
  },
  {
    id: "m2",
    from: "orch",
    to: "research",
    kind: "spawn",
    text: "Find out what Linear, Notion and Figma charge per seat.",
    at: "14:02",
    replyTo: "m1",
  },
  {
    id: "m3",
    from: "orch",
    to: "writer",
    kind: "spawn",
    text: "Draft the copy for Free, Pro and Team.",
    at: "14:02",
    replyTo: "m1",
  },
  {
    id: "m4",
    from: "research",
    to: "orch",
    kind: "share",
    text: "Linear $10, Notion $12, Figma $15 per seat. All three keep a free tier.",
    at: "14:04",
    replyTo: "m2",
  },
  {
    id: "m5",
    from: "writer",
    to: "orch",
    kind: "share",
    text: "Copy for the three plans is ready in Notion.",
    at: "14:06",
    replyTo: "m3",
  },
  {
    id: "m6",
    from: "coder",
    to: "orch",
    kind: "share",
    text: "Checked out the preview deploy – seat picker works.",
    at: "14:10",
    replyTo: "m1",
  },
];

@Component({
  selector: "dz-example",
  imports: [CollaborationStream],
  template: `
    <div style="display: grid; gap: 10px; width: 560px; max-width: 100%">
      <div style="display: flex; flex-wrap: wrap; gap: 8px">
        @for (entry of agents; track entry.id) {
          <button
            type="button"
            [attr.aria-pressed]="agent() === entry.id ? 'true' : 'false'"
            (click)="toggle(entry.id)"
          >
            {{ entry.name }}
          </button>
        }
      </div>
      <dz-collaboration-stream
        [agents]="agents"
        [messages]="messages"
        task="Launch the new pricing page"
        [maxHeight]="400"
        [focusAgent]="agent()"
        (onFocusAgentChange)="agent.set($event)"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly agents = AGENTS;
  protected readonly messages = MESSAGES;
  protected readonly agent = signal<string | null>("research");
  protected readonly toggle = (id: string): void =>
    this.agent.update((current) => (current === id ? null : id));
}
