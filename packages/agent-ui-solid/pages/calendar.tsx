import { Calendar } from "@danzatsu/agent-ui-solid/calendar";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: "12px" }}>
      <Calendar
        mode="range"
        defaultValue={["2026-10-05", "2026-10-12"]}
        defaultMonth="2026-10"
        today="2026-10-16"
        aria-label="Run range"
      />
    </div>
  );
}
