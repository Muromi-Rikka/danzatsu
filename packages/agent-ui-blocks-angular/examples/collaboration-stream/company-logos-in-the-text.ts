import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  viewChild,
} from "@angular/core";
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
    id: "m4",
    from: "research",
    to: "orch",
    kind: "share",
    text: "Linear $10, Notion $12, Figma $15 per seat. All three keep a free tier.",
    at: "14:04",
    replyTo: "m1",
  },
  {
    id: "m7",
    from: "writer",
    to: "orch",
    kind: "share",
    text: "Copy for the three plans is ready in Notion – Free says “no seat limit”.",
    at: "14:06",
    replyTo: "m1",
  },
  {
    id: "m8",
    from: "coder",
    to: "orch",
    kind: "share",
    text: "Stripe prices are wired into the checkout behind the new plans.",
    at: "14:10",
    replyTo: "m1",
  },
];

@Component({
  selector: "dz-example",
  imports: [CollaborationStream],
  template: `
    <div style="width: 560px; max-width: 100%">
      <dz-collaboration-stream
        [agents]="agents"
        [messages]="messages"
        [logos]="logos()"
        task="Launch the new pricing page"
        [maxHeight]="400"
      />
    </div>
    <ng-template #notion>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <rect
          x="3"
          y="3"
          width="18"
          height="18"
          rx="3"
          fill="none"
          stroke="currentColor"
          stroke-width="1.4"
        />
        <path d="M8 8h8v2H8zM8 12h8v2H8z" fill="currentColor" />
      </svg>
    </ng-template>
    <ng-template #stripe>
      <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
        <rect
          x="3"
          y="3"
          width="18"
          height="18"
          rx="4"
          fill="none"
          stroke="currentColor"
          stroke-width="1.4"
        />
        <path d="M7 15c2.5-4 5-6 7-6" fill="none" stroke="currentColor" stroke-width="1.4" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly agents = AGENTS;
  protected readonly messages = MESSAGES;
  private readonly notion = viewChild<TemplateRef<unknown>>("notion");
  private readonly stripe = viewChild<TemplateRef<unknown>>("stripe");
  protected readonly logos = computed<Record<string, TemplateRef<unknown>>>(() => {
    const notion = this.notion();
    const stripe = this.stripe();
    return { ...(notion ? { Notion: notion } : {}), ...(stripe ? { Stripe: stripe } : {}) };
  });
}
