import { createSignal, onSettled } from "solid-js";
import {
  AgentSequence,
  type SeqMessage,
  type SeqParticipant,
} from "@danzatsu/agent-ui-blocks-solid/agent-sequence";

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

export default function Example() {
  const [count, setCount] = createSignal(0);

  onSettled(() => {
    let timer = 0;
    const tick = () => {
      setCount((value) => (value >= MESSAGES.length ? 0 : value + 1));
      timer = window.setTimeout(tick, 1100);
    };
    timer = window.setTimeout(tick, 1100);
    return () => window.clearTimeout(timer);
  });

  return (
    <AgentSequence
      title="Fix the checkout crash"
      participants={PARTICIPANTS}
      messages={MESSAGES.slice(0, count())}
      running={count() < MESSAGES.length}
    />
  );
}
