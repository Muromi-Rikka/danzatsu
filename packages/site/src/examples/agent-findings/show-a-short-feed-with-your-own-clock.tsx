import { useEffect, useState } from "react";
import {
  AgentFindings,
  type Finding,
  type FindingAgent,
} from "@danzatsu/agent-ui-blocks/agent-findings";

const SECOND = 1000;
const BASE = Date.now();

const Mark = ({ color }: { color: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="9" fill={color} />
  </svg>
);

const AGENTS: FindingAgent[] = [
  {
    id: "auditor",
    name: "Auditor",
    model: "Claude Opus 5.5",
    avatar: <Mark color="#D97757" />,
    step: "Checking access control on mint",
    done: 21,
    total: 24,
    status: "running",
  },
  {
    id: "gas",
    name: "Gas review",
    model: "DeepSeek V4",
    avatar: <Mark color="#7c3aed" />,
    step: "Profiling storage reads",
    done: 8,
    total: 10,
    status: "running",
  },
];

const FINDINGS: Finding[] = [
  {
    id: "f1",
    agentId: "auditor",
    severity: "critical",
    title: "Reentrancy in withdraw()",
    location: "Vault.sol:142",
    at: BASE - 34 * SECOND,
  },
  {
    id: "f2",
    agentId: "gas",
    severity: "note",
    title: "Constant could be immutable",
    location: "Pool.sol:12",
    at: BASE - 18 * SECOND,
  },
  {
    id: "f3",
    agentId: "auditor",
    severity: "warning",
    title: "Owner can mint without a cap",
    location: "Token.sol:31",
    at: BASE - 7 * SECOND,
  },
  {
    id: "f4",
    agentId: "gas",
    severity: "note",
    title: "Loop reads storage on every pass",
    location: "Pool.sol:61",
    at: BASE - 2 * SECOND,
  },
];

export default function Example() {
  const [now, setNow] = useState(BASE);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  return <AgentFindings agents={AGENTS} findings={FINDINGS} rows={2} now={now} />;
}
