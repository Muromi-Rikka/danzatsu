import { createEffect, createSignal } from "solid-js";
import { InlineDiff, type InlineDiffHandle } from "@danzatsu/agent-ui-blocks-solid/inline-diff";

const ORIGINAL =
  "Hi everyone, we are very excited to announce that the new dashboard is now available for all users. It loads a lot faster than before, and you can now export any report to CSV with just a single click. Let us know what you think!";
const SUGGESTED =
  "Hi everyone, the new dashboard is now live for all users. It loads twice as fast, and you can now export any report to CSV in one click. Let us know what you think!";

const DECISIONS: Array<"accept" | "reject"> = ["accept", "reject", "accept", "accept"];
const LEAD_IN = 900;
const STEP = 1200;
const SETTLE = 450;
const HOLD = 2800;
const LOOP = 900;

export default function Page() {
  const bare = new URLSearchParams(location.search).get("bare") === "1";
  let diff: InlineDiffHandle | null = null;
  const [round, setRound] = createSignal(0);
  const [stopped, setStopped] = createSignal(false);

  createEffect(
    () => ({ stopped: stopped(), round: round() }),
    (state) => {
      if (bare || state.stopped) return;
      const timers: number[] = [];
      let at = LEAD_IN;
      DECISIONS.forEach((decision, index) => {
        timers.push(window.setTimeout(() => diff?.highlight(index), at));
        at += STEP;
        timers.push(
          window.setTimeout(() => {
            if (decision === "accept") diff?.accept(index);
            else diff?.reject(index);
          }, at),
        );
        at += SETTLE;
      });
      at += HOLD;
      timers.push(window.setTimeout(() => diff?.reset(), at));
      at += LOOP;
      timers.push(window.setTimeout(() => setRound((value) => value + 1), at));
      return () => {
        for (const timer of timers) window.clearTimeout(timer);
      };
    },
  );

  const stop = (event: PointerEvent | KeyboardEvent) => {
    if (!event.isTrusted) return;
    setStopped(true);
    diff?.highlight(null);
  };

  return (
    <div onPointerDown={stop} onKeyDown={stop}>
      <InlineDiff
        ref={(handle) => (diff = handle)}
        label="Suggested by AI · Make it shorter"
        original={ORIGINAL}
        suggested={SUGGESTED}
      />
    </div>
  );
}
