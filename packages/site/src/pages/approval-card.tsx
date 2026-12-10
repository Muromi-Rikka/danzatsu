import { useEffect, useRef, useState } from "react";
import { ApprovalCard, type ApprovalStatus } from "@danzatsu/agent-ui-blocks/approval-card";
import "./approval-card.css";

const recipients = [
  { initial: "M", name: "Mia" },
  { initial: "J", name: "Jonas" },
  { initial: "S", name: "Sara" },
  { initial: "A", name: "Alex" },
];

const APPROVE_DELAY = 700;
const RESET_DELAY = 3200;

export default function Page() {
  const [bare] = useState(() => new URLSearchParams(location.search).get("bare") === "1");
  const [status, setStatus] = useState<ApprovalStatus>("pending");
  const [round, setRound] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const stopped = useRef(false);
  const timers = useRef<number[]>([]);
  const approveTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (approveTimer.current !== null) window.clearTimeout(approveTimer.current);
    },
    [],
  );

  // react-doctor-disable-next-line effect-needs-cleanup -- every storyboard timer is tracked in `timers` and cleared on unmount.
  useEffect(() => {
    const element = root.current;
    if (bare || stopped.current) return undefined;
    const scheduled = timers.current;
    const later = (callback: () => void, delay: number) => {
      scheduled.push(
        window.setTimeout(() => {
          if (stopped.current) return;
          callback();
        }, delay),
      );
    };
    if (status === "pending") {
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
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- the storyboard restarts on round as well as status, and never on the handlers it schedules.
  }, [status, round, bare]);

  const stop = (event: { nativeEvent: { isTrusted: boolean } }) => {
    if (!event.nativeEvent.isTrusted) return;
    stopped.current = true;
    for (const timer of timers.current) window.clearTimeout(timer);
    timers.current.length = 0;
    root.current?.querySelector(".ui-apc__approve")?.removeAttribute("data-pressed");
  };

  const approve = () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    approveTimer.current = window.setTimeout(() => {
      approveTimer.current = null;
      resolve();
    }, APPROVE_DELAY);
    return promise.then(() => setStatus("approved"));
  };

  return (
    <div
      className={bare ? undefined : "ap-demo"}
      ref={root}
      onPointerDownCapture={stop}
      onKeyDownCapture={stop}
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
          <div className="ap-demo__people">
            <span className="ap-demo__avatars" aria-hidden="true">
              {recipients.map((person, index) => (
                <span className="ap-demo__avatar" data-i={index} key={person.name}>
                  {person.initial}
                </span>
              ))}
            </span>
            <span className="ap-demo__to">
              <span className="ap-demo__names">Mia, Jonas, Sara, Alex</span>
              <span className="ap-demo__more">+38 more</span>
            </span>
          </div>
        }
        details={[
          { label: "Subject", value: "What's new in October" },
          { label: "Send", value: "Today, 9:00 AM" },
        ]}
        actions="card"
        status={status}
        onApprove={approve}
        onDeny={() => setStatus("denied")}
      />
    </div>
  );
}
