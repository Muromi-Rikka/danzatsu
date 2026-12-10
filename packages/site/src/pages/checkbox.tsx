import { Checkbox } from "@danzatsu/agent-ui/checkbox";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: 14, width: "100%", maxWidth: 420 }}>
      <div>
        <div style={{ fontSize: 15, fontWeight: 600 }}>Run permissions</div>
        <div style={{ fontSize: 13, opacity: 0.6 }}>Applies to every run in this workspace.</div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <Checkbox defaultChecked aria-label="Read repository files without asking" />
        <span>Read repository files without asking</span>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <Checkbox defaultChecked aria-label="Open pull requests in draft mode" />
        <span>Open pull requests in draft mode</span>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <Checkbox aria-label="Deploy to staging after a green build" />
        <span>Deploy to staging after a green build</span>
      </div>
    </div>
  );
}
