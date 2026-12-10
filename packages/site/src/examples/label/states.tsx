import { Label } from "@danzatsu/agent-ui/label";

export default function Example() {
  return (
    <div style={{ display: "grid", gap: 8, maxWidth: 320 }}>
      <Label htmlFor="work-email">Work email (required)</Label>
      <Label htmlFor="team-name">Team</Label>
      <Label aria-disabled="true">Archived project</Label>
    </div>
  );
}
