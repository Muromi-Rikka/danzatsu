import { createMemo, createSignal } from "solid-js";
import {
  asksFirst,
  AutonomyDial,
  type AgentAction,
  type AutonomyLevel,
} from "@danzatsu/agent-ui-blocks-solid/autonomy-dial";

const ACTIONS: AgentAction[] = [
  { id: "read", label: "Read files and docs", risk: "safe" },
  { id: "draft", label: "Draft emails", risk: "safe" },
  { id: "send", label: "Send emails", risk: "risky" },
  { id: "delete", label: "Delete files", risk: "destructive" },
  { id: "spend", label: "Spend money", risk: "destructive" },
];

const SEND = ACTIONS.find((action) => action.id === "send") ?? ACTIONS[0]!;

export default function Example() {
  const [level, setLevel] = createSignal<AutonomyLevel>(1);
  const [pinned, setPinned] = createSignal<string[]>(["spend"]);
  const [outcome, setOutcome] = createSignal<string | null>(null);
  const asks = createMemo(() => asksFirst(SEND, level(), pinned()));

  return (
    <div style={{ display: "grid", gap: "12px" }}>
      <AutonomyDial
        title="Sales agent"
        actions={ACTIONS}
        level={level()}
        onLevelChange={setLevel}
        pinned={pinned()}
        onPinnedChange={setPinned}
      />
      <div style={{ display: "grid", gap: "6px" }}>
        <span>
          Run-time check · “Send emails”: {asks() ? "asks you first" : "runs straight away"}
        </span>
        <button
          type="button"
          onClick={() =>
            setOutcome(asks() ? "Paused – waiting for your approval." : "Ran – no approval needed.")
          }
        >
          Run “Send emails”
        </button>
        {outcome() ? <span>{outcome()}</span> : null}
      </div>
    </div>
  );
}
