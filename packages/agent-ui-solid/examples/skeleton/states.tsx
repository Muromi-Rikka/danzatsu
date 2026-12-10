import { Skeleton } from "@danzatsu/agent-ui-solid/skeleton";

export default function Example() {
  return (
    <div style={{ display: "flex", gap: "12px", width: "320px" }}>
      <Skeleton
        style={{ width: "40px", height: "40px", "border-radius": "9999px", "flex-shrink": 0 }}
      />
      <div style={{ display: "grid", gap: "8px", flex: 1 }}>
        <Skeleton style={{ height: "16px", width: "60%" }} />
        <Skeleton style={{ height: "16px" }} />
        <Skeleton style={{ height: "64px", "margin-top": "4px" }} />
      </div>
    </div>
  );
}
