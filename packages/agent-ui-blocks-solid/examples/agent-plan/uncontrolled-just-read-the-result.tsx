import { Show, createSignal } from "solid-js";
import { AgentPlan } from "@danzatsu/agent-ui-blocks-solid/agent-plan";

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
  const [result, setResult] = createSignal<string | null>(null);

  return (
    <div style={{ display: "grid", gap: "12px", width: "100%", "max-width": "480px" }}>
      <AgentPlan
        title="Clean up the CRM"
        defaultSteps={DEFAULT_STEPS}
        onRun={(steps) =>
          setResult(
            `Read back ${steps.length} steps: ${steps.map((step) => step.title).join(" → ")}`,
          )
        }
      />
      <Show when={result()}>{(value) => <p style={{ margin: "0" }}>{value()}</p>}</Show>
    </div>
  );
}
