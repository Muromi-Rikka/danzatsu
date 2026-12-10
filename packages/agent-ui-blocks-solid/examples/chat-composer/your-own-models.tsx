import { createSignal } from "solid-js";
import { ChatComposer, type ComposerModel } from "@danzatsu/agent-ui-blocks-solid/chat-composer";

const MODELS: ComposerModel[] = [
  { id: "fast", name: "Fast" },
  { id: "deep", name: "Deep" },
];

export default function Example() {
  const [model, setModel] = createSignal("fast");
  const [sent, setSent] = createSignal<string | null>(null);

  return (
    <div style={{ display: "grid", gap: "10px", width: "100%", "max-width": "640px" }}>
      <ChatComposer
        models={MODELS}
        onModelChange={(next) => setModel(() => next.id)}
        onSend={(text) => setSent(() => text)}
      />
      <p>
        {sent()
          ? `Sent with ${model()}: “${sent()}”`
          : `Model: ${model()}. Open the model menu to switch.`}
      </p>
    </div>
  );
}
