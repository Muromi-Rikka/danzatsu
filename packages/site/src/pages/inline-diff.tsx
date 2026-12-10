import { useEffect, useRef, useState, type PointerEvent, type KeyboardEvent } from "react";
import { InlineDiff, type InlineDiffHandle } from "@danzatsu/agent-ui-blocks/inline-diff";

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
  const [bare] = useState(() => new URLSearchParams(location.search).get("bare") === "1");
  const diff = useRef<InlineDiffHandle>(null);
  const [round, setRound] = useState(0);
  const [stopped, setStopped] = useState(false);

  useEffect(() => {
    if (bare || stopped) return;
    const timers: number[] = [];
    let at = LEAD_IN;
    DECISIONS.forEach((decision, index) => {
      timers.push(window.setTimeout(() => diff.current?.highlight(index), at));
      at += STEP;
      timers.push(
        window.setTimeout(() => {
          if (decision === "accept") diff.current?.accept(index);
          else diff.current?.reject(index);
        }, at),
      );
      at += SETTLE;
    });
    at += HOLD;
    timers.push(window.setTimeout(() => diff.current?.reset(), at));
    at += LOOP;
    timers.push(window.setTimeout(() => setRound((value) => value + 1), at));
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
    };
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- `round` is the restart signal; the effect reads only `bare`/`stopped`
  }, [bare, stopped, round]);

  const stop = (event: PointerEvent<HTMLDivElement> | KeyboardEvent<HTMLDivElement>) => {
    if (!event.nativeEvent.isTrusted) return;
    setStopped(true);
    diff.current?.highlight(null);
  };

  return (
    <div onPointerDownCapture={stop} onKeyDownCapture={stop}>
      <InlineDiff
        key={round}
        ref={diff}
        label="Suggested by AI · Make it shorter"
        original={ORIGINAL}
        suggested={SUGGESTED}
      />
    </div>
  );
}
