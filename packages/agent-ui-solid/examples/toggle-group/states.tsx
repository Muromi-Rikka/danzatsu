import { ToggleGroup, ToggleGroupItem } from "@danzatsu/agent-ui-solid/toggle-group";

export default function Example() {
  return (
    <ToggleGroup
      type="multiple"
      variant="outline"
      size="sm"
      defaultValue={["bold", "italic"]}
      aria-label="Text formatting"
    >
      <ToggleGroupItem value="bold">Bold</ToggleGroupItem>
      <ToggleGroupItem value="italic">Italic</ToggleGroupItem>
      <ToggleGroupItem value="underline">Underline</ToggleGroupItem>
    </ToggleGroup>
  );
}
