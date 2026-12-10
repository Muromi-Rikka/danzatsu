import { Switch } from "@danzatsu/agent-ui/switch";

export default function Example() {
  return (
    <div style={{ display: "grid", gap: 12, width: 320 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <span>Notify me when a run finishes</span>
        <Switch defaultChecked aria-label="Notify me when a run finishes" />
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <span>Stream intermediate output</span>
        <Switch aria-label="Stream intermediate output" />
      </div>
    </div>
  );
}
