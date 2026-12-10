import { defineComponent, h, onScopeDispose, shallowRef, watch } from "vue";
import {
  ContextCompaction,
  type ContextEntry,
} from "@danzatsu/agent-ui-blocks-vue/context-compaction";

const Github = defineComponent({
  name: "Github",
  setup() {
    return () =>
      h("svg", {
        viewBox: "0 0 24 24",
        "aria-hidden": "true",
        innerHTML: `
    <path
      d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"
      fill="currentColor"
    />
  `,
      });
  },
});

const Linear = defineComponent({
  name: "Linear",
  setup() {
    return () =>
      h("svg", {
        viewBox: "0 0 24 24",
        "aria-hidden": "true",
        innerHTML: `
    <path
      d="M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z"
      fill="#5E6AD2"
    />
  `,
      });
  },
});

const Vercel = defineComponent({
  name: "Vercel",
  setup() {
    return () =>
      h("svg", {
        viewBox: "0 0 24 24",
        "aria-hidden": "true",
        innerHTML: `
    <path d="m12 1.608 12 20.784H0Z" fill="#000000" />
  `,
      });
  },
});

const LIMIT = 200_000;
const THRESHOLD = 0.8;
const APPEND_MS = 620;
const FIRST_MS = 900;
const COMPACT_MS = 1700;
const RESET_MS = 3600;

const OPENING: ContextEntry[] = [
  { id: "sys", kind: "system", label: "System prompt", tokens: 3200 },
  {
    id: "tools",
    kind: "tools",
    label: "14 tools",
    tokens: 9800,
    apps: [
      { name: "github", icon: h(Github) },
      { name: "linear", icon: h(Linear) },
      { name: "vercel", icon: h(Vercel), color: "#ffffff" },
    ],
    total: 14,
  },
];

/** The chunk's `S` list: appended one beat at a time. */
const ENTERED: ContextEntry[] = [
  {
    id: "u1",
    kind: "user",
    label: "The cart total is off by a cent – can you fix it?",
    tokens: 400,
  },
  { id: "a1", kind: "assistant", label: "Looking at how the cart adds up", tokens: 600 },
  { id: "t1", kind: "tool", label: "search_code · cart total", tokens: 6200 },
  { id: "f1", kind: "file", label: "src/cart/cart.ts", tokens: 18400 },
  { id: "t2", kind: "tool", label: "read_file · pricing.ts", tokens: 14100 },
  {
    id: "a2",
    kind: "assistant",
    label: "Rounding happens per line, not on the total",
    tokens: 1200,
  },
  { id: "f2", kind: "file", label: "src/cart/cart.test.ts", tokens: 22600 },
  { id: "t3", kind: "tool", label: "run_tests · 48 tests, 2 failed", tokens: 26300 },
  { id: "a3", kind: "assistant", label: "Both failures are on the discount path", tokens: 900 },
  { id: "f3", kind: "file", label: "src/cart/discounts.ts", tokens: 19800 },
  { id: "t4", kind: "tool", label: "edit_file · cart.ts", tokens: 8700 },
  { id: "t5", kind: "tool", label: "run_tests · 48 tests passed", tokens: 27400 },
  { id: "a4", kind: "assistant", label: "All 48 pass – rounding moved to the total", tokens: 1100 },
];

/** The chunk's `C` list: appended after the first summary lands. */
const TAIL: ContextEntry[] = [
  { id: "u2", kind: "user", label: "Nice. Round the tax line the same way?", tokens: 300 },
  { id: "a5", kind: "assistant", label: "On it – the tax sits in its own file", tokens: 700 },
  { id: "f4", kind: "file", label: "src/cart/tax.ts", tokens: 12200 },
];

let summaries = 0;

function merge(entries: ContextEntry[], ids: string[]): ContextEntry[] {
  const replaced = entries.filter((entry) => ids.includes(entry.id));
  const at = entries.findIndex((entry) => ids.includes(entry.id));
  if (at < 0 || replaced.length === 0) return entries;
  const before = replaced.reduce((sum, entry) => sum + entry.tokens, 0);
  summaries += 1;
  const summary: ContextEntry = {
    id: `sum${summaries}`,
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

/** The chunk's reduced-motion seed: the compacted window, then the tail messages. */
function reducedSeed(): ContextEntry[] {
  const all = [...OPENING, ...ENTERED];
  const ids = all
    .filter((entry) => entry.kind !== "system" && entry.kind !== "tools")
    .slice(0, -2)
    .map((entry) => entry.id);
  return merge(all, ids).concat(TAIL);
}

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false)
  );
}

function focusVisible(element: HTMLElement): boolean {
  try {
    return element.matches(":focus-visible");
  } catch {
    return true;
  }
}

function barePage(): boolean {
  return (
    typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1"
  );
}

export default defineComponent({
  name: "DzPage",
  setup() {
    const entries = shallowRef<ContextEntry[]>(
      barePage() ? OPENING : reducedMotion() ? reducedSeed() : OPENING,
    );
    const compacting = shallowRef<string[]>([]);
    const paused = shallowRef(false);
    let index = 0;
    let stopped = false;
    const timers: number[] = [];

    const compact = () => {
      const ids = entries.value
        .filter((entry) => entry.kind !== "system" && entry.kind !== "tools")
        .slice(0, -2)
        .map((entry) => entry.id);
      if (ids.length < 2 || compacting.value.length > 0) return;
      compacting.value = ids;
      timers.push(
        window.setTimeout(
          () => {
            entries.value = merge(entries.value, ids);
            compacting.value = [];
          },
          reducedMotion() ? 0 : COMPACT_MS,
        ),
      );
    };

    watch(
      [compacting, entries, paused],
      () => {
        if (barePage() || stopped || reducedMotion()) return;
        if (paused.value || compacting.value.length > 0) return;
        const at = index;
        const delay =
          at >= ENTERED.length + TAIL.length ? RESET_MS : at === 0 ? FIRST_MS : APPEND_MS;
        const timer = window.setTimeout(() => {
          if (stopped) return;
          const used = entries.value.reduce((sum, entry) => sum + entry.tokens, 0);
          if (used >= LIMIT * THRESHOLD) {
            compact();
            return;
          }
          const next = at < ENTERED.length ? ENTERED[at] : TAIL[at - ENTERED.length];
          if (!next) {
            index = 0;
            entries.value = OPENING;
            return;
          }
          index = at + 1;
          entries.value = [...entries.value, next];
        }, delay);
        timers.push(timer);
        return () => window.clearTimeout(timer);
      },
      { immediate: true, flush: "post" },
    );

    onScopeDispose(() => {
      for (const timer of timers) window.clearTimeout(timer);
    });

    const stop = () => {
      stopped = true;
    };

    return () =>
      h(
        "div",
        {
          class: "gallery-stack",
          onPointerdownCapture: stop,
          onKeydownCapture: stop,
          onFocusin: (event: FocusEvent) => {
            if (event.target instanceof HTMLElement && focusVisible(event.target))
              paused.value = true;
            else paused.value = false;
          },
          onFocusout: (event: FocusEvent) => {
            const next = event.relatedTarget instanceof Node ? event.relatedTarget : null;
            if (!(event.currentTarget as Element | null)?.contains(next)) paused.value = false;
          },
        },
        [
          h(ContextCompaction, {
            entries: entries.value,
            limit: LIMIT,
            threshold: THRESHOLD,
            compacting: compacting.value,
            title: "Fix the cart total",
            model: "Qwen 4 Pro",
            onCompact: compact,
          }),
        ],
      );
  },
});
