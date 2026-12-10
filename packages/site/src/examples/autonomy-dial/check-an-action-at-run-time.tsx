import { useState } from "react";
import {
  asksFirst,
  AutonomyDial,
  type AgentAction,
  type AutonomyLevel,
} from "@danzatsu/agent-ui-blocks/autonomy-dial";

const ACTIONS: AgentAction[] = [
  { id: "read", label: "Read files and docs", risk: "safe" },
  { id: "draft", label: "Draft emails", risk: "safe" },
  { id: "send", label: "Send emails", risk: "risky" },
  { id: "delete", label: "Delete files", risk: "destructive" },
  { id: "spend", label: "Spend money", risk: "destructive" },
];

const SEND = ACTIONS.find((action) => action.id === "send") ?? ACTIONS[0]!;

export default function Example() {
  const [level, setLevel] = useState<AutonomyLevel>(1);
  const [pinned, setPinned] = useState<string[]>(["spend"]);
  const [outcome, setOutcome] = useState<string | null>(null);
  const asks = asksFirst(SEND, level, pinned);

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <AutonomyDial
        title="Sales agent"
        actions={ACTIONS}
        level={level}
        onLevelChange={setLevel}
        pinned={pinned}
        onPinnedChange={setPinned}
      />
      <div style={{ display: "grid", gap: 6 }}>
        <span>
          Run-time check · “Send emails”: {asks ? "asks you first" : "runs straight away"}
        </span>
        <button
          type="button"
          onClick={() =>
            setOutcome(asks ? "Paused – waiting for your approval." : "Ran – no approval needed.")
          }
        >
          Run “Send emails”
        </button>
        {outcome ? <span>{outcome}</span> : null}
      </div>
    </div>
  );
}
