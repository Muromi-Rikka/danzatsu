import { defineComponent, h, shallowRef } from "vue";
import {
  AgentFindings,
  type Finding,
  type FindingAgent,
} from "@danzatsu/agent-ui-blocks-vue/agent-findings";
import type { VNode } from "vue";

const SECOND = 1000;
const BASE = Date.now();

const Mark = (color: string): VNode =>
  h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    h("circle", { cx: "12", cy: "12", r: "9", fill: color }),
  ]);

const AGENTS: FindingAgent[] = [
  {
    id: "auditor",
    name: "Auditor",
    model: "Claude Opus 5.5",
    avatar: Mark("#D97757"),
    step: "Tracing calls in Vault.withdraw",
    done: 18,
    total: 24,
    status: "running",
  },
  {
    id: "fuzzer",
    name: "Fuzzer",
    model: "GPT-6 Sol",
    avatar: Mark("#10A37F"),
    step: "Fuzzing transfer with 10k inputs",
    done: 11,
    total: 18,
    status: "running",
  },
  {
    id: "prover",
    name: "Prover",
    model: "Gemini 3.8 Pro",
    avatar: Mark("#4285F4"),
    step: "Proving totalSupply invariant",
    done: 7,
    total: 12,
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
];

export default defineComponent({
  name: "Example",
  setup() {
    const selected = shallowRef<Finding | null>(null);

    return () =>
      h("div", { style: { display: "grid", gap: "8px", width: "100%", maxWidth: "620px" } }, [
        h(AgentFindings, {
          title: "Security audit",
          agents: AGENTS,
          findings: FINDINGS,
          now: BASE,
          onOpen: (finding: Finding) => {
            selected.value = finding;
          },
        }),
        h("p", { style: { display: "flex", gap: "6px", padding: "0 2px" } }, [
          selected.value
            ? `Open in review: ${selected.value.title} · ${selected.value.location ?? "no location"}`
            : "Click a finding to open it in your review tool",
        ]),
      ]);
  },
});
