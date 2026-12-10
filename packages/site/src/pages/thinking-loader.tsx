/* oxlint-disable react/exhaustive-effect-dependencies react/set-state-in-effect jsx-a11y/click-events-have-key-events -- the demo replays its storyboard: timers reschedule themselves and pointer events drive the captured states */
import { useEffect, useState } from "react";
import { ThinkingLoader } from "@danzatsu/agent-ui-blocks/thinking-loader";
import "./thinking-loader.css";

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
  const [bare] = useState(() => new URLSearchParams(location.search).get("bare") === "1");
  const [round, setRound] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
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
  }, [bare, round]);

  return (
    <div className={bare ? undefined : "tl-demo tl-demo--clean"}>
      <div className={bare ? undefined : "tl-demo__chat"}>
        <p className={bare ? undefined : "tl-demo__you"}>
          Which CRM fits a 10-person sales team best?
        </p>
        {bare ? (
          <ThinkingLoader phases={PHASES} interval={INTERVAL} phase={0} />
        ) : (
          <ThinkingLoader phases={PHASES} interval={INTERVAL} done={done} />
        )}
      </div>
    </div>
  );
}
