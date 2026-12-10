import { defineComponent, h, ref } from "vue";
import { AgentPlan, type PlanStep } from "@danzatsu/agent-ui-blocks-vue/agent-plan";

const DEFAULT_STEPS = [
  { id: "dupes", title: "Find duplicate contacts", tool: "crm.search" },
  {
    id: "merge",
    title: "Merge duplicates",
    detail: "Keeps the newest email and phone",
    tool: "crm.merge",
  },
  { id: "report", title: "Post a summary in #sales", tool: "slack.post" },
];

export default defineComponent({
  name: "Example",
  setup() {
    const result = ref<string | null>(null);

    return () =>
      h("div", { style: { display: "grid", gap: "12px", width: "100%", maxWidth: "480px" } }, [
        h(AgentPlan, {
          title: "Clean up the CRM",
          defaultSteps: DEFAULT_STEPS,
          onRun: (steps: PlanStep[]) => {
            result.value = `Read back ${steps.length} steps: ${steps.map((step) => step.title).join(" → ")}`;
          },
        }),
        result.value ? h("p", { style: { margin: "0" } }, result.value) : null,
      ]);
  },
});
