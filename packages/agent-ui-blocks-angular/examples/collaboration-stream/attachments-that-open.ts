import { ChangeDetectionStrategy, Component } from "@angular/core";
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
    attachments: [
      {
        label: "pricing-table.csv",
        meta: "4 rows",
        preview:
          "Product,Free tier,Per seat,Annual\nLinear,250 issues,$10,$8\nNotion,10 guests,$12,$10\nFigma,3 files,$15,$12",
      },
      { label: "src/billing/", meta: "3 items", preview: "plans/\nprices.ts\nstripe.ts" },
      {
        label: "web_search ×6",
        kind: "tool",
        meta: "6 calls",
        preview:
          '"linear pricing per seat 2026"\n"notion plus plan price"\n"figma professional seat price"',
      },
    ],
  },
  {
    id: "m9",
    from: "orch",
    to: "coder",
    kind: "handoff",
    text: "Here's everything you need – copy, prices and the Figma frames.",
    at: "14:06",
    replyTo: "m4",
    attachments: [
      {
        label: "plans-copy.md",
        meta: "1 KB",
        preview:
          "# Plans\n\nFree – No seat limit.\nPro – $12 per seat.\nTeam – For teams of 3 and more.",
      },
      {
        label: "Pricing / Desktop",
        kind: "link",
        meta: "Figma",
        preview: "Pricing / Desktop – 1440 × 2200\nThree plan cards and the comparison table.",
      },
    ],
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
        task="Launch the new pricing page"
        [maxHeight]="440"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly agents = AGENTS;
  protected readonly messages = MESSAGES;
}
