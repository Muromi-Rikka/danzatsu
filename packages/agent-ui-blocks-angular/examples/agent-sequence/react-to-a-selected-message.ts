import { ChangeDetectionStrategy, Component, computed, signal } from "@angular/core";
import { AgentSequence } from "@danzatsu/agent-ui-blocks-angular/agent-sequence";
import type { SeqMessage, SeqParticipant } from "@danzatsu/agent-ui-blocks-angular/agent-sequence";

const PARTICIPANTS: SeqParticipant[] = [
  { id: "you", name: "You", kind: "person", description: "Asked for the fix and merges it" },
  {
    id: "lead",
    name: "Lead",
    kind: "agent",
    model: "Claude Opus",
    description: "Splits the fix into steps",
  },
  {
    id: "coder",
    name: "Coder",
    kind: "agent",
    model: "Qwen 4 Pro",
    description: "Writes the patch and opens the PR",
  },
];

const MESSAGES: SeqMessage[] = [
  { id: "m1", from: "you", to: "lead", label: "Fix the checkout crash", at: 0 },
  {
    id: "m2",
    from: "lead",
    to: "coder",
    label: "Guard empty carts",
    at: 2500,
    detail: "Return 0 for an empty cart in total(), add a test, open a PR",
  },
  {
    id: "m3",
    from: "coder",
    to: "lead",
    label: "PR #482 opened",
    kind: "reply",
    replyTo: "m2",
    at: 7000,
    detail: "fix: guard empty carts in total() · +12 −2 · 1 test added",
  },
  {
    id: "m4",
    from: "lead",
    to: "you",
    label: "Fixed – PR #482 ready to merge",
    kind: "reply",
    replyTo: "m1",
    at: 9000,
  },
];

@Component({
  selector: "dz-example",
  imports: [AgentSequence],
  template: `
    <div style="display: grid; gap: 10px">
      <dz-agent-sequence
        title="Fix the checkout crash"
        [participants]="participants"
        [messages]="messages"
        (onSelect)="inspected.set($event)"
      />
      <p style="margin: 0">{{ caption() }}</p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly participants = PARTICIPANTS;
  protected readonly messages = MESSAGES;
  protected readonly inspected = signal<SeqMessage | null>(null);

  protected readonly caption = computed(() => {
    const inspected = this.inspected();
    return inspected
      ? `${inspected.from} → ${inspected.to}: ${inspected.detail ?? inspected.label ?? ""}`
      : "Click a message card to inspect it; close its card to clear the selection.";
  });
}
