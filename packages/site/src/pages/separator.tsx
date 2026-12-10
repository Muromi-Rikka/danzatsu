import { Separator } from "@danzatsu/agent-ui/separator";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: 14, width: "100%", maxWidth: 480 }}>
      <span style={{ fontSize: 15, fontWeight: 600 }}>Run 482</span>
      <Separator />
      <span style={{ fontSize: 14 }}>Reading 12 changed files in the billing webhook.</span>
      <Separator />
      <span style={{ fontSize: 14 }}>Ran the test suite – 214 passed, 0 failed.</span>
    </div>
  );
}
