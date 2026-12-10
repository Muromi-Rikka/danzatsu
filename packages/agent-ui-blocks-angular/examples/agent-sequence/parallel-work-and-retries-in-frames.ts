import { ChangeDetectionStrategy, Component } from "@angular/core";
import { AgentSequence } from "@danzatsu/agent-ui-blocks-angular/agent-sequence";
import type { SeqMessage, SeqParticipant } from "@danzatsu/agent-ui-blocks-angular/agent-sequence";

const PARTICIPANTS: SeqParticipant[] = [
  { id: "lead", name: "Lead", kind: "agent", model: "Claude Opus" },
  { id: "research", name: "Researcher", kind: "agent", model: "Qwen 4 Pro" },
  { id: "coder", name: "Coder", kind: "agent", model: "Qwen 4 Pro" },
  { id: "vercel", name: "Vercel", kind: "tool", description: "Preview deployments" },
];

const MESSAGES: SeqMessage[] = [
  { id: "m3", from: "lead", to: "research", label: "Find the cause", at: 0, frame: "par" },
  { id: "m4", from: "lead", to: "coder", label: "Prepare a branch", at: 0, frame: "par" },
  {
    id: "m5",
    from: "research",
    to: "lead",
    label: "Null total in cart.ts:42",
    kind: "reply",
    replyTo: "m3",
    at: 3000,
    frame: "par",
  },
  {
    id: "m6",
    from: "coder",
    to: "lead",
    label: "fix/empty-cart ready",
    kind: "reply",
    replyTo: "m4",
    at: 3000,
    frame: "par",
  },
  {
    id: "m10",
    from: "coder",
    to: "vercel",
    label: "deploy_preview()",
    at: 9000,
    frame: "retry",
    detail: '{ "branch": "fix/empty-cart" }',
  },
  {
    id: "m11",
    from: "vercel",
    to: "coder",
    label: "Build failed",
    kind: "reply",
    replyTo: "m10",
    status: "failed",
    at: 11000,
    frame: "retry",
    detail: "cart.test.ts:14 – expected 0, received undefined",
  },
  {
    id: "m12",
    from: "coder",
    to: "vercel",
    label: "deploy_preview()",
    at: 13000,
    frame: "retry",
  },
  {
    id: "m13",
    from: "vercel",
    to: "coder",
    label: "Preview ready",
    kind: "reply",
    replyTo: "m12",
    at: 15000,
    frame: "retry",
    detail: "shop-web-git-fix-empty-cart.vercel.app",
  },
];

@Component({
  selector: "dz-example",
  imports: [AgentSequence],
  template: `
    <dz-agent-sequence
      title="Two lanes, one labelled box each"
      [participants]="participants"
      [messages]="messages"
      [times]="true"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly participants = PARTICIPANTS;
  protected readonly messages = MESSAGES;
}
