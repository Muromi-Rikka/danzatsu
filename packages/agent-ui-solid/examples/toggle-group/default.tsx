import { ToggleGroup, ToggleGroupItem } from "@danzatsu/agent-ui-solid/toggle-group";

export default function Example() {
  return (
    <ToggleGroup type="single" defaultValue="left" aria-label="Panel position">
      <ToggleGroupItem value="left">Left</ToggleGroupItem>
      <ToggleGroupItem value="center">Center</ToggleGroupItem>
      <ToggleGroupItem value="right">Right</ToggleGroupItem>
    </ToggleGroup>
  );
}
