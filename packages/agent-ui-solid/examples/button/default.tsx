import { Button } from "@danzatsu/agent-ui-solid/button";

export default function Example() {
  return (
    <div style={{ display: "flex", gap: "12px", "align-items": "center", "flex-wrap": "wrap" }}>
      <Button>Run the task</Button>
      <Button variant="outline">Review changes</Button>
      <Button variant="ghost">Cancel</Button>
    </div>
  );
}
