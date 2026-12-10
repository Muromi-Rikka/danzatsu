import { AspectRatio } from "@danzatsu/agent-ui/aspect-ratio";

export default function Page() {
  return (
    <AspectRatio
      ratio={16 / 9}
      style={{
        width: "100%",
        maxWidth: 480,
        borderRadius: 10,
        background: "var(--dz-subtle, #f4f4f5)",
        display: "grid",
        placeItems: "center",
      }}
    >
      <div style={{ display: "grid", gap: 6, justifyItems: "center" }}>
        <span style={{ fontSize: 16, fontWeight: 600 }}>Run preview</span>
        <span style={{ fontSize: 14, color: "var(--dz-muted, rgba(0, 0, 0, 0.45))" }}>16 : 9</span>
      </div>
    </AspectRatio>
  );
}
