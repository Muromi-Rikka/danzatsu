import { ChangeDetectionStrategy, Component, computed, effect, signal } from "@angular/core";
import { AgentSequence } from "@danzatsu/agent-ui-blocks-angular/agent-sequence";
import type { SeqMessage, SeqParticipant } from "@danzatsu/agent-ui-blocks-angular/agent-sequence";

const PARTICIPANTS: SeqParticipant[] = [
  { id: "you", name: "You", kind: "person", description: "Asked for the fix" },
  {
    id: "lead",
    name: "Lead",
    kind: "agent",
    model: "Claude Opus",
    description: "Splits the fix into steps",
  },
  {
    id: "research",
    name: "Researcher",
    kind: "agent",
    model: "Qwen 4 Pro",
    description: "Finds where empty carts crash checkout",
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
    description: "MCP server – code search and pull requests",
  },
];

const MESSAGES: SeqMessage[] = [
  { id: "m1", from: "you", to: "lead", label: "Fix the checkout crash", at: 0 },
  { id: "m2", from: "lead", to: "research", label: "Find the cause", at: 2000 },
  { id: "m3", from: "lead", to: "coder", label: "Prepare a branch", at: 2000 },
  { id: "m4", from: "research", to: "github", label: 'search_code("emptyCart")', at: 4000 },
  {
    id: "m5",
    from: "github",
    to: "research",
    label: "3 matches",
    kind: "reply",
    replyTo: "m4",
    at: 5500,
  },
  {
    id: "m6",
    from: "research",
    to: "lead",
    label: "Null total in cart.ts:42",
    kind: "reply",
    replyTo: "m2",
    at: 8000,
  },
  {
    id: "m7",
    from: "lead",
    to: "you",
    label: "Fixed – PR #482 ready to merge",
    kind: "reply",
    replyTo: "m1",
    at: 12000,
  },
];

@Component({
  selector: "dz-example",
  imports: [AgentSequence],
  template: `
    <dz-agent-sequence
      title="Fix the checkout crash"
      [participants]="participants"
      [messages]="messages()"
      [running]="running()"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly participants = PARTICIPANTS;
  protected readonly count = signal(0);
  protected readonly messages = computed(() => MESSAGES.slice(0, this.count()));
  protected readonly running = computed(() => this.count() < MESSAGES.length);

  constructor() {
    effect((onCleanup) => {
      this.count();
      const timer = window.setTimeout(
        () => this.count.update((value) => (value >= MESSAGES.length ? 0 : value + 1)),
        1100,
      );
      onCleanup(() => window.clearTimeout(timer));
    });
  }
}
