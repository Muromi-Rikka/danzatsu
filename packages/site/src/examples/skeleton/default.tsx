import { Skeleton } from "@danzatsu/agent-ui/skeleton";

export default function Example() {
  return (
    <div style={{ display: "grid", gap: 8, width: 240 }}>
      <Skeleton style={{ height: 16 }} />
      <Skeleton style={{ height: 16, width: "70%" }} />
    </div>
  );
}
