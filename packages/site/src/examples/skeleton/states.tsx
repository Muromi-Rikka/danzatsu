import { Skeleton } from "@danzatsu/agent-ui/skeleton";

export default function Example() {
  return (
    <div style={{ display: "flex", gap: 12, width: 320 }}>
      <Skeleton style={{ width: 40, height: 40, borderRadius: 9999, flexShrink: 0 }} />
      <div style={{ display: "grid", gap: 8, flex: 1 }}>
        <Skeleton style={{ height: 16, width: "60%" }} />
        <Skeleton style={{ height: 16 }} />
        <Skeleton style={{ height: 64, marginTop: 4 }} />
      </div>
    </div>
  );
}
