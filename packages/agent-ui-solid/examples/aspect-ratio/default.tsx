import { AspectRatio } from "@danzatsu/agent-ui-solid/aspect-ratio";

export default function Example() {
  return (
    <AspectRatio
      ratio={16 / 9}
      style={{
        "max-width": "360px",
        "border-radius": "8px",
        background: "#f4f4f5",
        display: "grid",
        "place-items": "center",
      }}
    >
      <span style={{ "font-size": "14px", color: "rgba(0, 0, 0, 0.45)" }}>16 : 9 preview</span>
    </AspectRatio>
  );
}
