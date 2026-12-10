import { Textarea } from "@danzatsu/agent-ui-solid/textarea";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: "12px", width: "100%", "max-width": "480px" }}>
      <Textarea
        aria-label="Task instructions"
        placeholder="What should the agent do next?"
        rows={5}
      />
    </div>
  );
}
