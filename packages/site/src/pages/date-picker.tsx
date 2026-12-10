import { DatePicker } from "@danzatsu/agent-ui/date-picker";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: 16, width: "100%", maxWidth: 300 }}>
      <div style={{ display: "grid", gap: 6 }}>
        <span style={{ fontSize: 13, color: "var(--dz-muted, rgba(0, 0, 0, 0.45))" }}>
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
      <div style={{ display: "grid", gap: 6 }}>
        <span style={{ fontSize: 13, color: "var(--dz-muted, rgba(0, 0, 0, 0.45))" }}>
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
