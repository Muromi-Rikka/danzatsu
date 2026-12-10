import { useState } from "react";
import { AgentPlan } from "@danzatsu/agent-ui-blocks/agent-plan";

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

export default function Example() {
  const [result, setResult] = useState<string | null>(null);

  return (
    <div style={{ display: "grid", gap: 12, width: "100%", maxWidth: 480 }}>
      <AgentPlan
        title="Clean up the CRM"
        defaultSteps={DEFAULT_STEPS}
        onRun={(steps) =>
          setResult(
            `Read back ${steps.length} steps: ${steps.map((step) => step.title).join(" → ")}`,
          )
        }
      />
      {result && <p style={{ margin: 0 }}>{result}</p>}
    </div>
  );
}
