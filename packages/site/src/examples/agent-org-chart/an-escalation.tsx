import { useState } from "react";
import {
  AgentOrgChart,
  type OrgEscalation,
  type OrgNode,
  type OrgStatus,
} from "@danzatsu/agent-ui-blocks/agent-org-chart";

const avatar = (fill: string) =>
  `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 30'%3E%3Crect width='30' height='30' fill='%23${fill}'/%3E%3Ccircle cx='15' cy='11.5' r='5.2' fill='%236b5b4d'/%3E%3Cpath d='M4.5 30c0-6.6 4.7-10.4 10.5-10.4S25.5 23.4 25.5 30z' fill='%236b5b4d'/%3E%3C/svg%3E`;

const ModelLogo = (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4z" fill="currentColor" />
  </svg>
);

const TicketLogo = (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M4 9a2 2 0 0 0 0 6v3h16v-3a2 2 0 0 0 0-6V6H4z"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

const CardLogo = (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="3" y="5" width="18" height="14" rx="2.5" stroke="currentColor" strokeWidth="2" />
    <path d="M3 10h18M7 15h4" stroke="currentColor" strokeWidth="2" />
  </svg>
);

const CodeLogo = (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M9 6 4 12l5 6M15 6l5 6-5 6"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const NODES: OrgNode[] = [
  {
    id: "lena",
    kind: "person",
    name: "Lena Hoffmann",
    role: "Operations lead",
    avatar: avatar("E8DCCB"),
  },
  {
    id: "noah",
    kind: "person",
    name: "Noah Bennett",
    role: "Support lead",
    avatar: avatar("CBD9E8"),
    parent: "lena",
  },
  {
    id: "triage",
    kind: "agent",
    name: "Triage",
    model: "Mistral Small 3.2",
    logo: ModelLogo,
    parent: "noah",
    task: "Sorting 38 new tickets by urgency",
    tools: [
      { name: "Tickets", logo: TicketLogo },
      { name: "Billing", logo: CardLogo },
    ],
  },
  {
    id: "refunds",
    kind: "agent",
    name: "Refunds",
    model: "Kimi K2.5",
    logo: ModelLogo,
    parent: "noah",
    task: "Order #48213 – charged twice",
    tools: [
      { name: "Billing", logo: CardLogo },
      { name: "Code", logo: CodeLogo },
    ],
  },
  {
    id: "mara",
    kind: "person",
    name: "Mara Lindqvist",
    role: "Engineering lead",
    avatar: avatar("E3CBD9"),
    parent: "lena",
  },
  {
    id: "review",
    kind: "agent",
    name: "Code review",
    model: "GPT-5",
    logo: ModelLogo,
    parent: "mara",
    task: "Reviewing PR #482 – checkout rounding",
    tools: [
      { name: "Code", logo: CodeLogo },
      { name: "Tickets", logo: TicketLogo },
    ],
  },
  {
    id: "docs",
    kind: "agent",
    name: "Docs writer",
    model: "Kimi K2.5",
    logo: ModelLogo,
    parent: "mara",
    task: "Changelog for v2.4",
    tools: [{ name: "Tickets", logo: TicketLogo }],
  },
];

export default function Example() {
  const [statuses, setStatuses] = useState<Record<string, OrgStatus>>({
    triage: "working",
    refunds: "waiting",
    review: "working",
    docs: "idle",
  });
  const [escalations, setEscalations] = useState<OrgEscalation[]>([
    { id: "e1", from: "refunds", label: "Refund €640 for order #48213?" },
  ]);

  const resolve = (escalation: OrgEscalation) => {
    setEscalations((list) => list.filter((item) => item.id !== escalation.id));
    setStatuses((state) => ({ ...state, [escalation.from]: "working" }));
  };

  const nodes = NODES.map((node) =>
    node.kind === "agent" ? Object.assign({}, node, { status: statuses[node.id] ?? "idle" }) : node,
  );

  return (
    <AgentOrgChart
      title="Operations"
      nodes={nodes}
      escalations={escalations}
      onApprove={resolve}
      onReply={resolve}
    />
  );
}
