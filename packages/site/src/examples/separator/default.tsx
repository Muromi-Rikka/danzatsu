import { Separator } from "@danzatsu/agent-ui/separator";

export default function Example() {
  return (
    <div style={{ display: "grid", gap: 12, width: 240 }}>
      <span>Summary</span>
      <Separator />
      <span>Details</span>
    </div>
  );
}
