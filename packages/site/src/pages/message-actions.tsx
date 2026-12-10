/* oxlint-disable react/exhaustive-effect-dependencies react/set-state-in-effect jsx-a11y/click-events-have-key-events -- the demo replays its storyboard: timers reschedule themselves and pointer events drive the captured states */
import { useEffect, useRef, useState } from "react";
import { MessageActions, MessageText } from "@danzatsu/agent-ui-blocks/message-actions";
import "./message-actions.css";

const VERSIONS = [
  "Version 2.4 adds shared workspaces, cuts sync time in half and fixes the export bug on Windows.",
  "Shared workspaces arrive in 2.4, sync is twice as fast, and exports on Windows work again.",
  "In short: teams can now share a workspace, syncing takes half as long and Windows exports are fixed.",
];

// The official demo's storyboard: one click every delay, ending in a reset that loops.
const STORY: Array<[number, string]> = [
  [700, ".ui-mac__btn--copy"],
  [1000, ".ui-mac__btn--down"],
  [700, ".ui-mac__chip:nth-of-type(2)"],
  [900, ".ui-mac__send"],
  [2600, ".ui-mac__btn--regenerate"],
  [2800, ".ui-mac__step[data-dir='prev']"],
  [2000, ".ui-mac__step[data-dir='next']"],
  [3000, ""],
];

export default function Page() {
  const [bare] = useState(() => new URLSearchParams(location.search).get("bare") === "1");
  const [round, setRound] = useState(0);
  const [count, setCount] = useState(1);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const stopped = useRef(false);
  const timers = useRef<number[]>([]);
  const regenTimer = useRef<number | null>(null);

  useEffect(() => setVersion(count - 1), [count]);

  useEffect(
    () => () => {
      for (const timer of timers.current) window.clearTimeout(timer);
      if (regenTimer.current !== null) window.clearTimeout(regenTimer.current);
    },
    [],
  );

  // react-doctor-disable-next-line effect-needs-cleanup -- the storyboard timer is registered in `timers` and cleared on unmount.
  useEffect(() => {
    const element = root.current;
    if (!element || bare) return undefined;
    if (stopped.current) return undefined;
    const scheduled = timers.current;
    const click = (selector: string) => () => element.querySelector<HTMLElement>(selector)?.click();
    let step = 0;
    const next = (): void => {
      if (stopped.current || step >= STORY.length) return;
      const [delay, selector] = STORY[step]!;
      scheduled.push(
        window.setTimeout(() => {
          if (stopped.current) return;
          if (selector) click(selector)();
          else {
            setCount(1);
            setVersion(0);
            setRound((value) => value + 1);
          }
          step += 1;
          next();
        }, delay),
      );
    };
    next();
    return () => {
      for (const timer of scheduled) window.clearTimeout(timer);
      scheduled.length = 0;
    };
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- the storyboard restarts on round only.
  }, [round, bare]);

  const stop = (event: { nativeEvent: { isTrusted: boolean } }): void => {
    if (!event.nativeEvent.isTrusted) return;
    stopped.current = true;
    setTyped(true);
    for (const timer of timers.current) window.clearTimeout(timer);
    timers.current.length = 0;
  };

  const regenerate = (): void => {
    if (busy) return;
    setBusy(true);
    regenTimer.current = window.setTimeout(() => {
      regenTimer.current = null;
      setBusy(false);
      setCount((value) => Math.min(VERSIONS.length, value + 1));
    }, 1000);
  };

  const text = VERSIONS[version] ?? "";
  if (bare) {
    // Bare mode (the capture gate) renders the component alone, in the exact state the
    // reference froze: quiet bar, no vote, the feedback row folded away.
    return <MessageActions text={undefined} versions={count} version={version} />;
  }
  return (
    <div
      className={bare ? undefined : "mac-demo"}
      ref={root}
      onPointerEnter={stop}
      onPointerDownCapture={stop}
      onKeyDownCapture={stop}
      onFocusCapture={stop}
    >
      <div className={bare ? undefined : "mac-demo__card"} data-ui-message>
        <div className={bare ? undefined : "mac-demo__body"}>
          <p className={bare ? undefined : "mac-demo__ask"}>
            Summarize the 2.4 release notes in one sentence.
          </p>
          <div className={bare ? undefined : "mac-demo__who"}>
            <span className={bare ? undefined : "mac-demo__dot"} aria-hidden="true" />
            Sonnet 5.5
          </div>
          <div
            className={bare ? undefined : "mac-demo__answer"}
            data-writing={busy ? "" : undefined}
          >
            <MessageText version={version}>{text}</MessageText>
          </div>
        </div>
        <div className={bare ? undefined : "mac-demo__foot"}>
          <MessageActions
            key={round}
            text={typed ? text : undefined}
            versions={count}
            version={version}
            onVersionChange={setVersion}
            onRegenerate={regenerate}
            regenerating={busy}
          />
        </div>
      </div>
    </div>
  );
}
