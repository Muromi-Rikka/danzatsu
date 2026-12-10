import { useEffect, useRef, useState } from "react";
import { AwaySummary, type AwayItem, type AwayKind } from "@danzatsu/agent-ui-blocks/away-summary";

const SINCE_AGO = 8_040_000;
const COLLAPSE_AT = 11.5;
const SETTLE_AT = 13.8;
const LOOP_AT = 17;

const BASE: AwayItem[] = [
  {
    id: "ingest",
    title: "Ingest pipeline",
    kind: "needs-you",
    detail: "Waiting on: Which queue – Kafka or SQS?",
  },
  {
    id: "weekly",
    title: "Weekly report",
    kind: "needs-you",
    detail: "Waiting on: Send it to Dana or the whole team?",
  },
  {
    id: "billing",
    title: "Billing sync",
    kind: "failed",
    detail: "Failed: rate limit on Stripe after 1,284 invoices",
  },
  {
    id: "auth",
    title: "Auth refactor",
    kind: "done",
    detail: "Opened PR #482 · on staging",
  },
  { id: "usage", title: "Usage page", kind: "done", detail: "Shipped to Northwind" },
  { id: "docs", title: "Evalkit docs", kind: "done", detail: "Published 14 pages" },
  { id: "load", title: "Load test", kind: "done", detail: "Passed at 20k events a minute" },
  { id: "flaky", title: "Flaky tests", kind: "done", detail: "Quarantined 3 tests in checkout" },
];

interface Patch {
  kind: AwayKind;
  detail: string;
}

const OUTCOMES: Record<string, Patch> = {
  ingest: { kind: "done", detail: "Answered: Kafka · deploying to staging" },
  weekly: { kind: "done", detail: "Answered: the whole team · sent" },
  billing: { kind: "done", detail: "Retried · synced all 3,900 invoices" },
};

const AT: Record<string, number> = { ingest: 3, billing: 6, weekly: 9 };

const AVATAR = [
  { id: "r0c0", on: 1 },
  { id: "r0c1", on: 0 },
  { id: "r0c2", on: 1 },
  { id: "r1c0", on: 0 },
  { id: "r1c1", on: 1 },
  { id: "r1c2", on: 0 },
  { id: "r2c0", on: 1 },
  { id: "r2c1", on: 0 },
  { id: "r2c2", on: 1 },
];

function resolve(item: AwayItem, elapsed: number, patches: Record<string, Patch>): AwayItem {
  const at = AT[item.id];
  const patch =
    patches[item.id] ??
    (at !== undefined && elapsed >= at && elapsed < SETTLE_AT ? OUTCOMES[item.id] : undefined);
  if (!patch) return item;
  return {
    id: item.id,
    title: item.title,
    kind: patch.kind,
    detail: patch.detail,
    action: item.action,
  };
}

export default function Page() {
  const [since] = useState(() => Date.now() - SINCE_AGO);
  const [elapsed, setElapsed] = useState(0);
  const [patches, setPatches] = useState<Record<string, Patch>>({});
  const [collapse, setCollapse] = useState<boolean | null>(null);
  const stopped = useRef(false);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    if (stopped.current || new URLSearchParams(location.search).get("bare") === "1") return;
    let origin = performance.now();
    const id = window.setInterval(() => {
      if (stopped.current) return;
      const seconds = (performance.now() - origin) / 1000;
      if (seconds >= LOOP_AT) {
        origin = performance.now();
        setElapsed(0);
        return;
      }
      setElapsed(seconds);
    }, 125);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const current = timers.current;
    return () => {
      for (const timer of current) window.clearTimeout(timer);
    };
  }, []);

  const items = BASE.map((item) => resolve(item, elapsed, patches));
  const folded = collapse ?? (elapsed >= COLLAPSE_AT && elapsed < SETTLE_AT);

  function stop() {
    if (stopped.current) return;
    stopped.current = true;
    const frozen = items.filter((item) => OUTCOMES[item.id] && item.kind === "done");
    if (frozen.length === 0) return;
    setPatches((current) => {
      const next = { ...current };
      for (const item of frozen) next[item.id] = OUTCOMES[item.id]!;
      return next;
    });
  }

  function act(id: string) {
    stop();
    const item = items.find((entry) => entry.id === id);
    const outcome = OUTCOMES[id];
    if (!item || item.kind === "done" || !outcome) return;
    if (item.kind === "failed") {
      const { promise, resolve: settle } = Promise.withResolvers<void>();
      timers.current.push(
        window.setTimeout(() => {
          setPatches((current) => ({ ...current, [id]: outcome }));
          settle();
        }, 1200),
      );
      return promise;
    }
    setPatches((current) => ({ ...current, [id]: outcome }));
  }

  function stopAutoplay(event: { nativeEvent: Event }) {
    if (!event.nativeEvent.isTrusted) return;
    stop();
  }

  return (
    <div className="aw-demo" onPointerDownCapture={stopAutoplay} onKeyDownCapture={stopAutoplay}>
      <div className="aw-thread">
        <p className="aw-user">Get ingest onto staging today – ping me if you need anything.</p>
        <div className="aw-agent">
          <span className="aw-avatar" aria-hidden="true">
            {AVATAR.map((dot) => (
              <i key={dot.id} style={dot.on ? undefined : { opacity: 0.25 }} />
            ))}
          </span>
          <p>On it. I’ll split it into tasks and keep going while you’re out.</p>
        </div>
        <AwaySummary
          since={since}
          items={items}
          collapsed={folded}
          onCollapsedChange={(next) => {
            stop();
            setCollapse(next);
          }}
          onAction={(id) => act(id)}
        />
      </div>
      <div className="aw-composer" aria-hidden="true">
        <span>Reply to the agent…</span>
        <span className="aw-send">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
            <path
              d="M12 19V5M12 5L6 11M12 5L18 11"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </div>
    </div>
  );
}
