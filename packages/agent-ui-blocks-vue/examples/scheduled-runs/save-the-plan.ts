import { defineComponent, h, shallowRef } from "vue";
import {
  ScheduledRuns,
  type ScheduledPart,
  type ScheduledTask,
} from "@danzatsu/agent-ui-blocks-vue/scheduled-runs";

const TASKS: ScheduledTask[] = [
  {
    id: "prs",
    title: "Review open pull requests",
    usage: 45,
    agent: "Claude Code",
    logo: "github",
    at: { day: 0, session: 0 },
    detail: "Read every PR against the checklist",
  },
  {
    id: "oauth",
    title: "Migrate auth to OAuth 2.1",
    usage: 60,
    agent: "Claude Code",
    logo: "github",
    detail: "Move every login to PKCE and keep old tokens working",
  },
  {
    id: "flaky",
    title: "Fix the flaky checkout suite",
    usage: 35,
    agent: "Codex",
    logo: "github",
    detail: "Find why 12 tests fail one run in twenty",
  },
  {
    id: "support",
    title: "Cluster support tickets",
    usage: 40,
    agent: "Gemini CLI",
    logo: "slack",
    detail: "Group the week's tickets into themes",
  },
  {
    id: "changelog",
    title: "November changelog",
    usage: 25,
    agent: "Gemini CLI",
    logo: "notion",
    detail: "Everything merged since November 1",
  },
];

const AGENTS = [
  { name: "Claude Code", logo: "claude" },
  { name: "Codex", logo: "openai" },
  { name: "Gemini CLI", logo: "gemini" },
];

/** `onScheduled` hands the finished week to your own save call. */
export default defineComponent({
  name: "Example",
  setup() {
    const saved = shallowRef<{ blocks: number; usage: number } | null>(null);

    const save = (parts: ScheduledPart[]) => {
      saved.value = {
        blocks: parts.length,
        usage: parts.reduce((sum, part) => sum + part.usage, 0),
      };
    };

    return () =>
      h("div", { style: { display: "grid", gap: "10px", width: "100%" } }, [
        h(ScheduledRuns, {
          tasks: TASKS,
          days: ["Mon", "Tue", "Wed"],
          sessions: ["07:00", "12:00", "17:00"],
          agents: AGENTS,
          autoRun: 900,
          onScheduled: save,
        }),
        h("p", { style: { display: "grid", gap: "4px", padding: "0 4px" } }, [
          saved.value === null
            ? "Waiting for the auto-schedule…"
            : `Saved ${saved.value.blocks} blocks · ${saved.value.usage} minutes booked`,
        ]),
      ]);
  },
});
