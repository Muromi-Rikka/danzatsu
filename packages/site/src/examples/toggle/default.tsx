import { Toggle } from "@danzatsu/agent-ui/toggle";

export default function Example() {
  return (
    <div style={{ display: "flex", gap: 8 }}>
      <Toggle defaultPressed>Bold</Toggle>
      <Toggle>Italic</Toggle>
    </div>
  );
}
