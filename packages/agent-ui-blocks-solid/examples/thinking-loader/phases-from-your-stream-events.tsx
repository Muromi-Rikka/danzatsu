import { createEffect, createSignal } from "solid-js";
import { ThinkingLoader } from "@danzatsu/agent-ui-blocks-solid/thinking-loader";

const PHASES = ["Thinking", "Searching the web", "Reading 12 sources", "Writing response"];

export default function Example() {
  const [phase, setPhase] = createSignal(0);
  const [done, setDone] = createSignal(false);

  createEffect(
    () => [phase(), done()] as const,
    ([current, finished]) => {
      if (finished) {
        const reset = window.setTimeout(() => {
          setPhase(() => 0);
          setDone(() => false);
        }, 3200);
        return () => window.clearTimeout(reset);
      }
      const next = window.setTimeout(() => {
        if (current < PHASES.length - 1) setPhase(() => current + 1);
        else setDone(() => true);
      }, 1400);
      return () => window.clearTimeout(next);
    },
  );

  return (
    <div style={{ display: "grid", gap: "12px", width: "100%", "max-width": "420px" }}>
      <ThinkingLoader phases={PHASES} phase={phase()} done={done()} doneLabel="Thought for 6s" />
      <p>
        {done()
          ? "Stream finished — the pill settles on the total."
          : `Stream event: phase ${phase()}.`}
      </p>
    </div>
  );
}
