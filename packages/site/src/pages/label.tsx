import { Label } from "@danzatsu/agent-ui/label";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: 14, width: "100%", maxWidth: 420 }}>
      <Label htmlFor="run-name">Run name</Label>
      <Label htmlFor="run-agent">Agent</Label>
      <Label htmlFor="run-scope">Scope (required)</Label>
      <Label aria-disabled="true">Archived project</Label>
    </div>
  );
}
