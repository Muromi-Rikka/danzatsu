import { createMemo } from "solid-js";
import { AgentLedger, type RecordEntry } from "@danzatsu/agent-ui-blocks-solid/agent-ledger";

const SECOND = 1000;
const BASE = Date.now();

const GitHubMark = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="9" fill="#24292f" />
    <path d="M7.5 8.5l4 3 4-3" stroke="#fff" stroke-width="1.5" fill="none" />
  </svg>
);

const VercelMark = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 3l10 18H2z" fill="#111" />
  </svg>
);

const StripeMark = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="2" y="2" width="20" height="20" rx="4" fill="#635bff" />
    <path
      d="M9 15c1 1 5 1 5-1.5S9.5 11 9.5 9c0-2 3.5-2.4 4.5-1"
      stroke="#fff"
      stroke-width="1.6"
      fill="none"
    />
  </svg>
);

const NotionMark = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="2" y="2" width="20" height="20" rx="3" fill="#111" />
    <path d="M7 18V6l8 12V6" stroke="#fff" stroke-width="1.7" fill="none" />
  </svg>
);

const HubSpotMark = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="9" fill="#ff7a59" />
    <circle cx="12" cy="12" r="3" fill="#fff" />
  </svg>
);

const SlackMark = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="5" y="5" width="6" height="6" rx="3" fill="#36C5F0" />
    <rect x="13" y="5" width="6" height="6" rx="3" fill="#2EB67D" />
    <rect x="5" y="13" width="6" height="6" rx="3" fill="#ECB22E" />
    <rect x="13" y="13" width="6" height="6" rx="3" fill="#E01E5A" />
  </svg>
);

export default function Example() {
  const entries = createMemo<RecordEntry[]>(() => [
    {
      id: "pr",
      action: "Merged PR #482",
      target: "Pricing page v2",
      system: "GitHub",
      icon: <GitHubMark />,
      at: BASE - 13 * SECOND,
      change: ["pricing-v2", "main"],
    },
    {
      id: "deploy",
      action: "Deployed",
      target: "danzatsu.dev",
      system: "Vercel",
      icon: <VercelMark />,
      at: BASE - 10 * SECOND,
      change: ["#481", "#483 in production"],
      dependsOn: ["pr"],
    },
    {
      id: "price",
      action: "Changed price",
      target: "Pro plan",
      system: "Stripe",
      icon: <StripeMark />,
      at: BASE - 7 * SECOND,
      change: ["$29 / month", "$34 / month"],
    },
    {
      id: "faq",
      action: "Updated page",
      target: "Pricing FAQ",
      system: "Notion",
      icon: <NotionMark />,
      at: BASE - 5 * SECOND,
      change: ["3 answers", "3 answers rewritten"],
    },
    {
      id: "deals",
      action: "Updated 212 deals",
      target: "Renewals in Q4",
      system: "HubSpot",
      icon: <HubSpotMark />,
      at: BASE - 3 * SECOND,
      change: ["$29 per seat", "$34 per seat"],
      dependsOn: ["price"],
    },
    {
      id: "post",
      action: "Posted in #launch",
      target: "New pricing is live",
      system: "Slack",
      icon: <SlackMark />,
      at: BASE - 1 * SECOND,
      detail: "With a link to the pricing page",
      dependsOn: ["deploy"],
      reversible: false,
    },
  ]);

  return <AgentLedger entries={entries()} agent="Launch agent" now={BASE} />;
}
