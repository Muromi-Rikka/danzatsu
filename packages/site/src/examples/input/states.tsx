import { useState } from "react";
import { Input } from "@danzatsu/agent-ui/input";

export default function Example() {
  const [value, setValue] = useState("Review PR #482");

  return (
    <div style={{ display: "grid", gap: 12, maxWidth: 320 }}>
      <Input aria-label="Task" value={value} onValueChange={(next) => setValue(next)} />
      <Input aria-label="Queued task" defaultValue="Queued behind two runs" disabled />
    </div>
  );
}
