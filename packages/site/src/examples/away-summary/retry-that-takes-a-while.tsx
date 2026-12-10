import { useEffect, useRef, useState } from "react";
import { AwaySummary, type AwayItem } from "@danzatsu/agent-ui-blocks/away-summary";

const BASE: AwayItem[] = [
  {
    id: "billing",
    title: "Billing sync",
    kind: "failed",
    detail: "Failed: rate limit on Stripe after 1,284 invoices",
  },
  {
    id: "ingest",
    title: "Ingest pipeline",
    kind: "needs-you",
    detail: "Waiting on: which queue – Kafka or SQS?",
  },
  {
    id: "weekly",
    title: "Weekly report",
    kind: "needs-you",
    detail: "Waiting on: send it to Dana or the whole team?",
  },
  { id: "auth", title: "Auth refactor", kind: "done", detail: "Opened PR #482 · on staging" },
  { id: "usage", title: "Usage page", kind: "done", detail: "Shipped to Northwind" },
];

const OUTCOME: Record<string, { kind: AwayItem["kind"]; detail: string }> = {
  billing: { kind: "done", detail: "Retried · synced all 3,900 invoices" },
  ingest: { kind: "done", detail: "Answered: Kafka · deploying to staging" },
  weekly: { kind: "done", detail: "Answered: the whole team · sent" },
};

export default function Example() {
  const [items, setItems] = useState<AwayItem[]>(BASE);
  const [since] = useState(() => Date.now() - 8_040_000);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const current = timers.current;
    return () => {
      for (const timer of current) window.clearTimeout(timer);
    };
  }, []);

  const settle = (id: string) => {
    const outcome = OUTCOME[id];
    if (!outcome) return;
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...outcome } : item)));
  };

  const act = (id: string, item: AwayItem) => {
    if (item.kind !== "failed") {
      settle(id);
      return;
    }
    const { promise, resolve } = Promise.withResolvers<void>();
    timers.current.push(
      window.setTimeout(() => {
        settle(id);
        resolve();
      }, 1400),
    );
    return promise;
  };

  return (
    <div style={{ width: "100%", maxWidth: 420 }}>
      <AwaySummary since={since} items={items} onAction={act} />
    </div>
  );
}
