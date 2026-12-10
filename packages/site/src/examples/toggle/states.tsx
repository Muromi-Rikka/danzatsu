import { Toggle } from "@danzatsu/agent-ui/toggle";

export default function Example() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <Toggle variant="outline" size="sm" defaultPressed>
        Small
      </Toggle>
      <Toggle variant="outline" size="lg">
        Large
      </Toggle>
      <Toggle variant="outline" disabled>
        Disabled
      </Toggle>
    </div>
  );
}
