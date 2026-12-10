import { defineComponent, h, shallowRef } from "vue";
import {
  FlowBuilder,
  type FlowStep,
  type FlowTemplate,
} from "@danzatsu/agent-ui-blocks-vue/flow-builder";

const TRIGGERS: FlowTemplate[] = [
  { kind: "trigger", icon: "schedule", title: "On a schedule", detail: "Repeats" },
  { kind: "trigger", icon: "form", title: "New form entry", detail: "Signup" },
  { kind: "trigger", icon: "mail", title: "Email arrives", detail: "Inbox" },
];

const TEMPLATES: FlowTemplate[] = [
  { kind: "agent", title: "Summarize with an agent", detail: "Agent" },
  { kind: "action", icon: "mail", title: "Send an email", detail: "Gmail" },
  { kind: "wait", title: "Wait a day", detail: "1 day" },
];

export default defineComponent({
  name: "Example",
  setup() {
    const steps = shallowRef<FlowStep[]>([]);
    return () =>
      h("div", { style: { width: "560px", maxWidth: "100%" } }, [
        h(FlowBuilder, {
          name: "New workflow",
          steps: steps.value,
          triggers: TRIGGERS,
          templates: TEMPLATES,
          onStepsChange: (next: FlowStep[]) => (steps.value = next),
        }),
      ]);
  },
});
