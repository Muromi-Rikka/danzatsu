import { defineComponent, h, ref } from "vue";
import { AgentMonitor, type AgentRunStep } from "@danzatsu/agent-ui-blocks-vue/agent-monitor";

const STEPS: AgentRunStep[] = [
  {
    id: "issues",
    label: "Collected 14 issues",
    tool: "Linear",
    state: "done",
    took: 1700,
    output: "cycle:v3.2 status:done",
  },
  {
    id: "diff",
    label: "Compared 38 commits",
    tool: "GitHub",
    state: "done",
    took: 2300,
    output: "git log v3.1..main --oneline",
  },
  {
    id: "notes",
    label: "Drafted the release notes",
    tool: "Notion",
    state: "done",
    took: 2800,
    output: "Releases / v3.2",
  },
  {
    id: "build",
    label: "Building the preview",
    tool: "Terminal",
    kind: "run",
    state: "running",
    output: "npm run build && npm run smoke",
  },
  {
    id: "tag",
    label: "Publishing v3.2.0",
    tool: "GitHub",
    kind: "run",
    state: "queued",
    output: "gh release create v3.2.0 --latest",
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    const decision = ref<"waiting" | "allowed" | "declined">("waiting");

    return () =>
      h(AgentMonitor, {
        state:
          decision.value === "allowed"
            ? "running"
            : decision.value === "declined"
              ? "cancelled"
              : "waiting",
        agent: { name: "Release agent", role: "web-app v3.2" },
        steps: STEPS,
        cost: 0.024,
        ask:
          decision.value === "waiting"
            ? { title: "Ready to ship", command: "gh release create v3.2.0 --latest" }
            : undefined,
        onAllow: () => {
          decision.value = "allowed";
        },
        onDecline: () => {
          decision.value = "declined";
        },
        onOpenLog: () => {
          decision.value = "waiting";
        },
      });
  },
});
