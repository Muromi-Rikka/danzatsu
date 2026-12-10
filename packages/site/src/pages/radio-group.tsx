import { RadioGroup, RadioGroupItem } from "@danzatsu/agent-ui/radio-group";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: 14, width: "100%", maxWidth: 420 }}>
      <div>
        <div style={{ fontSize: 15, fontWeight: 600 }}>Tool approvals</div>
        <div style={{ fontSize: 13, opacity: 0.6 }}>
          Choose what happens when an agent wants to write.
        </div>
      </div>
      <RadioGroup
        defaultValue="ask"
        aria-label="Tool approvals"
        style={{ display: "grid", gap: 14 }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <RadioGroupItem value="auto" aria-label="Auto-approve reads" />
          <div>
            <div style={{ fontSize: 14 }}>Auto-approve reads</div>
            <div style={{ fontSize: 12, opacity: 0.6 }}>Schema, logs and source files.</div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <RadioGroupItem value="ask" aria-label="Ask before every write" />
          <div>
            <div style={{ fontSize: 14 }}>Ask before every write</div>
            <div style={{ fontSize: 12, opacity: 0.6 }}>Commits, deploys and migrations.</div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <RadioGroupItem value="deny" aria-label="Deny writes" />
          <div>
            <div style={{ fontSize: 14 }}>Deny writes</div>
            <div style={{ fontSize: 12, opacity: 0.6 }}>Runs only produce a plan.</div>
          </div>
        </div>
      </RadioGroup>
    </div>
  );
}
