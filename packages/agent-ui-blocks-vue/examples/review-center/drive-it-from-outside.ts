import { defineComponent, h, ref } from "vue";
import {
  ReviewCenter,
  type ReviewItem,
  type ReviewResult,
} from "@danzatsu/agent-ui-blocks-vue/review-center";

const NOW = Date.now();

const ITEMS: ReviewItem[] = [
  {
    id: "merge-511",
    title: "Merge #511 – retries for webhook delivery",
    agent: "Coder",
    model: "GPT-6 Sol",
    type: "Code change",
    risk: "high",
    confidence: 0.41,
    createdAt: NOW - 28 * 60_000,
    reasoning: "Deliveries time out under load – I added retries with backoff. Tests pass.",
    files: [{ path: "src/webhooks/deliver.ts", added: 4, removed: 3, start: 38 }],
  },
  {
    id: "tag-billing",
    title: "Tag 14 tickets as Billing",
    agent: "Triage agent",
    type: "Triage",
    risk: "low",
    confidence: 0.97,
    createdAt: NOW - 6 * 60_000,
    reasoning: "All fourteen mention invoices or charges.",
  },
];

interface ReviewCenterHandle {
  approve: () => void;
  reject: (reason?: string) => void;
  next: () => void;
}

export default defineComponent({
  name: "Example",
  setup() {
    const handle = ref<ReviewCenterHandle | null>(null);
    const line = ref("Drive the center from your own shortcuts.");

    return () =>
      h("div", { style: { display: "grid", gap: "12px" } }, [
        h("div", { style: { display: "flex", gap: "8px", flexWrap: "wrap" } }, [
          h("button", { type: "button", onClick: () => handle.value?.approve() }, "Approve next"),
          h(
            "button",
            { type: "button", onClick: () => handle.value?.reject("Not allowed") },
            "Reject as not allowed",
          ),
          h("button", { type: "button", onClick: () => handle.value?.next() }, "Skip to next"),
        ]),
        h("span", null, line.value),
        h(ReviewCenter, {
          ref: handle,
          items: ITEMS,
          onDecide: (item: ReviewItem, result: ReviewResult) => {
            line.value =
              result.decision === "approved"
                ? `Approved from outside: ${item.title}.`
                : `Rejected from outside: ${item.title}${result.reason ? ` – ${result.reason}` : ""}.`;
          },
        }),
      ]);
  },
});
