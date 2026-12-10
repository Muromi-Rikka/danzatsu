import { createSignal } from "solid-js";
import { AgentLedger, type RecordEntry } from "@danzatsu/agent-ui-blocks-solid/agent-ledger";

const SECOND = 1000;
const BASE = Date.now();

const ENTRIES: RecordEntry[] = [
  {
    id: "pr",
    action: "Merged PR #482",
    target: "Pricing page v2",
    system: "GitHub",
    at: BASE - 11 * SECOND,
    change: ["pricing-v2", "main"],
  },
  {
    id: "deploy",
    action: "Deployed",
    target: "danzatsu.dev",
    system: "Vercel",
    at: BASE - 9 * SECOND,
    change: ["#481", "#483 in production"],
    dependsOn: ["pr"],
  },
  {
    id: "price",
    action: "Changed price",
    target: "Pro plan",
    system: "Stripe",
    at: BASE - 7 * SECOND,
    change: ["$29 / month", "$34 / month"],
  },
  {
    id: "coupon",
    action: "Created coupon",
    target: "LAUNCH20",
    system: "Stripe",
    at: BASE - 5 * SECOND,
    detail: "20% off the first year · ends in 7 days",
  },
  {
    id: "faq",
    action: "Updated page",
    target: "Pricing FAQ",
    system: "Notion",
    at: BASE - 3 * SECOND,
    change: ["3 answers", "3 answers rewritten"],
  },
  {
    id: "deals",
    action: "Updated 212 deals",
    target: "Renewals in Q4",
    system: "HubSpot",
    at: BASE - 1 * SECOND,
    change: ["$29 per seat", "$34 per seat"],
    dependsOn: ["price"],
  },
];

export default function Example() {
  const [reverted, setReverted] = createSignal<string[]>([]);

  return (
    <AgentLedger
      entries={ENTRIES}
      agent="Launch agent"
      now={BASE}
      reverted={reverted()}
      onUndo={(ids) =>
        setReverted((current) => [...current, ...ids.filter((id) => !current.includes(id))])
      }
      onRedo={(ids) => setReverted((current) => current.filter((id) => !ids.includes(id)))}
    />
  );
}
