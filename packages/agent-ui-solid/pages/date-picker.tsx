import { DatePicker } from "@danzatsu/agent-ui-solid/date-picker";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: "16px", width: "100%", "max-width": "300px" }}>
      <div style={{ display: "grid", gap: "6px" }}>
        <span style={{ "font-size": "13px", color: "var(--dz-muted, rgba(0, 0, 0, 0.45))" }}>
          Run date
        </span>
        <DatePicker
          mode="single"
          defaultValue="2026-10-16"
          defaultMonth="2026-10"
          today="2026-10-16"
          aria-label="Run date"
        />
      </div>
      <div style={{ display: "grid", gap: "6px" }}>
        <span style={{ "font-size": "13px", color: "var(--dz-muted, rgba(0, 0, 0, 0.45))" }}>
          Run range
        </span>
        <DatePicker
          mode="range"
          defaultValue={["2026-10-05", "2026-10-12"]}
          defaultMonth="2026-10"
          today="2026-10-16"
          aria-label="Run range"
        />
      </div>
    </div>
  );
}
