import { useState } from "react";
import { Textarea } from "@danzatsu/agent-ui/textarea";

export default function Example() {
  const [value, setValue] = useState(
    "Read the billing webhook diff and list every changed header.",
  );

  return (
    <div style={{ display: "grid", gap: 12, maxWidth: 360 }}>
      <Textarea
        aria-label="Instructions"
        rows={4}
        value={value}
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
