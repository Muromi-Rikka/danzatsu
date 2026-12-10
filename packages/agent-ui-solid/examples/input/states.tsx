import { createSignal } from "solid-js";
import { Input } from "@danzatsu/agent-ui-solid/input";

export default function Example() {
  const [value, setValue] = createSignal("Review PR #482");

  return (
    <div style={{ display: "grid", gap: "12px", "max-width": "320px" }}>
      <Input aria-label="Task" value={value()} onValueChange={(next) => setValue(next)} />
      <Input aria-label="Queued task" defaultValue="Queued behind two runs" disabled />
    </div>
  );
}
