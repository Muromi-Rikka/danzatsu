import { RadioGroup, RadioGroupItem } from "@danzatsu/agent-ui-solid/radio-group";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: "14px", width: "100%", "max-width": "420px" }}>
      <div>
        <div style={{ "font-size": "15px", "font-weight": 600 }}>Tool approvals</div>
        <div style={{ "font-size": "13px", opacity: 0.6 }}>
          Choose what happens when an agent wants to write.
        </div>
      </div>
      <RadioGroup
        defaultValue="ask"
        aria-label="Tool approvals"
        style={{ display: "grid", gap: "14px" }}
      >
        <div style={{ display: "flex", "align-items": "center", gap: "12px" }}>
          <RadioGroupItem value="auto" aria-label="Auto-approve reads" />
          <div>
            <div style={{ "font-size": "14px" }}>Auto-approve reads</div>
            <div style={{ "font-size": "12px", opacity: 0.6 }}>Schema, logs and source files.</div>
          </div>
        </div>
        <div style={{ display: "flex", "align-items": "center", gap: "12px" }}>
          <RadioGroupItem value="ask" aria-label="Ask before every write" />
          <div>
            <div style={{ "font-size": "14px" }}>Ask before every write</div>
            <div style={{ "font-size": "12px", opacity: 0.6 }}>
              Commits, deploys and migrations.
            </div>
          </div>
        </div>
        <div style={{ display: "flex", "align-items": "center", gap: "12px" }}>
          <RadioGroupItem value="deny" aria-label="Deny writes" />
          <div>
            <div style={{ "font-size": "14px" }}>Deny writes</div>
            <div style={{ "font-size": "12px", opacity: 0.6 }}>Runs only produce a plan.</div>
          </div>
        </div>
      </RadioGroup>
    </div>
  );
}
