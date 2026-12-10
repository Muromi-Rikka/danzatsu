import { AspectRatio } from "@danzatsu/agent-ui-solid/aspect-ratio";

export default function Example() {
  return (
    <div style={{ display: "flex", "align-items": "flex-start", gap: "12px" }}>
      <AspectRatio
        ratio={1}
        style={{
          width: "140px",
          "border-radius": "8px",
          background: "#f4f4f5",
          display: "grid",
          "place-items": "center",
        }}
      >
        <span style={{ "font-size": "14px", color: "rgba(0, 0, 0, 0.45)" }}>1 : 1</span>
      </AspectRatio>
      <AspectRatio
        ratio={4 / 3}
        style={{
          width: "200px",
          "border-radius": "8px",
          background: "#f4f4f5",
          display: "grid",
          "place-items": "center",
        }}
      >
        <span style={{ "font-size": "14px", color: "rgba(0, 0, 0, 0.45)" }}>4 : 3</span>
      </AspectRatio>
    </div>
  );
}
