import { createSignal, onSettled } from "solid-js";
import { ContextWindow, type ContextPart } from "@danzatsu/agent-ui-blocks-solid/context-window";

const LIMIT = 1_000_000;

export default function Example() {
  const [chat, setChat] = createSignal(500_000);

  onSettled(() => {
    const timer = window.setInterval(() => {
      setChat((value) => (value >= 780_000 ? 480_000 : value + 12_000));
    }, 1000);
    return () => window.clearInterval(timer);
  });

  const parts = (): ContextPart[] => [
    { id: "system", label: "System prompt", tokens: 4200, locked: true },
    { id: "tools", label: "Tools", tokens: 12_800 },
    { id: "files", label: "Files", tokens: 86_000 },
    { id: "chat", label: "Conversation", tokens: chat() },
    { id: "memory", label: "Memory", tokens: 3900 },
  ];

  return (
    <ContextWindow
      parts={parts()}
      limit={LIMIT}
      warnAt={0.6}
      cells={120}
      columns={24}
      title="Context"
    />
  );
}
