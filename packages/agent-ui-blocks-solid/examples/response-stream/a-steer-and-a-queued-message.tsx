import { createEffect, createSignal } from "solid-js";
import {
  ResponseStream,
  type ResponseStatus,
  type ResponseSteer,
} from "@danzatsu/agent-ui-blocks-solid/response-stream";

const FULL =
  "Roll the new billing page out in three steps. First, ship it behind a flag to the internal team for a week and watch the error rate and the time to first payment. Then open it to 10 % of new sign-ups, keeping the old page as the fallback, and compare conversion day by day. In short: flag it for the team, then 10 % of new sign-ups, then everyone once conversion holds for a full week.";

const WORDS = FULL.match(/\S+\s*/g) ?? [];

const STEER: ResponseSteer[] = [
  { id: "a", text: "Keep it shorter", kind: "steer" },
  { id: "b", text: "Then draft the email", kind: "queued" },
];

const BENDS = [{ at: 214, text: "Keep it shorter" }];

export default function Example() {
  const [words, setWords] = createSignal(0);
  const [status, setStatus] = createSignal<ResponseStatus>("streaming");
  const [steer, setSteer] = createSignal(STEER);

  createEffect(
    () => [status(), words()] as const,
    ([state, count]) => {
      if (state !== "streaming") return undefined;
      const timer = window.setTimeout(() => {
        const next = Math.min(WORDS.length, count + 3);
        setWords(() => next);
        if (next >= WORDS.length) setStatus(() => "done");
      }, 80);
      return () => window.clearTimeout(timer);
    },
  );

  return (
    <div style={{ width: "100%", "max-width": "560px" }}>
      <ResponseStream
        text={WORDS.slice(0, words()).join("")}
        status={status()}
        steer={steer()}
        bends={BENDS}
        agent={{ id: "atlas", name: "Atlas" }}
        onRemoveSteer={(id) => setSteer((current) => current.filter((chip) => chip.id !== id))}
        onStop={() => setStatus("stopped")}
        onContinue={() => setStatus("streaming")}
      />
    </div>
  );
}
