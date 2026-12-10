import { Checkbox } from "@danzatsu/agent-ui/checkbox";

export default function Example() {
  return (
    <div style={{ display: "grid", gap: 10, width: 320 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <Checkbox defaultChecked aria-label="Stream tokens as they arrive" />
        <span>Stream tokens as they arrive</span>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <Checkbox aria-label="Ask before running a tool" />
        <span>Ask before running a tool</span>
      </div>
    </div>
  );
}
