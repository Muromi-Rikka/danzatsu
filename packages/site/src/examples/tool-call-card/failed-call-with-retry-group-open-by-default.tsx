import { useEffect, useRef, useState } from "react";
import {
  ToolCallCard,
  ToolCallGroup,
  type ToolCallStatus,
} from "@danzatsu/agent-ui-blocks/tool-call-card";

const HITS = {
  hits: [
    { title: "Refund policy", section: "Payments", score: 0.92 },
    { title: "Double charges", section: "Billing", score: 0.87 },
    { title: "Refund timelines", section: "Payments", score: 0.81 },
  ],
  took_ms: 380,
};

export default function Example() {
  const [fetchStatus, setFetchStatus] = useState<ToolCallStatus>("error");
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const retry = () => {
    setFetchStatus("running");
    timer.current = window.setTimeout(() => setFetchStatus("success"), 900);
  };

  return (
    <div style={{ display: "grid", gap: 10, width: "100%", maxWidth: 520 }}>
      <ToolCallGroup defaultOpen label="Checked the knowledge base">
        <ToolCallCard
          name="kb.search"
          status="success"
          args={{ q: "refund policy" }}
          result={HITS}
          duration={380}
        />
        <ToolCallCard
          name="kb.fetch"
          status={fetchStatus}
          args={{ id: "doc_381" }}
          result={
            fetchStatus === "success"
              ? { id: "doc_381", title: "Refunds and double charges", words: 1840 }
              : undefined
          }
          error={
            fetchStatus === "error" ? "403 – the agent has no access to this space" : undefined
          }
          duration={fetchStatus === "success" ? 940 : undefined}
          onRetry={fetchStatus === "error" ? retry : undefined}
        />
      </ToolCallGroup>
    </div>
  );
}
