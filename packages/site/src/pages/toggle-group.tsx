import { ToggleGroup, ToggleGroupItem } from "@danzatsu/agent-ui/toggle-group";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: 20, width: "100%", maxWidth: 420 }}>
      <div style={{ display: "grid", gap: 8 }}>
        <div style={{ fontSize: 14, fontWeight: 600 }}>Dock position</div>
        <ToggleGroup type="single" defaultValue="right" aria-label="Dock position">
          <ToggleGroupItem value="left">Left</ToggleGroupItem>
          <ToggleGroupItem value="center">Center</ToggleGroupItem>
          <ToggleGroupItem value="right">Right</ToggleGroupItem>
        </ToggleGroup>
      </div>
      <div style={{ display: "grid", gap: 8 }}>
        <div style={{ fontSize: 14, fontWeight: 600 }}>Text actions</div>
        <ToggleGroup
          type="multiple"
          variant="outline"
          defaultValue={["bold"]}
          aria-label="Text actions"
        >
          <ToggleGroupItem value="bold">Bold</ToggleGroupItem>
          <ToggleGroupItem value="italic">Italic</ToggleGroupItem>
          <ToggleGroupItem value="underline">Underline</ToggleGroupItem>
        </ToggleGroup>
      </div>
    </div>
  );
}
