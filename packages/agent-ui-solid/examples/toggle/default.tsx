import { Toggle } from "@danzatsu/agent-ui-solid/toggle";

export default function Example() {
  return (
    <div style={{ display: "flex", gap: "8px" }}>
      <Toggle defaultPressed>Bold</Toggle>
      <Toggle>Italic</Toggle>
    </div>
  );
}
