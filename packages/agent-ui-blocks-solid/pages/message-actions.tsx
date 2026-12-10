import { Show, createEffect, createSignal, onSettled } from "solid-js";
import { MessageActions, MessageText } from "@danzatsu/agent-ui-blocks-solid/message-actions";
import "../../../packages/site/src/pages/message-actions.css";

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
  const bare = new URLSearchParams(location.search).get("bare") === "1";
  const [round, setRound] = createSignal(0);
  const [count, setCount] = createSignal(1);
  const [version, setVersion] = createSignal(0);
  const [busy, setBusy] = createSignal(false);
  const [typed, setTyped] = createSignal(false);
  let root: HTMLDivElement | undefined;
  let stopped = false;
  const timers: number[] = [];
  let regenTimer: number | null = null;

  createEffect(
    () => count(),
    (value) => {
      setVersion(value - 1);
    },
  );

  onSettled(() => () => {
    for (const timer of timers) window.clearTimeout(timer);
    if (regenTimer !== null) window.clearTimeout(regenTimer);
  });

  createEffect(
    () => round(),
    () => {
      const element = root;
      if (!element || bare) return undefined;
      if (stopped) return undefined;
      const scheduled = timers;
      const click = (selector: string) => () =>
        element.querySelector<HTMLElement>(selector)?.click();
      let step = 0;
      const next = (): void => {
        if (stopped || step >= STORY.length) return;
        const [delay, selector] = STORY[step]!;
        scheduled.push(
          window.setTimeout(() => {
            if (stopped) return;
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
    },
  );

  const stop = (event: Event): void => {
    if (!event.isTrusted) return;
    stopped = true;
    setTyped(true);
    for (const timer of timers) window.clearTimeout(timer);
    timers.length = 0;
  };

  const regenerate = (): void => {
    if (busy()) return;
    setBusy(true);
    regenTimer = window.setTimeout(() => {
      regenTimer = null;
      setBusy(false);
      setCount((value) => Math.min(VERSIONS.length, value + 1));
    }, 1000);
  };

  const text = () => VERSIONS[version()] ?? "";
  if (bare) {
    // Bare mode (the capture gate) renders the component alone, in the exact state the
    // reference froze: quiet bar, no vote, the feedback row folded away.
    return <MessageActions text={undefined} versions={count()} version={version()} />;
  }
  return (
    <div
      class={bare ? undefined : "mac-demo"}
      ref={(node) => (root = node)}
      onPointerEnter={stop}
      onPointerDown={stop}
      onKeyDown={stop}
      onFocusIn={stop}
    >
      <div class={bare ? undefined : "mac-demo__card"} data-ui-message>
        <div class={bare ? undefined : "mac-demo__body"}>
          <p class={bare ? undefined : "mac-demo__ask"}>
            Summarize the 2.4 release notes in one sentence.
          </p>
          <div class={bare ? undefined : "mac-demo__who"}>
            <span class={bare ? undefined : "mac-demo__dot"} aria-hidden="true" />
            Sonnet 5.5
          </div>
          <div class={bare ? undefined : "mac-demo__answer"} data-writing={busy() ? "" : undefined}>
            <MessageText version={version()}>{text()}</MessageText>
          </div>
        </div>
        <div class={bare ? undefined : "mac-demo__foot"}>
          <Show when={String(round())} keyed>
            {(_key) => (
              <MessageActions
                text={typed() ? text() : undefined}
                versions={count()}
                version={version()}
                onVersionChange={setVersion}
                onRegenerate={regenerate}
                regenerating={busy()}
              />
            )}
          </Show>
        </div>
      </div>
    </div>
  );
}
