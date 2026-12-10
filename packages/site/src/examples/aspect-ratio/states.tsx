import { AspectRatio } from "@danzatsu/agent-ui/aspect-ratio";

export default function Example() {
  return (
    <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
      <AspectRatio
        ratio={1}
        style={{
          width: 140,
          borderRadius: 8,
          background: "#f4f4f5",
          display: "grid",
          placeItems: "center",
        }}
      >
        <span style={{ fontSize: 14, color: "rgba(0, 0, 0, 0.45)" }}>1 : 1</span>
      </AspectRatio>
      <AspectRatio
        ratio={4 / 3}
        style={{
          width: 200,
          borderRadius: 8,
          background: "#f4f4f5",
          display: "grid",
          placeItems: "center",
        }}
      >
        <span style={{ fontSize: 14, color: "rgba(0, 0, 0, 0.45)" }}>4 : 3</span>
      </AspectRatio>
    </div>
  );
}
