import { Separator } from "@danzatsu/agent-ui-solid/separator";

export default function Example() {
  return (
    <div style={{ display: "grid", gap: "12px", width: "280px" }}>
      <div
        style={{
          display: "flex",
          "align-items": "center",
          gap: "12px",
          "min-height": "48px",
        }}
      >
        <span>Runs</span>
        <Separator orientation="vertical" decorative={false} />
        <span>Costs</span>
      </div>
      <Separator />
      <span>Sources</span>
    </div>
  );
}
