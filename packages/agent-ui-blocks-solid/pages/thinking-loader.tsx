import { createEffect, createSignal } from "solid-js";
import { ThinkingLoader } from "@danzatsu/agent-ui-blocks-solid/thinking-loader";
import "../../../packages/site/src/pages/thinking-loader.css";

const PHASES = [
  "Thinking",
  "Searching the web",
  "Reading 12 sources",
  "Comparing pricing",
  "Writing response",
];
const INTERVAL = 2000;
const SETTLE = 2600;

export default function Page() {
  const bare = new URLSearchParams(location.search).get("bare") === "1";
  const [round, setRound] = createSignal(0);
  const [done, setDone] = createSignal(false);

  createEffect(
    () => round(),
    () => {
      if (bare) return undefined;
      const settle = window.setTimeout(() => setDone(true), PHASES.length * INTERVAL);
      const reset = window.setTimeout(
        () => {
          setDone(false);
          setRound((value) => value + 1);
        },
        PHASES.length * INTERVAL + SETTLE,
      );
      return () => {
        window.clearTimeout(settle);
        window.clearTimeout(reset);
      };
    },
  );

  return (
    <div class={bare ? undefined : "tl-demo tl-demo--clean"}>
      <div class={bare ? undefined : "tl-demo__chat"}>
        <p class={bare ? undefined : "tl-demo__you"}>Which CRM fits a 10-person sales team best?</p>
        {bare ? (
          <ThinkingLoader phases={PHASES} interval={INTERVAL} phase={0} />
        ) : (
          <ThinkingLoader phases={PHASES} interval={INTERVAL} done={done()} />
        )}
      </div>
    </div>
  );
}
