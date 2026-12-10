import { createSignal } from "solid-js";
import { AwaySummary, type AwayItem } from "@danzatsu/agent-ui-blocks-solid/away-summary";

const BASE: AwayItem[] = [
  {
    id: "ingest",
    title: "Ingest pipeline",
    kind: "needs-you",
    detail: "Waiting on: Kafka or SQS?",
  },
  {
    id: "weekly",
    title: "Weekly report",
    kind: "needs-you",
    detail: "Waiting on: Dana or the team?",
  },
  {
    id: "billing",
    title: "Billing sync",
    kind: "failed",
    detail: "Failed: rate limit after 1,284 invoices",
  },
  { id: "auth", title: "Auth refactor", kind: "done", detail: "Opened PR #482 · on staging" },
  { id: "usage", title: "Usage page", kind: "done", detail: "Shipped to Northwind" },
  { id: "docs", title: "Evalkit docs", kind: "done", detail: "Published 14 pages" },
];

const DONE: Record<string, string> = {
  ingest: "Answered: Kafka · deploying to staging",
  weekly: "Answered: the whole team · sent",
  billing: "Retried · synced all 3,900 invoices",
};

export default function Example() {
  const [items, setItems] = createSignal<AwayItem[]>(BASE);
  const since = Date.now() - 8_040_000;

  return (
    <div style={{ width: "100%", "max-width": "420px" }}>
      <AwaySummary
        since={since}
        items={items()}
        timeStyle="clock"
        defaultCollapsed
        labels={{ showLess: "Fold it back" }}
        onAction={(id) => {
          const detail = DONE[id];
          if (!detail) return;
          setItems((current) =>
            current.map((item) =>
              item.id === id ? { ...item, kind: "done" as const, detail } : item,
            ),
          );
        }}
      />
    </div>
  );
}
