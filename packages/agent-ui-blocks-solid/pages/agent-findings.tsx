import type { JSX } from "@solidjs/web";
import { createEffect, createMemo, createSignal } from "solid-js";
import {
  AgentFindings,
  type Finding,
  type FindingAgent,
} from "@danzatsu/agent-ui-blocks-solid/agent-findings";
import { ModelMark } from "@danzatsu/agent-ui-blocks-solid/marks";
import { slot } from "./slot";

const SECOND = 1_000;
const CYCLE = 26;

interface DemoAgent {
  id: string;
  name: string;
  model: string;
  avatar: JSX.Element;
  total: number;
  finish: number;
  steps: string[];
}

const AGENTS: DemoAgent[] = [
  {
    id: "auditor",
    name: "Auditor",
    model: "Claude Opus 5.5",
    avatar: slot(() => <ModelMark vendor="claude" />),
    total: 24,
    finish: 25,
    steps: [
      "Tracing calls in Vault.withdraw",
      "Checking access control on mint",
      "Reading upgrade paths",
      "Comparing roles with the spec",
    ],
  },
  {
    id: "fuzzer",
    name: "Fuzzer",
    model: "GPT-6 Sol",
    avatar: slot(() => <ModelMark vendor="openai" />),
    total: 18,
    finish: 24,
    steps: [
      "Fuzzing transfer with 10k inputs",
      "Replaying failed sequences",
      "Shrinking a failing case",
      "Fuzzing the oracle feed",
    ],
  },
  {
    id: "prover",
    name: "Prover",
    model: "Gemini 3.8 Pro",
    avatar: slot(() => <ModelMark vendor="gemini" />),
    total: 12,
    finish: 26,
    steps: [
      "Proving totalSupply invariant",
      "Checking balance conservation",
      "Bounding loop iterations",
    ],
  },
  {
    id: "gas",
    name: "Gas review",
    model: "DeepSeek V4",
    avatar: slot(() => <ModelMark vendor="deepseek" />),
    total: 10,
    finish: 17,
    steps: ["Profiling storage reads", "Packing struct slots", "Checking loop costs"],
  },
];

interface DemoFinding {
  t: number;
  id: string;
  agentId: string;
  severity: Finding["severity"];
  title: string;
  location?: string;
}

const FINDINGS: DemoFinding[] = [
  {
    t: -40,
    id: "f0",
    agentId: "gas",
    severity: "note",
    title: "Constant could be immutable",
    location: "Pool.sol:12",
  },
  {
    t: 2,
    id: "f1",
    agentId: "auditor",
    severity: "critical",
    title: "Reentrancy in withdraw()",
    location: "Vault.sol:142",
  },
  {
    t: 4.5,
    id: "f2",
    agentId: "fuzzer",
    severity: "warning",
    title: "Return value of transfer not checked",
    location: "Token.sol:88",
  },
  {
    t: 7,
    id: "f3",
    agentId: "gas",
    severity: "note",
    title: "Loop reads storage on every pass",
    location: "Pool.sol:61",
  },
  {
    t: 9.5,
    id: "f4",
    agentId: "auditor",
    severity: "warning",
    title: "Owner can mint without a cap",
    location: "Token.sol:31",
  },
  {
    t: 12,
    id: "f5",
    agentId: "prover",
    severity: "critical",
    title: "totalSupply can differ from the sum of balances",
    location: "Token.sol:204",
  },
  {
    t: 15,
    id: "f6",
    agentId: "fuzzer",
    severity: "warning",
    title: "Price used without a staleness check",
    location: "Oracle.sol:57",
  },
  {
    t: 18.5,
    id: "f7",
    agentId: "prover",
    severity: "note",
    title: "Loop bound depends on user input",
    location: "Vault.sol:96",
  },
];

const BARE_AGENTS: FindingAgent[] = AGENTS.map((agent) => ({
  id: agent.id,
  name: agent.name,
  model: agent.model,
  avatar: agent.avatar,
  step: agent.steps[0],
  done: 0,
  total: agent.total,
}));

export default function Page() {
  const bare = new URLSearchParams(location.search).get("bare") === "1";
  const initial = Date.now();
  const [start, setStart] = createSignal(initial);
  const [clock, setClock] = createSignal(initial);
  let stopped = false;

  createEffect(
    () => start(),
    (started) => {
      if (bare) return;
      const timer = window.setInterval(() => {
        if (stopped) return;
        const stamp = Date.now();
        if ((stamp - started) / SECOND > CYCLE) {
          setStart(stamp);
          setClock(stamp);
          return;
        }
        setClock(stamp);
      }, 250);
      return () => window.clearInterval(timer);
    },
  );

  const now = () => (bare ? start() : clock());
  const elapsed = createMemo(() => Math.max(0, (now() - start()) / SECOND));

  const agents = createMemo<FindingAgent[]>(() =>
    bare
      ? BARE_AGENTS
      : AGENTS.map((agent) => {
          const share = Math.min(1, elapsed() / agent.finish);
          return {
            id: agent.id,
            name: agent.name,
            model: agent.model,
            avatar: agent.avatar,
            total: agent.total,
            done: Math.floor(share * agent.total),
            step: agent.steps[
              Math.min(agent.steps.length - 1, Math.floor(share * agent.steps.length))
            ],
          };
        }),
  );

  const findings = createMemo<Finding[]>(() =>
    bare
      ? [
          {
            id: "f0",
            agentId: "gas",
            severity: "note",
            title: "Constant could be immutable",
            location: "Pool.sol:12",
            at: start() - 40 * SECOND,
          },
        ]
      : FINDINGS.filter((item) => item.t <= elapsed()).map((item) => ({
          id: item.id,
          agentId: item.agentId,
          severity: item.severity,
          title: item.title,
          location: item.location,
          at: start() + item.t * SECOND,
        })),
  );

  return (
    <div
      onPointerDown={() => {
        stopped = true;
      }}
      onKeyDown={() => {
        stopped = true;
      }}
    >
      <AgentFindings
        agents={agents()}
        findings={findings()}
        title="Verification"
        rows={4}
        now={now()}
        onOpen={() => undefined}
      />
    </div>
  );
}
