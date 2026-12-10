import { createSignal } from "solid-js";
import { ChatComposer } from "@danzatsu/agent-ui-blocks-solid/chat-composer";

export default function Example() {
  const [mode, setMode] = createSignal("auto");

  return (
    <div style={{ display: "grid", gap: "10px", width: "100%", "max-width": "640px" }}>
      <ChatComposer approval="auto" onApprovalChange={(next) => setMode(() => next)} />
      <p>Approval mode: {mode()}. Open the approval chip to change it.</p>
    </div>
  );
}
