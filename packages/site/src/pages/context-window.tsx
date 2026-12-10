import { useCallback, useEffect, useRef, useState } from "react";
import { ContextWindow, type ContextPart } from "@danzatsu/agent-ui-blocks/context-window";
import { ModelMark } from "@danzatsu/agent-ui-blocks/marks";

const PARTS: ContextPart[] = [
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

export default function Page() {
  const [round, setRound] = useState(0);
  const host = useRef<HTMLDivElement>(null);
  const stopped = useRef(false);

  const restart = useCallback(() => setRound((value) => value + 1), []);

  useEffect(() => {
    if (
      stopped.current ||
      new URLSearchParams(location.search).get("bare") === "1" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    let step = 0;
    let pending = 0;
    const click = (selector: string) => host.current?.querySelector<HTMLElement>(selector)?.click();
    const beats: Array<[number, () => void]> = [
      [3200, () => click(".ui-cwc__main[aria-expanded='false']")],
      [1300, () => click(".ui-cwc__remove")],
      [1500, () => click(".ui-cwc__compact")],
      [4200, () => click(".ui-cwc__main[aria-expanded='true']")],
      [1600, () => setRound((value) => value + 1)],
    ];
    const next = () => {
      if (stopped.current || step >= beats.length) return;
      const [delay, action] = beats[step]!;
      pending = window.setTimeout(() => {
        if (stopped.current) return;
        action();
        step += 1;
        next();
      }, delay);
    };
    next();
    return () => {
      window.clearTimeout(pending);
    };
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- the storyboard restarts on round, not on the handlers it schedules
  }, [round]);

  return (
    <div
      ref={host}
      onPointerDownCapture={() => {
        stopped.current = true;
      }}
      onPointerCancelCapture={() => {
        stopped.current = true;
      }}
      onKeyDownCapture={() => {
        stopped.current = true;
      }}
    >
      <ContextWindow
        key={round}
        parts={PARTS}
        limit={200_000}
        model="claude-sonnet-5-5"
        modelIcon={<ModelMark vendor="claude" />}
        action={{ label: "New chat", onClick: restart }}
      />
    </div>
  );
}
