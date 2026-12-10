import { createEffect, createSignal, onSettled } from "solid-js";
import { ApprovalCard, type ApprovalStatus } from "@danzatsu/agent-ui-blocks-solid/approval-card";
import "../../../packages/site/src/pages/approval-card.css";

const recipients = [
  { initial: "M", name: "Mia" },
  { initial: "J", name: "Jonas" },
  { initial: "S", name: "Sara" },
  { initial: "A", name: "Alex" },
];

const APPROVE_DELAY = 700;
const RESET_DELAY = 3200;

export default function Page() {
  const bare = new URLSearchParams(location.search).get("bare") === "1";
  const [status, setStatus] = createSignal<ApprovalStatus>("pending");
  const [round, setRound] = createSignal(0);
  let root: HTMLDivElement | undefined;
  let stopped = false;
  let timers: number[] = [];
  let approveTimer: number | null = null;

  onSettled(() => () => {
    if (approveTimer !== null) window.clearTimeout(approveTimer);
  });

  createEffect(
    () => [status(), round()] as const,
    () => {
      const element = root;
      if (bare || stopped) return;
      const scheduled = timers;
      const later = (callback: () => void, delay: number) => {
        scheduled.push(
          window.setTimeout(() => {
            if (stopped) return;
            callback();
          }, delay),
        );
      };
      if (status() === "pending") {
        later(
          () => element?.querySelector(".ui-apc__approve")?.setAttribute("data-pressed", ""),
          2800,
        );
        later(() => {
          const button = element?.querySelector<HTMLButtonElement>(".ui-apc__approve");
          button?.removeAttribute("data-pressed");
          button?.click();
        }, 3000);
      } else {
        later(() => {
          setStatus("pending");
          setRound((value) => value + 1);
        }, RESET_DELAY);
      }

      return () => {
        for (const timer of scheduled) window.clearTimeout(timer);
        scheduled.length = 0;
        element?.querySelector(".ui-apc__approve")?.removeAttribute("data-pressed");
      };
    },
  );

  const stop = (event: Event) => {
    if (!event.isTrusted) return;
    stopped = true;
    for (const timer of timers) window.clearTimeout(timer);
    timers.length = 0;
    root?.querySelector(".ui-apc__approve")?.removeAttribute("data-pressed");
  };

  const approve = async () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    approveTimer = window.setTimeout(() => {
      approveTimer = null;
      resolve();
    }, APPROVE_DELAY);
    await promise;
    setStatus("approved");
  };

  return (
    <div
      class={bare ? undefined : "ap-demo"}
      ref={(node) => (root = node)}
      onPointerDown={stop}
      onKeyDown={stop}
    >
      <ApprovalCard
        title="Send campaign email"
        description="October product update · Newsletter"
        risk="medium"
        icon={
          <svg viewBox="0 0 24 24">
            <path d="M4 6.5h16v11H4z" />
            <path d="m4.5 7 7.5 6 7.5-6" />
          </svg>
        }
        preview={
          <div class="ap-demo__people">
            <span class="ap-demo__avatars" aria-hidden="true">
              {recipients.map((person, index) => (
                <span class="ap-demo__avatar" data-i={index}>
                  {person.initial}
                </span>
              ))}
            </span>
            <span class="ap-demo__to">
              <span class="ap-demo__names">Mia, Jonas, Sara, Alex</span>
              <span class="ap-demo__more">+38 more</span>
            </span>
          </div>
        }
        details={[
          { label: "Subject", value: "What's new in October" },
          { label: "Send", value: "Today, 9:00 AM" },
        ]}
        actions="card"
        status={status()}
        onApprove={approve}
        onDeny={() => setStatus("denied")}
      />
    </div>
  );
}
