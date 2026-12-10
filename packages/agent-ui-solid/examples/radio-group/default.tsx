import { RadioGroup, RadioGroupItem } from "@danzatsu/agent-ui-solid/radio-group";

export default function Example() {
  return (
    <RadioGroup
      defaultValue="ask"
      aria-label="Tool approvals"
      style={{ display: "grid", gap: "12px", width: "320px" }}
    >
      <div style={{ display: "flex", "align-items": "center", gap: "10px" }}>
        <RadioGroupItem value="auto" aria-label="Auto-approve reads" />
        <span>Auto-approve reads</span>
      </div>
      <div style={{ display: "flex", "align-items": "center", gap: "10px" }}>
        <RadioGroupItem value="ask" aria-label="Ask before every write" />
        <span>Ask before every write</span>
      </div>
      <div style={{ display: "flex", "align-items": "center", gap: "10px" }}>
        <RadioGroupItem value="deny" aria-label="Deny writes" />
        <span>Deny writes</span>
      </div>
    </RadioGroup>
  );
}
