import { Switch } from "@danzatsu/agent-ui-solid/switch";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: "14px", width: "100%", "max-width": "420px" }}>
      <div style={{ "font-size": "15px", "font-weight": 600 }}>Notifications</div>
      <div
        style={{
          display: "flex",
          "align-items": "center",
          "justify-content": "space-between",
          gap: "16px",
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
          gap: "16px",
        }}
      >
        <span>Stream intermediate output</span>
        <Switch defaultChecked aria-label="Stream intermediate output" />
      </div>
      <div
        style={{
          display: "flex",
          "align-items": "center",
          "justify-content": "space-between",
          gap: "16px",
        }}
      >
        <span>Email a weekly digest</span>
        <Switch aria-label="Email a weekly digest" />
      </div>
      <div
        style={{
          display: "flex",
          "align-items": "center",
          "justify-content": "space-between",
          gap: "16px",
        }}
      >
        <span>Managed by your admin</span>
        <Switch defaultChecked disabled aria-label="Managed by your admin" />
      </div>
    </div>
  );
}
