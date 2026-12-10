import { Label } from "@danzatsu/agent-ui-solid/label";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: "14px", width: "100%", "max-width": "420px" }}>
      <Label for="run-name">Run name</Label>
      <Label for="run-agent">Agent</Label>
      <Label for="run-scope">Scope (required)</Label>
      <Label aria-disabled="true">Archived project</Label>
    </div>
  );
}
