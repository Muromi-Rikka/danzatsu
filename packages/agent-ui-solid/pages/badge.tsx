import { Badge } from "@danzatsu/agent-ui-solid/badge";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: "12px", width: "100%", "max-width": "420px" }}>
      <div style={{ display: "flex", "align-items": "center", "justify-content": "space-between" }}>
        <span style={{ "font-size": "15px", "font-weight": 600 }}>Background tasks</span>
        <Badge>3 waiting</Badge>
      </div>
      <div style={{ display: "flex", "align-items": "center", "justify-content": "space-between" }}>
        <span style={{ "font-size": "15px" }}>Billing sync</span>
        <Badge variant="destructive">Failed</Badge>
      </div>
      <div style={{ display: "flex", "align-items": "center", "justify-content": "space-between" }}>
        <span style={{ "font-size": "15px" }}>Usage page</span>
        <Badge variant="secondary">Running</Badge>
      </div>
      <div style={{ display: "flex", "align-items": "center", "justify-content": "space-between" }}>
        <span style={{ "font-size": "15px" }}>Evalkit docs</span>
        <Badge variant="outline">Done</Badge>
      </div>
    </div>
  );
}
