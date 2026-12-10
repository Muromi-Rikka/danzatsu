import { Separator } from "@danzatsu/agent-ui-solid/separator";

export default function Example() {
  return (
    <div style={{ display: "grid", gap: "12px", width: "240px" }}>
      <span>Summary</span>
      <Separator />
      <span>Details</span>
    </div>
  );
}
