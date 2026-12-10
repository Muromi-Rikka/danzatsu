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

@Component({
  selector: "dz-example",
  imports: [CollaborationStream],
  template: `
    <div style="width: 560px; max-width: 100%">
      <dz-collaboration-stream
        [agents]="agents"
        [messages]="messages()"
        task="Launch the new pricing page"
        [maxHeight]="400"
      />
    </div>
    <ng-template #glyph>
      <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.4" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly agents = AGENTS;
  private readonly glyph = viewChild<TemplateRef<unknown>>("glyph");
  protected readonly messages = computed<StreamMessage[]>(() => [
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
      details: {
        facts: [
          { label: "Model", value: "Gemini 3.8 Flash" },
          { label: "Tokens", value: "41.2k" },
          { label: "Cost", value: "$0.02" },
          { label: "Took", value: "1m 48s" },
        ],
        items: [
          { label: "web_search", detail: "6 searches – per-seat pricing 2026", icon: this.glyph() },
          {
            label: "notion.com/pricing",
            detail: "Plus $12 · Business $18 per seat",
            icon: this.glyph(),
          },
          { label: "linear.app/pricing", detail: "Basic $10 per user", icon: this.glyph() },
        ],
      },
    },
  ]);
}
