import { Calendar } from "@danzatsu/agent-ui-solid/calendar";

export default function Example() {
  return (
    <Calendar
      mode="single"
      defaultValue="2026-10-16"
      defaultMonth="2026-10"
      today="2026-10-16"
      aria-label="Run date"
    />
  );
}
