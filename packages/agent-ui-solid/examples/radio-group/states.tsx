import { RadioGroup, RadioGroupItem } from "@danzatsu/agent-ui-solid/radio-group";

export default function Example() {
  return (
    <div style={{ display: "grid", gap: "20px", width: "320px" }}>
      <RadioGroup defaultValue="weekly" aria-label="Report cadence">
        <div style={{ display: "flex", "align-items": "center", gap: "10px" }}>
          <RadioGroupItem value="daily" aria-label="Daily digest" />
          <span>Daily digest</span>
        </div>
        <div style={{ display: "flex", "align-items": "center", gap: "10px" }}>
          <RadioGroupItem value="weekly" aria-label="Weekly summary" />
          <span>Weekly summary</span>
        </div>
      </RadioGroup>
      <RadioGroup defaultValue="weekly" disabled aria-label="Locked report cadence">
        <div style={{ display: "flex", "align-items": "center", gap: "10px" }}>
          <RadioGroupItem value="daily" aria-label="Daily digest" />
          <span>Daily digest</span>
        </div>
        <div style={{ display: "flex", "align-items": "center", gap: "10px" }}>
          <RadioGroupItem value="weekly" aria-label="Weekly summary" />
          <span>Weekly summary</span>
        </div>
      </RadioGroup>
    </div>
  );
}
