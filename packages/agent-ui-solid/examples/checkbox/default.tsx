import { Checkbox } from "@danzatsu/agent-ui-solid/checkbox";

export default function Example() {
  return (
    <div style={{ display: "grid", gap: "10px", width: "320px" }}>
      <div style={{ display: "flex", "align-items": "center", gap: "10px" }}>
        <Checkbox defaultChecked aria-label="Stream tokens as they arrive" />
        <span>Stream tokens as they arrive</span>
      </div>
      <div style={{ display: "flex", "align-items": "center", gap: "10px" }}>
        <Checkbox aria-label="Ask before running a tool" />
        <span>Ask before running a tool</span>
      </div>
    </div>
  );
}
