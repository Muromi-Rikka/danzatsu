import { createEffect, createSignal } from "solid-js";
import {
  ContextCompaction,
  type ContextEntry,
} from "@danzatsu/agent-ui-blocks-solid/context-compaction";

const LIMIT = 200_000;

function GitHubMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="#24292f" />
      <path d="M7.5 8.5l4 3 4-3" stroke="#fff" stroke-width="1.5" fill="none" />
    </svg>
  );
}

function LinearMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 14l7 7L21 3" stroke="#5E6AD2" stroke-width="3" fill="none" />
    </svg>
  );
}

function VercelMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3l10 18H2z" fill="#111" />
    </svg>
  );
}

export default function Example() {
  const opening = (): ContextEntry[] => [
    { id: "sys", kind: "system", label: "System prompt", tokens: 3200 },
    {
      id: "tools",
      kind: "tools",
      label: "14 tools",
      tokens: 9800,
      apps: [
        { name: "github", icon: <GitHubMark /> },
        { name: "linear", icon: <LinearMark /> },
        { name: "vercel", icon: <VercelMark /> },
      ],
      total: 14,
    },
  ];
  const entered = (): ContextEntry[] => [
    {
      id: "u1",
      kind: "user",
      label: "The cart total is off by a cent – can you fix it?",
      tokens: 400,
    },
    { id: "a1", kind: "assistant", label: "Looking at how the cart adds up", tokens: 600 },
    { id: "t1", kind: "tool", label: "search_code · cart total", tokens: 6200 },
    { id: "f1", kind: "file", label: "src/cart/cart.ts", tokens: 18_400 },
    { id: "t2", kind: "tool", label: "read_file · pricing.ts", tokens: 14_100 },
    {
      id: "a2",
      kind: "assistant",
      label: "Rounding happens per line, not on the total",
      tokens: 1200,
    },
    { id: "f2", kind: "file", label: "src/cart/cart.test.ts", tokens: 22_600 },
    { id: "t3", kind: "tool", label: "run_tests · 48 tests, 2 failed", tokens: 26_300 },
    { id: "a3", kind: "assistant", label: "Both failures are on the discount path", tokens: 900 },
    { id: "f3", kind: "file", label: "src/cart/discounts.ts", tokens: 19_800 },
    { id: "t4", kind: "tool", label: "edit_file · cart.ts", tokens: 8700 },
    { id: "t5", kind: "tool", label: "run_tests · 48 tests passed", tokens: 27_400 },
    {
      id: "a4",
      kind: "assistant",
      label: "All 48 pass – rounding moved to the total",
      tokens: 1100,
    },
  ];
  const tail = (): ContextEntry[] => [
    { id: "u2", kind: "user", label: "Nice. Round the tax line the same way?", tokens: 300 },
    { id: "a5", kind: "assistant", label: "On it – the tax sits in its own file", tokens: 700 },
    { id: "f4", kind: "file", label: "src/cart/tax.ts", tokens: 12_200 },
  ];
  const all = (): ContextEntry[] => [...opening(), ...entered()];

  const [entries, setEntries] = createSignal<ContextEntry[]>(all());
  const [compacting, setCompacting] = createSignal<string[]>([]);
  const [stage, setStage] = createSignal<"fresh" | "merged" | "tail">("fresh");

  const merge = (list: ContextEntry[], ids: string[]): ContextEntry[] => {
    const replaced = list.filter((entry) => ids.includes(entry.id));
    const at = list.findIndex((entry) => ids.includes(entry.id));
    if (at < 0 || replaced.length === 0) return list;
    const before = replaced.reduce((sum, entry) => sum + entry.tokens, 0);
    const summary: ContextEntry = {
      id: `sum-${replaced[0]?.id ?? at}`,
      kind: "summary",
      label: "Summary – bug found and fixed, all tests pass",
      tokens: Math.max(1200, Math.round(before * 0.03)),
      before,
      count: replaced.length,
      replaces: ids,
    };
    return [
      ...list.slice(0, at).filter((entry) => !ids.includes(entry.id)),
      summary,
      ...list.slice(at).filter((entry) => !ids.includes(entry.id)),
    ];
  };

  const startCompacting = () => {
    if (compacting().length > 0) return;
    const ids = entries()
      .filter((entry) => !["system", "tools", "summary"].includes(entry.kind))
      .map((entry) => entry.id);
    if (ids.length > 0) setCompacting(() => ids);
  };

  createEffect(
    () => compacting(),
    (ids) => {
      if (ids.length === 0) return undefined;
      const timer = window.setTimeout(() => {
        setEntries((list) => merge(list, ids));
        setCompacting(() => []);
        setStage(() => "merged");
      }, 1600);
      return () => window.clearTimeout(timer);
    },
  );

  createEffect(
    () => [stage(), entries()] as const,
    ([current, list]) => {
      if (current === "fresh") {
        const timer = window.setTimeout(() => {
          const ids = list
            .filter((entry) => !["system", "tools", "summary"].includes(entry.kind))
            .map((entry) => entry.id);
          if (ids.length > 0) setCompacting(() => ids);
        }, 900);
        return () => window.clearTimeout(timer);
      }
      if (current === "merged") {
        const timer = window.setTimeout(() => {
          setEntries((existing) =>
            existing.some((entry) => entry.id === tail()[0]?.id)
              ? existing
              : [...existing, ...tail()],
          );
          setStage(() => "tail");
        }, 700);
        return () => window.clearTimeout(timer);
      }
      const timer = window.setTimeout(() => {
        setEntries(all());
        setStage(() => "fresh");
      }, 3600);
      return () => window.clearTimeout(timer);
    },
  );

  return (
    <ContextCompaction
      entries={entries()}
      limit={LIMIT}
      threshold={0.8}
      compacting={compacting()}
      title="Fix the cart total"
      model="Qwen 4 Pro"
      onCompact={startCompacting}
    />
  );
}
