import { createSignal } from "solid-js";
import {
  FlowBuilder,
  type FlowStep,
  type FlowTemplate,
} from "@danzatsu/agent-ui-blocks-solid/flow-builder";

const START: FlowStep[] = [
  { id: "t", kind: "trigger", icon: "schedule", title: "Every Monday", detail: "9:00" },
];

const TEMPLATES: FlowTemplate[] = [
  { kind: "agent", title: "Summarize the week", detail: "Agent" },
  { kind: "action", icon: "slack", title: "Post to #team", detail: "Slack" },
  { kind: "branch", title: "Anything urgent?", paths: ["Urgent", "Quiet week"] },
];

export default function Example() {
  const [steps, setSteps] = createSignal<FlowStep[]>(START);
  return (
    <div style={{ width: "560px", "max-width": "100%" }}>
      <FlowBuilder
        name="Weekly digest"
        steps={steps()}
        templates={TEMPLATES}
        onStepsChange={setSteps}
      />
    </div>
  );
}
