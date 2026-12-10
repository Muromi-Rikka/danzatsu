import { defineComponent, h } from "vue";
import { ScheduledRuns, type ScheduledTask } from "@danzatsu/agent-ui-blocks-vue/scheduled-runs";

const TASKS: ScheduledTask[] = [
  {
    id: "react-19",
    title: "Upgrade to React 19",
    usage: 30,
    agent: "Claude Code",
    logo: "github",
    detail: "Bump every package and fix the breaking changes",
    at: { day: 0, session: 0 },
    stats: [
      { label: "48 files changed", value: "48", glyph: "file" },
      { label: "1 pull request", value: "1", glyph: "pr" },
    ],
  },
  {
    id: "metrics",
    title: "Q4 metrics report",
    usage: 40,
    agent: "Claude Code",
    logo: "drive",
    detail: "Signups, activation and churn with a summary for the board",
    at: { day: 0, session: 1 },
    stats: [{ label: "6 sheets", value: "6", glyph: "file" }],
  },
  {
    id: "triage",
    title: "Triage 120 open issues",
    usage: 25,
    agent: "Codex",
    logo: "linear",
    detail: "Label, size and route every issue older than 30 days",
    at: { day: 1, session: 0 },
    stats: [{ label: "120 issues", value: "120", glyph: "issue" }],
  },
  {
    id: "oauth",
    title: "Migrate auth to OAuth 2.1",
    usage: 60,
    agent: "Claude Code",
    logo: "github",
    detail: "Move every login to PKCE and keep the old tokens working",
    stats: [{ label: "63 files changed", value: "63", glyph: "file" }],
  },
  {
    id: "flaky",
    title: "Fix the flaky checkout suite",
    usage: 35,
    agent: "Claude Code",
    logo: "github",
    detail: "Find why 12 tests fail one run in twenty",
    stats: [{ label: "12 flaky tests", value: "12", glyph: "check" }],
  },
  {
    id: "support",
    title: "Support themes for October",
    usage: 45,
    agent: "Gemini CLI",
    logo: "slack",
    detail: "Cluster 480 tickets into themes, with quotes for each",
    stats: [{ label: "480 tickets", value: "480", glyph: "comment" }],
  },
];

const AGENTS = [
  { name: "Claude Code", logo: "claude" },
  { name: "Codex", logo: "openai" },
  { name: "Gemini CLI", logo: "gemini" },
];

/** `autoRun` places the stacked tasks one by one; `loop` replays the plan. */
export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(ScheduledRuns, {
        tasks: TASKS,
        days: ["Mon", "Tue", "Wed"],
        sessions: ["07:00", "12:00", "17:00"],
        now: { day: 0, session: 0 },
        agents: AGENTS,
        note: "5-hour sessions",
        autoRun: true,
        loop: true,
      });
  },
});
