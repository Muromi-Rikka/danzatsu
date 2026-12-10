import { Toggle } from "@danzatsu/agent-ui-solid/toggle";

export default function Example() {
  return (
    <div style={{ display: "flex", "align-items": "center", gap: "8px" }}>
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
