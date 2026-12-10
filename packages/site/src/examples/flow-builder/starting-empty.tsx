import { useState } from "react";
import {
  FlowBuilder,
  type FlowStep,
  type FlowTemplate,
} from "@danzatsu/agent-ui-blocks/flow-builder";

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

export default function Example() {
  const [steps, setSteps] = useState<FlowStep[]>([]);
  return (
    <div style={{ width: 560, maxWidth: "100%" }}>
      <FlowBuilder
        name="New workflow"
        steps={steps}
        triggers={TRIGGERS}
        templates={TEMPLATES}
        onStepsChange={setSteps}
      />
    </div>
  );
}
