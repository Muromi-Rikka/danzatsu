import { Checkbox } from "@danzatsu/agent-ui/checkbox";

export default function Example() {
  return (
    <div style={{ display: "grid", gap: 10, width: 320 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <Checkbox checked="indeterminate" aria-label="Select all tasks in this run" />
        <span>Select all tasks in this run</span>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <Checkbox defaultChecked disabled aria-label="Locked by workspace policy" />
        <span>Locked by workspace policy</span>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <Checkbox disabled aria-label="Available on Enterprise only" />
        <span>Available on Enterprise only</span>
      </div>
    </div>
  );
}
