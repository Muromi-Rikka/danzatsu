import { createSignal } from "solid-js";
import { ChatComposer } from "@danzatsu/agent-ui-blocks-solid/chat-composer";

export default function Example() {
  const [attached, setAttached] = createSignal<string | null>(null);

  return (
    <div style={{ display: "grid", gap: "10px", width: "100%", "max-width": "640px" }}>
      <ChatComposer onAttach={(item) => setAttached(() => item)} />
      <p>
        {attached()
          ? `Plus menu picked “${attached()}” – here you would openFilePicker().`
          : "Open the plus menu next to the composer."}
      </p>
    </div>
  );
}
