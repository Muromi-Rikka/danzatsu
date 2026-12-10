import { Input } from "@danzatsu/agent-ui/input";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: 12, width: "100%", maxWidth: 420 }}>
      <Input aria-label="Search runs" placeholder="Search runs by name or agent" />
      <Input aria-label="Search models" placeholder="Search models" />
    </div>
  );
}
