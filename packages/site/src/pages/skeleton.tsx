import { Skeleton } from "@danzatsu/agent-ui/skeleton";

export default function Page() {
  return (
    <div
      style={{
        display: "grid",
        gap: 12,
        width: "100%",
        maxWidth: 420,
        padding: 16,
        border: "1px solid var(--dz-border, #e5e5e5)",
        borderRadius: 10,
      }}
    >
      <div style={{ display: "flex", gap: 12 }}>
        <Skeleton style={{ width: 44, height: 44, borderRadius: 9999, flexShrink: 0 }} />
        <div style={{ display: "grid", gap: 8, flex: 1 }}>
          <Skeleton style={{ height: 18, width: "55%" }} />
          <Skeleton style={{ height: 18, width: "80%" }} />
        </div>
      </div>
      <Skeleton style={{ height: 72, marginTop: 4 }} />
      <div style={{ display: "flex", gap: 8 }}>
        <Skeleton style={{ height: 32, width: 96 }} />
        <Skeleton style={{ height: 32, width: 96 }} />
      </div>
    </div>
  );
}
