import { createMemo, createSignal } from "solid-js";
import {
  AgentFindings,
  type Finding,
  type FindingAgent,
} from "@danzatsu/agent-ui-blocks-solid/agent-findings";

const SECOND = 1000;
const BASE = Date.now();

const Mark = (props: { color: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="9" fill={props.color} />
  </svg>
);

export default function Example() {
  const agents = createMemo<FindingAgent[]>(() => [
    {
      id: "auditor",
      name: "Auditor",
      model: "Claude Opus 5.5",
      avatar: <Mark color="#D97757" />,
      step: "Tracing calls in Vault.withdraw",
      done: 18,
      total: 24,
      status: "running",
    },
    {
      id: "fuzzer",
      name: "Fuzzer",
      model: "GPT-6 Sol",
      avatar: <Mark color="#10A37F" />,
      step: "Fuzzing transfer with 10k inputs",
      done: 11,
      total: 18,
      status: "running",
    },
    {
      id: "prover",
      name: "Prover",
      model: "Gemini 3.8 Pro",
      avatar: <Mark color="#4285F4" />,
      step: "Proving totalSupply invariant",
      done: 7,
      total: 12,
      status: "running",
    },
  ]);

  const findings = createMemo<Finding[]>(() => [
    {
      id: "f1",
      agentId: "auditor",
      severity: "critical",
      title: "Reentrancy in withdraw()",
      location: "Vault.sol:142",
      at: BASE - 40 * SECOND,
    },
    {
      id: "f2",
      agentId: "fuzzer",
      severity: "warning",
      title: "Return value of transfer not checked",
      location: "Token.sol:88",
      at: BASE - 24 * SECOND,
    },
    {
      id: "f3",
      agentId: "prover",
      severity: "critical",
      title: "totalSupply can differ from the sum of balances",
      location: "Token.sol:204",
      at: BASE - 9 * SECOND,
    },
  ]);

  const [selected, setSelected] = createSignal<Finding | null>(null);

  return (
    <div style={{ display: "grid", gap: "8px", width: "100%", "max-width": "620px" }}>
      <AgentFindings
        title="Security audit"
        agents={agents()}
        findings={findings()}
        now={BASE}
        onOpen={(finding) => setSelected(() => finding)}
      />
      <p style={{ display: "flex", gap: "6px", padding: "0 2px" }}>
        {selected()
          ? `Open in review: ${selected()!.title} · ${selected()!.location ?? "no location"}`
          : "Click a finding to open it in your review tool"}
      </p>
    </div>
  );
}
