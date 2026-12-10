import { Input } from "@danzatsu/agent-ui-solid/input";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: "12px", width: "100%", "max-width": "420px" }}>
      <Input aria-label="Search runs" placeholder="Search runs by name or agent" />
      <Input aria-label="Search models" placeholder="Search models" />
    </div>
  );
}
