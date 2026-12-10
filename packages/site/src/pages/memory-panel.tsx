import { useEffect, useRef } from "react";
import { MemoryPanel, type Memory } from "@danzatsu/agent-ui-blocks/memory-panel";

/** The seeded memory list. */
const MEMORIES: Memory[] = [
  {
    id: "ts",
    text: "Prefers TypeScript examples over plain JavaScript",
    category: "Preferences",
    source: "From chat",
    date: "Oct 12",
  },
  {
    id: "short",
    text: "Likes short answers first, details only when asked",
    category: "Preferences",
    source: "You added",
    date: "Oct 2",
  },
  {
    id: "inter",
    text: "Designs with Inter and a 4px spacing grid",
    category: "Preferences",
    source: "From Figma",
    date: "Oct 7",
  },
  {
    id: "role",
    text: "Product designer and front-end developer at a small studio",
    category: "Work",
    source: "From chat",
    date: "Sep 28",
  },
  {
    id: "stack",
    text: "Ships with React, Vite and Tailwind; deploys on Vercel",
    category: "Work",
    source: "From chat",
    date: "Oct 3",
  },
  {
    id: "notes",
    text: "Sends release notes to clients every Friday",
    category: "Work",
    source: "From chat",
    date: "Oct 9",
  },
  {
    id: "fintech",
    text: "Redesigning the onboarding flow for a fintech client, due Oct 24",
    category: "Projects",
    source: "From chat",
    date: "Oct 11",
  },
  {
    id: "tokens",
    text: "Keeps design tokens in one tokens.json shared with the code",
    category: "Projects",
    source: "From chat",
    date: "Oct 5",
  },
];

/** The chunk's demonstration chain; the first delay becomes 1800 ms after a full cycle. */
const BEATS: Array<[number, string]> = [
  [700, '[data-memory="short"] [data-act="pause"]'],
  [2700, '[data-memory="ts"] [data-act="forget"]'],
  [2600, ".ui-mpc__action--undo"],
  [2200, ".ui-mpc__chip:nth-child(4)"],
  [2400, ".ui-mpc__chip:nth-child(1)"],
  [1800, '[data-memory="short"] [data-act="pause"]'],
];

export default function Page() {
  const host = useRef<HTMLDivElement>(null);
  const stopped = useRef(false);

  useEffect(() => {
    if (new URLSearchParams(location.search).get("bare") === "1") return;
    let pending = 0;
    let index = 0;
    let first = 700;
    const step = () => {
      if (stopped.current) return;
      if (index >= BEATS.length) {
        index = 0;
        first = 1800;
      }
      const beat = BEATS[index]!;
      const delay = index === 0 ? first : beat[0];
      pending = window.setTimeout(() => {
        if (stopped.current) return;
        host.current?.querySelector<HTMLElement>(beat[1])?.click();
        index += 1;
        step();
      }, delay);
    };
    step();
    return () => window.clearTimeout(pending);
  }, []);

  const stop = () => {
    stopped.current = true;
  };

  return (
    <div ref={host} onPointerDownCapture={stop} onKeyDownCapture={stop}>
      <MemoryPanel memories={MEMORIES} maxHeight={330} />
    </div>
  );
}
