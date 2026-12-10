import { Show, createSignal, onSettled } from "solid-js";
import { ContextWindow, type ContextPart } from "@danzatsu/agent-ui-blocks-solid/context-window";

const BASE_PARTS: ContextPart[] = [
  { id: "system", label: "System prompt", tokens: 4200, locked: true },
  { id: "tools", label: "Tools", tokens: 12_800 },
  {
    id: "files",
    label: "Files",
    items: [
      { id: "schema", label: "schema.prisma", tokens: 9400 },
      { id: "billing", label: "billing.ts", tokens: 21_300 },
      { id: "notes", label: "meeting-notes.md", tokens: 15_400 },
    ],
  },
  { id: "chat", label: "Conversation", tokens: 108_600, compact: 0.28 },
  { id: "memory", label: "Memory", tokens: 3900 },
];

function ModelMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8" fill="#D97757" />
    </svg>
  );
}

export default function Example() {
  const [round, setRound] = createSignal(0);
  const [parts, setParts] = createSignal<ContextPart[]>(BASE_PARTS);
  const timers: number[] = [];

  onSettled(() => () => {
    for (const timer of timers) window.clearTimeout(timer);
  });

  const detach = (partId: string, itemId: string) => {
    setParts((list) =>
      list.map((part) => {
        if (part.id !== partId || !part.items) return part;
        const item = part.items.find((entry) => entry.id === itemId);
        if (!item) return part;
        const remaining = part.items.filter((entry) => entry.id !== itemId);
        if (typeof part.tokens !== "number") return { ...part, items: remaining };
        return {
          ...part,
          items: remaining,
          tokens: Math.max(0, part.tokens - item.tokens),
        };
      }),
    );
  };

  const compact = (partId: string) => {
    const { promise, resolve } = Promise.withResolvers<void>();
    const timer = window.setTimeout(() => {
      setParts((list) =>
        list.map((part) =>
          part.id === partId && typeof part.tokens === "number"
            ? { ...part, tokens: Math.round(part.tokens * (part.compact ?? 0.3)) }
            : part,
        ),
      );
      resolve();
    }, 1300);
    timers.push(timer);
    return promise;
  };

  const startOver = () => {
    setParts(() => BASE_PARTS);
    setRound((value) => value + 1);
  };

  return (
    <Show when={round() + 1} keyed>
      <ContextWindow
        parts={parts()}
        limit={200_000}
        model="claude-sonnet-5-5"
        modelIcon={<ModelMark />}
        onRemoveItem={detach}
        onCompact={compact}
        action={{ label: "New chat", onClick: startOver }}
      />
    </Show>
  );
}
