import { Button } from "@danzatsu/agent-ui/button";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: 20 }}>
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <Button>Run the task</Button>
        <Button variant="secondary">Queue</Button>
        <Button variant="outline">Review changes</Button>
        <Button variant="ghost">Cancel</Button>
        <Button variant="link">Open the log</Button>
        <Button variant="destructive">Delete run</Button>
      </div>
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <Button size="xs">Extra small</Button>
        <Button size="sm">Small</Button>
        <Button>Default</Button>
        <Button size="lg">Large</Button>
        <Button size="icon" aria-label="Add a run">
          +
        </Button>
        <Button size="icon-sm" variant="outline" aria-label="Settings">
          ⚙
        </Button>
      </div>
    </div>
  );
}
