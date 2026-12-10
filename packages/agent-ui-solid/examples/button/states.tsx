import { Button } from "@danzatsu/agent-ui-solid/button";

export default function Example() {
  return (
    <div style={{ display: "flex", gap: "12px", "align-items": "center", "flex-wrap": "wrap" }}>
      <Button size="xs">Extra small</Button>
      <Button size="sm">Small</Button>
      <Button size="lg">Large</Button>
      <Button variant="destructive">Delete run</Button>
      <Button variant="secondary" disabled>
        Disabled
      </Button>
      <Button variant="outline" size="icon" aria-label="Add a run">
        +
      </Button>
    </div>
  );
}
