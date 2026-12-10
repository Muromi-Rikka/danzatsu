import { Switch } from "@danzatsu/agent-ui/switch";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: 14, width: "100%", maxWidth: 420 }}>
      <div style={{ fontSize: 15, fontWeight: 600 }}>Notifications</div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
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
          gap: 16,
        }}
      >
        <span>Stream intermediate output</span>
        <Switch defaultChecked aria-label="Stream intermediate output" />
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
        }}
      >
        <span>Email a weekly digest</span>
        <Switch aria-label="Email a weekly digest" />
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
        }}
      >
        <span>Managed by your admin</span>
        <Switch defaultChecked disabled aria-label="Managed by your admin" />
      </div>
    </div>
  );
}
