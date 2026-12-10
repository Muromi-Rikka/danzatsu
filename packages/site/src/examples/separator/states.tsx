import { Separator } from "@danzatsu/agent-ui/separator";

export default function Example() {
  return (
    <div style={{ display: "grid", gap: 12, width: 280 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 48 }}>
        <span>Runs</span>
        <Separator orientation="vertical" decorative={false} />
        <span>Costs</span>
      </div>
      <Separator />
      <span>Sources</span>
    </div>
  );
}
