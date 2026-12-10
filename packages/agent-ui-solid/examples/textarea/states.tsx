import { createSignal } from "solid-js";
import { Textarea } from "@danzatsu/agent-ui-solid/textarea";

export default function Example() {
  const [value, setValue] = createSignal(
    "Read the billing webhook diff and list every changed header.",
  );

  return (
    <div style={{ display: "grid", gap: "12px", "max-width": "360px" }}>
      <Textarea
        aria-label="Instructions"
        rows={4}
        value={value()}
        onValueChange={(next) => setValue(next)}
      />
      <Textarea
        aria-label="Archived instructions"
        rows={2}
        defaultValue="Archived: summarize the release notes."
        disabled
      />
    </div>
  );
}
