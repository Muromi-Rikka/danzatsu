import { DatePicker } from "@danzatsu/agent-ui-solid/date-picker";

export default function Example() {
  return (
    <DatePicker
      mode="single"
      defaultValue="2026-10-16"
      defaultMonth="2026-10"
      today="2026-10-16"
      aria-label="Run date"
    />
  );
}
