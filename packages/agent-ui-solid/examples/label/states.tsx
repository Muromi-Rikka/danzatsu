import { Label } from "@danzatsu/agent-ui-solid/label";

export default function Example() {
  return (
    <div style={{ display: "grid", gap: "8px", "max-width": "320px" }}>
      <Label for="work-email">Work email (required)</Label>
      <Label for="team-name">Team</Label>
      <Label aria-disabled="true">Archived project</Label>
    </div>
  );
}
