import { ChangeDetectionStrategy, Component } from "@angular/core";
import { AgentSequence } from "@danzatsu/agent-ui-blocks-angular/agent-sequence";
import type { SeqMessage, SeqParticipant } from "@danzatsu/agent-ui-blocks-angular/agent-sequence";

const PARTICIPANTS: SeqParticipant[] = [
  {
    id: "research",
    name: "Researcher",
    kind: "agent",
    model: "Qwen 4 Pro",
    description: "Finds where and why empty carts crash the checkout",
  },
  {
    id: "coder",
    name: "Coder",
    kind: "agent",
    model: "Qwen 4 Pro",
    description: "Writes the patch and opens the PR",
  },
  {
    id: "github",
    name: "GitHub",
    kind: "tool",
    description: "MCP server – code search, branches and pull requests in shop/web",
  },
];

const MESSAGES: SeqMessage[] = [
  {
    id: "m1",
    from: "research",
    to: "github",
    label: 'search_code("emptyCart")',
    at: 0,
    detail: '{ "query": "emptyCart", "repo": "shop/web" }',
  },
  {
    id: "m2",
    from: "github",
    to: "research",
    label: "3 matches",
    kind: "reply",
    replyTo: "m1",
    at: 2500,
    detail: "src/cart.ts:42\nsrc/checkout.ts:118\ntest/cart.test.ts:9",
  },
  {
    id: "m3",
    from: "research",
    to: "coder",
    label: "Null total in cart.ts:42",
    at: 5000,
    detail: "total() returns undefined for an empty cart; checkout reads total.amount",
  },
  {
    id: "m4",
    from: "coder",
    to: "github",
    label: "Open PR #482",
    at: 7500,
    detail: "fix: guard empty carts in total() · +12 −2 · 1 test added",
  },
];

@Component({
  selector: "dz-example",
  imports: [AgentSequence],
  template: `
    <dz-agent-sequence
      title="What the cards show"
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
