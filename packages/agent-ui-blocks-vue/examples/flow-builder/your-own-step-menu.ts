import { defineComponent, h, shallowRef } from "vue";
import {
  FlowBuilder,
  type FlowStep,
  type FlowTemplate,
} from "@danzatsu/agent-ui-blocks-vue/flow-builder";

const START: FlowStep[] = [
  { id: "t", kind: "trigger", icon: "schedule", title: "Every Monday", detail: "9:00" },
];

const TEMPLATES: FlowTemplate[] = [
  { kind: "agent", title: "Summarize the week", detail: "Agent" },
  { kind: "action", icon: "slack", title: "Post to #team", detail: "Slack" },
  { kind: "branch", title: "Anything urgent?", paths: ["Urgent", "Quiet week"] },
];

export default defineComponent({
  name: "Example",
  setup() {
    const steps = shallowRef<FlowStep[]>(START);
    return () =>
      h("div", { style: { width: "560px", maxWidth: "100%" } }, [
        h(FlowBuilder, {
          name: "Weekly digest",
          steps: steps.value,
          templates: TEMPLATES,
          onStepsChange: (next: FlowStep[]) => (steps.value = next),
        }),
      ]);
  },
});
