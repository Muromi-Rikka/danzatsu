import { useEffect, useState } from "react";
import { ThinkingLoader } from "@danzatsu/agent-ui-blocks/thinking-loader";

export default function Example() {
  const [done, setDone] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setDone((value) => !value), 2400);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div style={{ display: "grid", gap: 10, width: "100%", maxWidth: 360 }}>
      <div style={{ display: "grid", gap: 8 }}>
        <p style={{ display: "block" }}>Quill</p>
        <ThinkingLoader
          variant="plain"
          size="sm"
          phases={["Thinking"]}
          doneLabel="Done"
          done={done}
        />
        <p>{done ? "The message is ready to read." : "Work in progress inside the message."}</p>
      </div>
    </div>
  );
}
