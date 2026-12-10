import { useState } from "react";
import { ChatComposer, type ComposerModel } from "@danzatsu/agent-ui-blocks/chat-composer";

const MODELS: ComposerModel[] = [
  { id: "fast", name: "Fast" },
  { id: "deep", name: "Deep" },
];

export default function Example() {
  const [model, setModel] = useState("fast");
  const [sent, setSent] = useState<string | null>(null);

  return (
    <div style={{ display: "grid", gap: 10, width: "100%", maxWidth: 640 }}>
      <ChatComposer
        models={MODELS}
        onModelChange={(next) => setModel(next.id)}
        onSend={(text) => setSent(text)}
      />
      <p>
        {sent ? `Sent with ${model}: “${sent}”` : `Model: ${model}. Open the model menu to switch.`}
      </p>
    </div>
  );
}
