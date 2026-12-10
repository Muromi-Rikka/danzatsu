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
        <span>Compact size</span>
        <Switch size="sm" defaultChecked aria-label="Compact size" />
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <span>Compact size, off</span>
        <Switch size="sm" aria-label="Compact size, off" />
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <span>Managed by your admin</span>
        <Switch defaultChecked disabled aria-label="Managed by your admin" />
      </div>
    </div>
  );
}
