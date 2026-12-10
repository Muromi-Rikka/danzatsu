import type { JSX } from "@solidjs/web";
import { createMemo, createSignal, onSettled } from "solid-js";
import {
  ContextMap,
  type ContextAgent,
  type ContextBlock,
  type ContextBlockKind,
  type ContextCompactionState,
} from "@danzatsu/agent-ui-blocks-solid/context-map";
import { ModelMark } from "@danzatsu/agent-ui-blocks-solid/marks";
import { slot } from "./slot";

const TOOLS = [
  { label: "GitHub" },
  { label: "Terminal" },
  { label: "Search" },
  { label: "Read file" },
  { label: "Edit file" },
  { label: "Browser" },
  { label: "Vercel" },
  { label: "Sentry" },
  { label: "Stripe" },
  { label: "Slack" },
  { label: "Datadog" },
  { label: "PostHog" },
];

const TRACK_END = 14.4;

function ease(progress: number): number {
  return 1 - (1 - Math.min(1, Math.max(0, progress))) ** 3;
}

function grown(from: number, tokens: number, window = 0.8) {
  return (clock: number) => tokens * ease((clock - from) / window);
}

interface DemoBlock {
  id: string;
  label: string;
  kind: ContextBlockKind;
  from: number;
  size: (clock: number) => number;
  until?: number;
  drop?: boolean;
  detail?: string;
  icon?: JSX.Element;
  items?: { label: string; icon?: JSX.Element }[];
}

const ENTRIES: DemoBlock[] = [
  {
    id: "system",
    label: "System prompt",
    kind: "system",
    from: 0,
    size: () => 6200,
    detail: "Coding agent instructions and repo rules",
  },
  {
    id: "tools",
    label: "Tool definitions",
    kind: "tools",
    from: 0,
    size: () => 14_800,
    items: TOOLS,
  },
  {
    id: "memory",
    label: "Project memory",
    kind: "memory",
    from: 0,
    size: () => 9400,
    detail: "Notes from earlier sessions in this repo",
  },
  {
    id: "spec",
    label: "checkout.spec.ts",
    kind: "file",
    from: 0.8,
    size: grown(0.8, 8200),
    detail: "Read at 0:09",
  },
  {
    id: "payment",
    label: "payment.ts",
    kind: "file",
    from: 2.2,
    size: grown(2.2, 17_600),
    detail: "Read at 0:24",
  },
  {
    id: "chat",
    label: "Chat",
    kind: "chat",
    from: 1.2,
    size: (clock) => 2000 + Math.max(0, clock - 1.2) * 3100,
    until: TRACK_END,
    detail: "41 turns with you and the agent",
  },
  {
    id: "run1",
    label: "Test run · 20×",
    kind: "result",
    from: 4.4,
    size: grown(4.4, 22_400),
    until: TRACK_END,
    detail: "18 passed, 2 failed",
  },
  {
    id: "mock",
    label: "stripe.ts (mock)",
    kind: "file",
    from: 5.8,
    size: grown(5.8, 11_800),
    detail: "Read at 0:48",
  },
  {
    id: "search",
    label: "Search results",
    kind: "result",
    from: 7.2,
    size: grown(7.2, 15_600),
    until: TRACK_END,
    drop: true,
    detail: '"confirmPayment" in 14 files',
  },
  {
    id: "receipt",
    label: "receipt.tsx",
    kind: "file",
    from: 8.8,
    size: grown(8.8, 23_800),
    detail: "Read at 1:32",
  },
  {
    id: "run2",
    label: "Test run · 20×",
    kind: "result",
    from: 10.6,
    size: grown(10.6, 21_200),
    until: TRACK_END,
    detail: "20 passed",
  },
  {
    id: "summary",
    label: "Summary",
    kind: "summary",
    from: TRACK_END,
    size: grown(TRACK_END, 8600, 1.2),
    detail: "The chat and old tool results, squeezed",
  },
  {
    id: "chat2",
    label: "Chat",
    kind: "chat",
    from: 16.2,
    size: (clock) => 1200 + Math.max(0, clock - TRACK_END - 1.2 - 0.6) * 1400,
    detail: "Since the summary",
  },
];

const AGENTS: ContextAgent[] = [
  {
    id: "fixer",
    name: "Checkout fixer",
    model: "Claude Opus 5.5",
    icon: slot(() => <ModelMark vendor="claude" />),
    limit: 200_000,
  },
  {
    id: "scout",
    name: "Codebase scout",
    model: "Gemini 3.8 Pro",
    icon: slot(() => <ModelMark vendor="gemini" />),
    limit: 500_000,
  },
  {
    id: "triage",
    name: "Support triage",
    model: "GPT-5",
    icon: slot(() => <ModelMark vendor="openai" />),
    limit: 128_000,
  },
];

function demoBlocks(clock: number): ContextBlock[] {
  const blocks: ContextBlock[] = [];
  for (const entry of ENTRIES) {
    if (clock < entry.from) continue;
    let tokens = entry.size(Math.min(clock, entry.until ?? clock));
    if (entry.until !== undefined && clock > entry.until)
      tokens *= 1 - ease((clock - entry.until) / 1.2);
    if (tokens <= 40) continue;
    blocks.push({
      id: entry.id,
      label: entry.label,
      kind: entry.kind,
      tokens: Math.round(tokens),
      detail: entry.detail,
      icon: entry.icon,
      items: entry.items,
    });
  }
  return blocks;
}

function compactionAt(): ContextCompactionState {
  return {
    before: demoBlocks(TRACK_END),
    summarized: ENTRIES.filter((entry) => entry.until !== undefined && !entry.drop).map(
      (entry) => entry.id,
    ),
    dropped: ENTRIES.filter((entry) => entry.drop).map((entry) => entry.id),
    summary: "summary",
  };
}

export default function Page() {
  const [clock, setClock] = createSignal(0);
  const [agent, setAgent] = createSignal("fixer");
  const [view, setView] = createSignal<"before" | "after" | null>(null);
  let stopped = false;
  let origin = 0;

  onSettled(() => {
    if (stopped || new URLSearchParams(location.search).get("bare") === "1") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setClock(24);
      return;
    }
    let frame = 0;
    origin = performance.now();
    const step = () => {
      if (stopped) return;
      const elapsed = (performance.now() - origin) / 1000;
      if (elapsed > 25) {
        origin = performance.now();
        setView(null);
        setClock(0);
      } else {
        setClock(elapsed);
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  });

  const blocks = createMemo(() => demoBlocks(clock()));
  const activeAt = createMemo(() => clock() >= 15.9);
  const compaction = createMemo(() => (activeAt() ? compactionAt() : null));
  const inWindow = createMemo(() => clock() >= 17.3 && clock() < 20.9);
  const shownView = createMemo(() => view() ?? (inWindow() ? "before" : "after"));

  const stop = () => {
    stopped = true;
  };

  const restart = (id: string) => {
    setAgent(id);
    origin = performance.now();
    setClock(0);
    setView(null);
  };

  return (
    <div onPointerDown={stop} onPointerCancel={stop} onKeyDown={stop}>
      <ContextMap
        blocks={blocks()}
        limit={200_000}
        agents={AGENTS}
        agent={agent()}
        onAgentChange={restart}
        compaction={compaction()}
        view={shownView()}
        onViewChange={(next) => setView(next)}
        status={clock() >= 13.8 && clock() < 16 ? "Compacting" : undefined}
      />
    </div>
  );
}
