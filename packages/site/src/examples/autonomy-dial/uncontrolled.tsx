import { useState } from "react";
import {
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

const LEVEL_WORD: Record<AutonomyLevel, string> = {
  0: "Always ask",
  1: "If risky",
  2: "Full auto",
};

export default function Example() {
  const [save, setSave] = useState({ level: 0 as AutonomyLevel, pinned: ["spend"] });

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <AutonomyDial
        title="Sales agent"
        actions={ACTIONS}
        defaultLevel={0}
        defaultPinned={["spend"]}
        onLevelChange={(level) => setSave((current) => ({ ...current, level }))}
        onPinnedChange={(pinned) => setSave((current) => ({ ...current, pinned }))}
      />
      <span>
        Saved: {LEVEL_WORD[save.level]} · locked{" "}
        {save.pinned.length > 0 ? save.pinned.join(", ") : "nothing yet"}
      </span>
    </div>
  );
}
