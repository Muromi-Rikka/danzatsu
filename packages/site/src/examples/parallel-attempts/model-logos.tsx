import { ParallelAttempts, type Attempt } from "@danzatsu/agent-ui-blocks/parallel-attempts";

const CLAUDE_ICON = (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.4" />
    <path d="M7 15c2-4 4-6 5-6s3 2 5 6" fill="none" stroke="currentColor" strokeWidth="1.4" />
  </svg>
);

const OPENAI_ICON = (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.4" />
    <circle cx="12" cy="12" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
  </svg>
);

const GEMINI_ICON = (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z" fill="currentColor" />
  </svg>
);

const ATTEMPTS: Attempt[] = [
  {
    id: "a",
    name: "Claude Opus 5.5",
    approach: "Read the test, patch the timer mock",
    icon: CLAUDE_ICON,
    status: "done",
    score: 94,
    note: "Passes 20/20, tightest diff",
    took: 74_000,
    cost: 0.021,
  },
  {
    id: "b",
    name: "GPT-6 Sol",
    approach: "Rewrite the suite around fake timers",
    icon: OPENAI_ICON,
    status: "done",
    score: 88,
    note: "Passes 20/20, larger diff",
    took: 61_000,
    cost: 0.014,
  },
  {
    id: "c",
    name: "Gemini 3.8 Pro",
    approach: "Retry the flaky assertion",
    icon: GEMINI_ICON,
    status: "failed",
    note: "Still flaky on CI",
    took: 22_000,
    cost: 0.004,
  },
];

export default function Example() {
  return (
    <div style={{ width: 620, maxWidth: "100%" }}>
      <ParallelAttempts attempts={ATTEMPTS} title="Best of 3" task="Fix the flaky checkout test" />
    </div>
  );
}
