import { Checkbox } from "@danzatsu/agent-ui-solid/checkbox";

export default function Example() {
  return (
    <div style={{ display: "grid", gap: "10px", width: "320px" }}>
      <div style={{ display: "flex", "align-items": "center", gap: "10px" }}>
        <Checkbox checked="indeterminate" aria-label="Select all tasks in this run" />
        <span>Select all tasks in this run</span>
      </div>
      <div style={{ display: "flex", "align-items": "center", gap: "10px" }}>
        <Checkbox defaultChecked disabled aria-label="Locked by workspace policy" />
        <span>Locked by workspace policy</span>
      </div>
      <div style={{ display: "flex", "align-items": "center", gap: "10px" }}>
        <Checkbox disabled aria-label="Available on Enterprise only" />
        <span>Available on Enterprise only</span>
      </div>
    </div>
  );
}
