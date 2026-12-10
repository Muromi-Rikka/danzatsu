import { defineComponent, h, ref } from "vue";
import {
  ReviewCenter,
  type ReviewItem,
  type ReviewResult,
} from "@danzatsu/agent-ui-blocks-vue/review-center";

const NOW = Date.now();

const ITEMS: ReviewItem[] = [
  {
    id: "invoice-2207",
    title: "Pay INV-2207 from Acme Logistics",
    agent: "Finance agent",
    model: "Gemini 3.8 Pro",
    type: "Invoice",
    risk: "high",
    confidence: 0.55,
    createdAt: NOW - 8 * 60_000,
    reasoning:
      "Amount and line items match PO-118, but the bank details differ from the last six payments.",
    fields: [
      { label: "Amount", value: "$12,480.00" },
      { label: "Due", value: "Oct 24" },
      {
        label: "IBAN",
        value: [{ text: "DE89 •••• 3000", note: "Changed by email two days ago." }],
      },
    ],
    sources: ["INV-2207.pdf", "PO-118"],
  },
  {
    id: "merge-511",
    title: "Merge #511 – retries for webhook delivery",
    agent: "Coder",
    model: "GPT-6 Sol",
    type: "Code change",
    risk: "high",
    confidence: 0.41,
    createdAt: NOW - 9.5 * 60_000,
    reasoning: "Deliveries time out under load – I added retries with backoff. Tests pass.",
    files: [{ path: "src/webhooks/deliver.ts", added: 4, removed: 3, start: 38 }],
    sources: ["PR #511", "CI run 1204"],
  },
  {
    id: "tag-billing",
    title: "Tag 14 tickets as Billing",
    agent: "Triage agent",
    type: "Triage",
    risk: "low",
    confidence: 0.97,
    createdAt: NOW - 2 * 60_000,
    reasoning: "All fourteen mention invoices or charges.",
  },
];

function said(item: ReviewItem, result: ReviewResult): string {
  return result.decision === "approved" ? `Approved ${item.title}.` : `Rejected ${item.title}.`;
}

export default defineComponent({
  name: "Example",
  setup() {
    const line = ref("A 10-minute service level – the first two are already late.");

    return () =>
      h("div", { style: { display: "grid", gap: "12px" } }, [
        h("span", null, line.value),
        h(ReviewCenter, {
          items: ITEMS,
          sla: 10 * 60_000,
          onDecide: (item: ReviewItem, result: ReviewResult) => {
            line.value = said(item, result);
          },
        }),
      ]);
  },
});
