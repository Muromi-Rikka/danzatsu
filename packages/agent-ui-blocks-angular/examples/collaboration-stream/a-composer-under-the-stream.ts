import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { CollaborationStream } from "@danzatsu/agent-ui-blocks-angular/collaboration-stream";
import type {
  StreamAgent,
  StreamMessage,
  StreamSend,
} from "@danzatsu/agent-ui-blocks-angular/collaboration-stream";

const AGENTS: StreamAgent[] = [
  { id: "orch", name: "Orchestrator", model: "Gemini 3.8 Pro" },
  { id: "research", name: "Researcher", model: "Gemini 3.8 Flash" },
  { id: "writer", name: "Writer", model: "DeepSeek V4" },
  { id: "coder", name: "Coder", model: "Claude Opus 5.5" },
];

const CANNED: Record<string, string> = {
  orch: "Got it – I'll pass that on and keep everyone on it.",
  research: "On it – I'll check that against the competitor pages.",
  writer: "Sure – I'll rework the copy and send it to Coder.",
  coder: "Done – switching it over and rebuilding the preview.",
};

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
        [live]="sent().length > 0"
        [maxHeight]="440"
        [onSend]="send"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly agents = AGENTS;
  protected readonly sent = signal<StreamMessage[]>([]);
  protected readonly messages = signal<StreamMessage[]>(MESSAGES);
  protected readonly send = (input: StreamSend): void => {
    const serial = this.sent().length + 1;
    const reply = input.to[0] === "all" ? "orch" : (input.to[0] ?? "orch");
    const you: StreamMessage = {
      id: `you-${serial}`,
      from: "you",
      to: input.to,
      kind: "reply",
      text: input.text,
      at: "14:08",
      replyTo: input.replyTo,
    };
    const back: StreamMessage = {
      id: `re-${serial}`,
      from: reply,
      to: "you",
      kind: "reply",
      text: CANNED[reply] ?? "On it.",
      at: "14:08",
      replyTo: you.id,
    };
    this.sent.update((list) => [...list, you, back]);
    this.messages.update((list) => [...list, you, back]);
  };
}
