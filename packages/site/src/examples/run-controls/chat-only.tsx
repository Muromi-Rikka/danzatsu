import { useEffect, useState } from "react";
import { RunControls, type RunMode, type RunStatus } from "@danzatsu/agent-ui-blocks/run-controls";

const PROMPT = "Summarize the open bug reports in one paragraph.";
const ANSWER =
  "There are four open bug reports. Two are checkout crashes on empty carts, one is a slow invoice export, and one is a broken avatar upload. All four have owners, and the checkout pair shares the same root cause.";

export default function Example() {
  const [mode, setMode] = useState<RunMode>("chat");
  const [prompt, setPrompt] = useState<string>(PROMPT);
  const [target, setTarget] = useState(ANSWER);
  const [words, setWords] = useState(0);
  const [status, setStatus] = useState<RunStatus>("running");

  const tokens = target.match(/\S+\s*/g) ?? [];

  useEffect(() => {
    if (status !== "running") return undefined;
    if (words >= tokens.length) {
      const timer = window.setTimeout(() => setStatus("done"), 0);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(() => setWords((count) => count + 2), 60);
    return () => window.clearTimeout(timer);
  }, [status, words, tokens.length]);

  return (
    <div style={{ width: "100%", maxWidth: 560 }}>
      <RunControls
        mode={mode}
        onModeChange={setMode}
        prompt={prompt}
        answer={tokens.slice(0, words).join("")}
        status={status}
        onSend={(text) => {
          setPrompt(text);
          setTarget(
            `Here is the short answer to “${text}”: three tasks are running, one needs your approval, and nothing failed since you last checked.`,
          );
          setWords(0);
          setStatus("running");
        }}
        onStop={() => setStatus("stopped")}
        onResume={() => setStatus("running")}
      />
    </div>
  );
}
