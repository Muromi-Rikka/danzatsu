import { defineComponent, h, onUnmounted, shallowRef } from "vue";
import { AwaySummary, type AwayItem } from "@danzatsu/agent-ui-blocks-vue/away-summary";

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

export default defineComponent({
  name: "Example",
  setup() {
    const items = shallowRef<AwayItem[]>(BASE);
    const since = Date.now() - 8_040_000;
    const timers: number[] = [];
    onUnmounted(() => {
      for (const timer of timers) window.clearTimeout(timer);
    });

    const settle = (id: string) => {
      const outcome = OUTCOME[id];
      if (!outcome) return;
      items.value = items.value.map((item) => (item.id === id ? { ...item, ...outcome } : item));
    };

    const act = (id: string, item: AwayItem) => {
      if (item.kind !== "failed") {
        settle(id);
        return;
      }
      const { promise, resolve } = Promise.withResolvers<void>();
      timers.push(
        window.setTimeout(() => {
          settle(id);
          resolve();
        }, 1400),
      );
      return promise;
    };

    return () =>
      h("div", { style: { width: "100%", maxWidth: "420px" } }, [
        h(AwaySummary, { since, items: items.value, onAction: act }),
      ]);
  },
});
