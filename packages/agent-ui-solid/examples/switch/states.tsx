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
        <span>Compact size</span>
        <Switch size="sm" defaultChecked aria-label="Compact size" />
      </div>
      <div
        style={{
          display: "flex",
          "align-items": "center",
          "justify-content": "space-between",
          gap: "12px",
        }}
      >
        <span>Compact size, off</span>
        <Switch size="sm" aria-label="Compact size, off" />
      </div>
      <div
        style={{
          display: "flex",
          "align-items": "center",
          "justify-content": "space-between",
          gap: "12px",
        }}
      >
        <span>Managed by your admin</span>
        <Switch defaultChecked disabled aria-label="Managed by your admin" />
      </div>
    </div>
  );
}
