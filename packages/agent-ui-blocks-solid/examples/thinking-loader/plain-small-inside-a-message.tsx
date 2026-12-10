import { createSignal, onSettled } from "solid-js";
import { ThinkingLoader } from "@danzatsu/agent-ui-blocks-solid/thinking-loader";

export default function Example() {
  const [done, setDone] = createSignal(false);

  onSettled(() => {
    const timer = window.setInterval(() => setDone((value) => !value), 2400);
    return () => window.clearInterval(timer);
  });

  return (
    <div style={{ display: "grid", gap: "10px", width: "100%", "max-width": "360px" }}>
      <div style={{ display: "grid", gap: "8px" }}>
        <p style={{ display: "block" }}>Quill</p>
        <ThinkingLoader
          variant="plain"
          size="sm"
          phases={["Thinking"]}
          doneLabel="Done"
          done={done()}
        />
        <p>{done() ? "The message is ready to read." : "Work in progress inside the message."}</p>
      </div>
    </div>
  );
}
