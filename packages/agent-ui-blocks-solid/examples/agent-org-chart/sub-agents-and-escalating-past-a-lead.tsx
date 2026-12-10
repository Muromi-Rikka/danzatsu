/* oxlint-disable oxc/no-map-spread */

import { createMemo, createSignal } from "solid-js";
import type { JSX } from "@solidjs/web";
import {
  AgentOrgChart,
  type OrgEscalation,
  type OrgNode,
  type OrgStatus,
} from "@danzatsu/agent-ui-blocks-solid/agent-org-chart";

const avatar = (fill: string) =>
  `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 30'%3E%3Crect width='30' height='30' fill='%23${fill}'/%3E%3Ccircle cx='15' cy='11.5' r='5.2' fill='%236b5b4d'/%3E%3Cpath d='M4.5 30c0-6.6 4.7-10.4 10.5-10.4S25.5 23.4 25.5 30z' fill='%236b5b4d'/%3E%3C/svg%3E`;

interface Logos {
  model: JSX.Element;
  code: JSX.Element;
  test: JSX.Element;
}

const baseNodes = (logos: Logos): OrgNode[] => [
  {
    id: "lena",
    kind: "person",
    name: "Lena Hoffmann",
    role: "Operations lead",
    avatar: avatar("E8DCCB"),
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
    logo: logos.model,
    parent: "mara",
    task: "Reviewing PR #482 – checkout rounding",
    tools: [
      { name: "Code", logo: logos.code },
      { name: "Tests", logo: logos.test },
    ],
  },
  {
    id: "tests",
    kind: "agent",
    name: "Test runner",
    model: "Gemini 3.8 Pro",
    parent: "review",
    task: "Running 214 tests on PR #482",
    tools: [{ name: "Tests", logo: logos.test }],
  },
  {
    id: "docs",
    kind: "agent",
    name: "Docs writer",
    model: "Kimi K2.5",
    logo: logos.model,
    parent: "review",
    task: "Changelog for v2.4",
    tools: [{ name: "Code", logo: logos.code }],
  },
];

export default function Example() {
  const logos = createMemo<Logos>(() => ({
    model: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4z" fill="currentColor" />
      </svg>
    ),
    code: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M9 6 4 12l5 6M15 6l5 6-5 6"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    ),
    test: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M5 4h14M8 4v9a4 4 0 0 0 8 0V4M4 20h16"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
        />
      </svg>
    ),
  }));

  const [statuses, setStatuses] = createSignal<Record<string, OrgStatus>>({
    review: "working",
    tests: "waiting",
    docs: "idle",
  });
  const [escalations, setEscalations] = createSignal<OrgEscalation[]>([
    { id: "e2", from: "tests", to: "lena", label: "Release blocked" },
  ]);

  const resolve = (escalation: OrgEscalation) => {
    setEscalations((list) => list.filter((item) => item.id !== escalation.id));
    setStatuses((state) => ({ ...state, [escalation.from]: "working" }));
  };

  const nodes = createMemo<OrgNode[]>(() =>
    baseNodes(logos()).map((node) =>
      node.kind === "agent" ? { ...node, status: statuses()[node.id] ?? "idle" } : node,
    ),
  );

  return (
    <AgentOrgChart
      title="Engineering"
      nodes={nodes()}
      escalations={escalations()}
      onApprove={resolve}
      onReply={resolve}
    />
  );
}
