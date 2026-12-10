import { Badge } from "@danzatsu/agent-ui/badge";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: 12, width: "100%", maxWidth: 420 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: 15, fontWeight: 600 }}>Background tasks</span>
        <Badge>3 waiting</Badge>
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: 15 }}>Billing sync</span>
        <Badge variant="destructive">Failed</Badge>
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: 15 }}>Usage page</span>
        <Badge variant="secondary">Running</Badge>
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: 15 }}>Evalkit docs</span>
        <Badge variant="outline">Done</Badge>
      </div>
    </div>
  );
}
