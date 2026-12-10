import { createEffect, createSignal } from "solid-js";
import {
  ResponseStream,
  type ResponseStatus,
} from "@danzatsu/agent-ui-blocks-solid/response-stream";

const FIRST =
  "Roll the new billing page out in three steps. First, ship it behind a flag to the internal team for a week and watch the error rate and the time to first payment.";
const REST =
  " Then open it to 10 % of new sign-ups, keeping the old page as the fallback, and compare conversion day by day. I'll draft the rollout checklist next.";
const FULL = FIRST + REST;
const WORDS = FULL.match(/\S+\s*/g) ?? [];
const START = (FIRST.match(/\S+\s*/g) ?? []).length;
const ERROR = "Rate limit – the model is busy. Retrying picks up from here.";

export default function Example() {
  const [words, setWords] = createSignal(START);
  const [status, setStatus] = createSignal<ResponseStatus>("failed");

  createEffect(
    () => [status(), words()] as const,
    ([state, count]) => {
      if (state !== "streaming") return undefined;
      const timer = window.setTimeout(() => {
        const next = Math.min(WORDS.length, count + 2);
        setWords(() => next);
        if (next >= WORDS.length) setStatus(() => "done");
      }, 70);
      return () => window.clearTimeout(timer);
    },
  );

  return (
    <div style={{ width: "100%", "max-width": "560px" }}>
      <ResponseStream
        text={WORDS.slice(0, words()).join("")}
        status={status()}
        error={status() === "failed" ? ERROR : undefined}
        agent={{ id: "atlas", name: "Atlas" }}
        meta={{ tokens: 182, ms: 6400 }}
        onRetry={() => setStatus("streaming")}
      />
    </div>
  );
}
