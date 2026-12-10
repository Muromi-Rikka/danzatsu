import { Toggle } from "@danzatsu/agent-ui-solid/toggle";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: "14px", width: "100%", "max-width": "420px" }}>
      <div>
        <div style={{ "font-size": "15px", "font-weight": 600 }}>Formatting</div>
        <div style={{ "font-size": "13px", opacity: 0.6 }}>Applies to the selected answer.</div>
      </div>
      <div style={{ display: "flex", "flex-wrap": "wrap", gap: "8px" }}>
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
