import { Switch } from "@danzatsu/agent-ui-solid/switch";

export default function Example() {
  return (
    <div style={{ display: "grid", gap: "12px", width: "320px" }}>
      <div
        style={{
          display: "flex",
          "align-items": "center",
          "justify-content": "space-between",
          gap: "12px",
        }}
      >
        <span>Notify me when a run finishes</span>
        <Switch defaultChecked aria-label="Notify me when a run finishes" />
      </div>
      <div
        style={{
          display: "flex",
          "align-items": "center",
          "justify-content": "space-between",
          gap: "12px",
        }}
      >
        <span>Stream intermediate output</span>
        <Switch aria-label="Stream intermediate output" />
      </div>
    </div>
  );
}
