import { Skeleton } from "@danzatsu/agent-ui-solid/skeleton";

export default function Page() {
  return (
    <div
      style={{
        display: "grid",
        gap: "12px",
        width: "100%",
        "max-width": "420px",
        padding: "16px",
        border: "1px solid var(--dz-border, #e5e5e5)",
        "border-radius": "10px",
      }}
    >
      <div style={{ display: "flex", gap: "12px" }}>
        <Skeleton
          style={{ width: "44px", height: "44px", "border-radius": "9999px", "flex-shrink": 0 }}
        />
        <div style={{ display: "grid", gap: "8px", flex: 1 }}>
          <Skeleton style={{ height: "18px", width: "55%" }} />
          <Skeleton style={{ height: "18px", width: "80%" }} />
        </div>
      </div>
      <Skeleton style={{ height: "72px", "margin-top": "4px" }} />
      <div style={{ display: "flex", gap: "8px" }}>
        <Skeleton style={{ height: "32px", width: "96px" }} />
        <Skeleton style={{ height: "32px", width: "96px" }} />
      </div>
    </div>
  );
}
