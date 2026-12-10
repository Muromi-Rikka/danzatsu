import { useState } from "react";
import { ChatComposer } from "@danzatsu/agent-ui-blocks/chat-composer";

export default function Example() {
  const [attached, setAttached] = useState<string | null>(null);

  return (
    <div style={{ display: "grid", gap: 10, width: "100%", maxWidth: 640 }}>
      <ChatComposer onAttach={(item) => setAttached(item)} />
      <p>
        {attached
          ? `Plus menu picked “${attached}” – here you would openFilePicker().`
          : "Open the plus menu next to the composer."}
      </p>
    </div>
  );
}
