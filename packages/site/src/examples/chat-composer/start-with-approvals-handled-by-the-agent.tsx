import { useState } from "react";
import { ChatComposer } from "@danzatsu/agent-ui-blocks/chat-composer";

export default function Example() {
  const [mode, setMode] = useState("auto");

  return (
    <div style={{ display: "grid", gap: 10, width: "100%", maxWidth: 640 }}>
      <ChatComposer approval="auto" onApprovalChange={(next) => setMode(next)} />
      <p>Approval mode: {mode}. Open the approval chip to change it.</p>
    </div>
  );
}
