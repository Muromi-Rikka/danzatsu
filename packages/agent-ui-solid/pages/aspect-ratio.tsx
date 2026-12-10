import { AspectRatio } from "@danzatsu/agent-ui-solid/aspect-ratio";

export default function Page() {
  return (
    <AspectRatio
      ratio={16 / 9}
      style={{
        width: "100%",
        "max-width": "480px",
        "border-radius": "10px",
        background: "#f4f4f5",
        display: "grid",
        "place-items": "center",
      }}
    >
      <div style={{ display: "grid", gap: "6px", "justify-items": "center" }}>
        <span style={{ "font-size": "16px", "font-weight": 600 }}>Run preview</span>
        <span style={{ "font-size": "14px", color: "rgba(0, 0, 0, 0.45)" }}>16 : 9</span>
      </div>
    </AspectRatio>
  );
}
