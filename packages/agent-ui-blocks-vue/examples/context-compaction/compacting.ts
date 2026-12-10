import { defineComponent, h, shallowRef, watch } from "vue";
import {
  ContextCompaction,
  type ContextEntry,
} from "@danzatsu/agent-ui-blocks-vue/context-compaction";

const LIMIT = 200_000;

const GitHubMark = () =>
  h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    h("circle", { cx: "12", cy: "12", r: "9", fill: "#24292f" }),
    h("path", { d: "M7.5 8.5l4 3 4-3", stroke: "#fff", "stroke-width": "1.5", fill: "none" }),
  ]);

const LinearMark = () =>
  h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    h("path", { d: "M3 14l7 7L21 3", stroke: "#5E6AD2", "stroke-width": "3", fill: "none" }),
  ]);

const VercelMark = () =>
  h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    h("path", { d: "M12 3l10 18H2z", fill: "#111" }),
  ]);

const OPENING: ContextEntry[] = [
  { id: "sys", kind: "system", label: "System prompt", tokens: 3200 },
  {
    id: "tools",
    kind: "tools",
    label: "14 tools",
    tokens: 9800,
    apps: [
      { name: "github", icon: h(GitHubMark) },
      { name: "linear", icon: h(LinearMark) },
      { name: "vercel", icon: h(VercelMark) },
    ],
    total: 14,
  },
];

const ENTERED: ContextEntry[] = [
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
  { id: "a4", kind: "assistant", label: "All 48 pass – rounding moved to the total", tokens: 1100 },
];

const TAIL: ContextEntry[] = [
  { id: "u2", kind: "user", label: "Nice. Round the tax line the same way?", tokens: 300 },
  { id: "a5", kind: "assistant", label: "On it – the tax sits in its own file", tokens: 700 },
  { id: "f4", kind: "file", label: "src/cart/tax.ts", tokens: 12_200 },
];

const ALL = [...OPENING, ...ENTERED];

function merge(entries: ContextEntry[], ids: string[]): ContextEntry[] {
  const replaced = entries.filter((entry) => ids.includes(entry.id));
  const at = entries.findIndex((entry) => ids.includes(entry.id));
  if (at < 0 || replaced.length === 0) return entries;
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
    ...entries.slice(0, at).filter((entry) => !ids.includes(entry.id)),
    summary,
    ...entries.slice(at).filter((entry) => !ids.includes(entry.id)),
  ];
}

export default defineComponent({
  name: "Example",
  setup() {
    const entries = shallowRef<ContextEntry[]>(ALL);
    const compacting = shallowRef<string[]>([]);
    const stage = shallowRef<"fresh" | "merged" | "tail">("fresh");

    const startCompacting = () => {
      if (compacting.value.length > 0) return;
      const ids = entries.value
        .filter((entry) => !["system", "tools", "summary"].includes(entry.kind))
        .map((entry) => entry.id);
      if (ids.length > 0) compacting.value = ids;
    };

    watch(
      compacting,
      () => {
        if (compacting.value.length === 0) return;
        const timer = window.setTimeout(() => {
          entries.value = merge(entries.value, compacting.value);
          compacting.value = [];
          stage.value = "merged";
        }, 1600);
        return () => window.clearTimeout(timer);
      },
      { immediate: true, flush: "post" },
    );

    watch(
      [stage, entries],
      () => {
        if (stage.value === "fresh") {
          const timer = window.setTimeout(() => {
            const ids = entries.value
              .filter((entry) => !["system", "tools", "summary"].includes(entry.kind))
              .map((entry) => entry.id);
            if (ids.length > 0) compacting.value = ids;
          }, 900);
          return () => window.clearTimeout(timer);
        }
        if (stage.value === "merged") {
          const timer = window.setTimeout(() => {
            entries.value = entries.value.some((entry) => entry.id === TAIL[0]?.id)
              ? entries.value
              : [...entries.value, ...TAIL];
            stage.value = "tail";
          }, 700);
          return () => window.clearTimeout(timer);
        }
        const timer = window.setTimeout(() => {
          entries.value = ALL;
          stage.value = "fresh";
        }, 3600);
        return () => window.clearTimeout(timer);
      },
      { immediate: true, flush: "post" },
    );

    return () =>
      h(ContextCompaction, {
        entries: entries.value,
        limit: LIMIT,
        threshold: 0.8,
        compacting: compacting.value,
        title: "Fix the cart total",
        model: "Qwen 4 Pro",
        onCompact: startCompacting,
      });
  },
});
