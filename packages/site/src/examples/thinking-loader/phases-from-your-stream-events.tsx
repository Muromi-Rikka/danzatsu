import { useEffect, useState } from "react";
import { ThinkingLoader } from "@danzatsu/agent-ui-blocks/thinking-loader";

const PHASES = ["Thinking", "Searching the web", "Reading 12 sources", "Writing response"];

export default function Example() {
  const [phase, setPhase] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (done) {
      const reset = window.setTimeout(() => {
        setPhase(0);
        setDone(false);
      }, 3200);
      return () => window.clearTimeout(reset);
    }
    const next = window.setTimeout(() => {
      if (phase < PHASES.length - 1) setPhase(phase + 1);
      else setDone(true);
    }, 1400);
    return () => window.clearTimeout(next);
  }, [phase, done]);

  return (
    <div style={{ display: "grid", gap: 12, width: "100%", maxWidth: 420 }}>
      <ThinkingLoader phases={PHASES} phase={phase} done={done} doneLabel="Thought for 6s" />
      <p>
        {done
          ? "Stream finished — the pill settles on the total."
          : `Stream event: phase ${phase}.`}
      </p>
    </div>
  );
}
