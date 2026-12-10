import { Toggle } from "@danzatsu/agent-ui/toggle";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: 14, width: "100%", maxWidth: 420 }}>
      <div>
        <div style={{ fontSize: 15, fontWeight: 600 }}>Formatting</div>
        <div style={{ fontSize: 13, opacity: 0.6 }}>Applies to the selected answer.</div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <Toggle defaultPressed>Bold</Toggle>
        <Toggle>Italic</Toggle>
        <Toggle>Underline</Toggle>
        <Toggle variant="outline">Quote</Toggle>
        <Toggle variant="outline" disabled>
          Code
        </Toggle>
      </div>
    </div>
  );
}
