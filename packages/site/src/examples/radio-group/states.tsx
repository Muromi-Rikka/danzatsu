import { RadioGroup, RadioGroupItem } from "@danzatsu/agent-ui/radio-group";

export default function Example() {
  return (
    <div style={{ display: "grid", gap: 20, width: 320 }}>
      <RadioGroup defaultValue="weekly" aria-label="Report cadence">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <RadioGroupItem value="daily" aria-label="Daily digest" />
          <span>Daily digest</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <RadioGroupItem value="weekly" aria-label="Weekly summary" />
          <span>Weekly summary</span>
        </div>
      </RadioGroup>
      <RadioGroup defaultValue="weekly" disabled aria-label="Locked report cadence">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <RadioGroupItem value="daily" aria-label="Daily digest" />
          <span>Daily digest</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <RadioGroupItem value="weekly" aria-label="Weekly summary" />
          <span>Weekly summary</span>
        </div>
      </RadioGroup>
    </div>
  );
}
