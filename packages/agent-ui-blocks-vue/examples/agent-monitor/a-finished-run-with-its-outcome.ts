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
    label: "Built the preview in 41s",
    tool: "Terminal",
    kind: "run",
    state: "done",
    took: 2600,
    output: "npm run build && npm run smoke",
  },
  {
    id: "tag",
    label: "Published v3.2.0",
    tool: "GitHub",
    kind: "run",
    state: "done",
    took: 1600,
    output: "gh release create v3.2.0 --latest",
  },
  {
    id: "post",
    label: "Announced in #releases",
    tool: "Slack",
    kind: "web",
    state: "done",
    took: 1300,
    output: "#releases",
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    const logOpen = ref(false);

    return () =>
      h("div", { style: { display: "grid", gap: "10px", width: "100%", maxWidth: "440px" } }, [
        h(AgentMonitor, {
          state: "finished",
          agent: { name: "Release agent", role: "web-app v3.2" },
          steps: STEPS,
          outcome: {
            added: 1180,
            removed: 402,
            files: 23,
            note: "v3.2.0 is live · 14 changes",
          },
          cost: 0.079,
          onOpenLog: () => {
            logOpen.value = !logOpen.value;
          },
        }),
        logOpen.value
          ? h(
              "pre",
              {
                style: {
                  margin: "0",
                  fontSize: "12px",
                  lineHeight: 1.5,
                  whiteSpace: "pre-wrap",
                  fontFamily: "ui-monospace, monospace",
                },
              },
              STEPS.map((step) => `${step.tool}: ${step.output}`).join("\n"),
            )
          : null,
      ]);
  },
});
