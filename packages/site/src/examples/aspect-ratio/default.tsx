import { AspectRatio } from "@danzatsu/agent-ui/aspect-ratio";

export default function Example() {
  return (
    <AspectRatio
      ratio={16 / 9}
      style={{
        maxWidth: 360,
        borderRadius: 8,
        background: "#f4f4f5",
        display: "grid",
        placeItems: "center",
      }}
    >
      <span style={{ fontSize: 14, color: "rgba(0, 0, 0, 0.45)" }}>16 : 9 preview</span>
    </AspectRatio>
  );
}
