import { createSignal } from "solid-js";
import {
  ReviewCenter,
  type ReviewItem,
  type ReviewResult,
} from "@danzatsu/agent-ui-blocks-solid/review-center";

const NOW = Date.now();

function StripeGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
      <rect width="24" height="24" rx="6" fill="#635BFF" />
      <circle cx="12" cy="12" r="5.5" fill="#fff" fill-opacity="0.9" />
      <circle cx="12" cy="12" r="2.6" fill="#635BFF" />
    </svg>
  );
}

const ITEMS: ReviewItem[] = [
  {
    id: "rotate-stripe",
    title: "Rotate the Stripe API keys",
    agent: "Ops agent",
    type: "Plan",
    risk: "medium",
    confidence: 0.72,
    createdAt: NOW - 11 * 60_000,
    reasoning: "The old key appears in a log from last week; rotate during the low-traffic window.",
    fields: [
      { label: "Window", value: "02:00–02:30 UTC" },
      { label: "Impact", value: "None expected" },
    ],
    steps: [
      { title: "Create a new restricted key", tool: "Stripe", icon: StripeGlyph() },
      {
        title: "Revoke the old key right away",
        tool: "Stripe",
        icon: StripeGlyph(),
        detail: "Workers may still hold it for 15 minutes.",
        flag: true,
      },
      { title: "Deploy the key to both regions", tool: "Vercel", detail: "Two environments." },
      { title: "Verify traffic, then revoke", detail: "Watch for ten minutes of 4xx." },
    ],
    bodyLabel: "Rollout",
    body: "Create the new key, deploy it everywhere, verify traffic, then revoke the old key.",
  },
];

export default function Example() {
  const [line, setLine] = createSignal("Four steps – one is flagged for you.");

  return (
    <div style={{ display: "grid", gap: "12px" }}>
      <span>{line()}</span>
      <ReviewCenter
        items={ITEMS}
        onDecide={(item, result: ReviewResult) =>
          setLine(() =>
            result.decision === "approved"
              ? `Approved the plan for ${item.title}.`
              : `Sent ${item.title} back to the agent.`,
          )
        }
      />
    </div>
  );
}
