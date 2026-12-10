import { Skeleton } from "@danzatsu/agent-ui-solid/skeleton";

export default function Example() {
  return (
    <div style={{ display: "grid", gap: "8px", width: "240px" }}>
      <Skeleton style={{ height: "16px" }} />
      <Skeleton style={{ height: "16px", width: "70%" }} />
    </div>
  );
}
