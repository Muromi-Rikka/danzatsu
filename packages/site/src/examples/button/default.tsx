import { Button } from "@danzatsu/agent-ui/button";

export default function Example() {
  return (
    <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
      <Button>Run the task</Button>
      <Button variant="outline">Review changes</Button>
      <Button variant="ghost">Cancel</Button>
    </div>
  );
}
