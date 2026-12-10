import { DatePicker } from "@danzatsu/agent-ui-solid/date-picker";

export default function Example() {
  return (
    <DatePicker
      mode="range"
      defaultValue={["2026-10-05", "2026-10-12"]}
      defaultMonth="2026-10"
      today="2026-10-16"
      aria-label="Run range"
    />
  );
}
