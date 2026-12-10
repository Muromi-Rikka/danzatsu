import { Textarea } from "@danzatsu/agent-ui/textarea";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: 12, width: "100%", maxWidth: 480 }}>
      <Textarea
        aria-label="Task instructions"
        placeholder="What should the agent do next?"
        rows={5}
      />
    </div>
  );
}
