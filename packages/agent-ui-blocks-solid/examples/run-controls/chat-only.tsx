import { createEffect, createMemo, createSignal } from "solid-js";
import {
  RunControls,
  type RunMode,
  type RunStatus,
} from "@danzatsu/agent-ui-blocks-solid/run-controls";

const PROMPT = "Summarize the open bug reports in one paragraph.";
const ANSWER =
  "There are four open bug reports. Two are checkout crashes on empty carts, one is a slow invoice export, and one is a broken avatar upload. All four have owners, and the checkout pair shares the same root cause.";

export default function Example() {
  const [mode, setMode] = createSignal<RunMode>("chat");
  const [prompt, setPrompt] = createSignal<string>(PROMPT);
  const [target, setTarget] = createSignal(ANSWER);
  const [words, setWords] = createSignal(0);
  const [status, setStatus] = createSignal<RunStatus>("running");

  const tokens = createMemo(() => target().match(/\S+\s*/g) ?? []);

  createEffect(
    () => [status(), words(), tokens().length] as const,
    ([state, count, total]) => {
      if (state !== "running") return undefined;
      if (count >= total) {
        const timer = window.setTimeout(() => setStatus(() => "done"), 0);
        return () => window.clearTimeout(timer);
      }
      const timer = window.setTimeout(() => setWords((value) => value + 2), 60);
      return () => window.clearTimeout(timer);
    },
  );

  return (
    <div style={{ width: "100%", "max-width": "560px" }}>
      <RunControls
        mode={mode()}
        onModeChange={(next) => setMode(() => next)}
        prompt={prompt()}
        answer={tokens().slice(0, words()).join("")}
        status={status()}
        onSend={(text) => {
          setPrompt(() => text);
          setTarget(
            () =>
              `Here is the short answer to “${text}”: three tasks are running, one needs your approval, and nothing failed since you last checked.`,
          );
          setWords(() => 0);
          setStatus(() => "running");
        }}
        onStop={() => setStatus(() => "stopped")}
        onResume={() => setStatus(() => "running")}
      />
    </div>
  );
}
