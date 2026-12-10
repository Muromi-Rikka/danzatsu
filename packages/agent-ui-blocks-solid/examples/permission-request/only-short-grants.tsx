import { createSignal } from "solid-js";
import {
  PermissionRequest,
  type PermissionDecision,
  type PermissionPreview,
} from "@danzatsu/agent-ui-blocks-solid/permission-request";

const TABLES: PermissionPreview[] = [
  { id: "invoices", label: "invoices", meta: "4,120 rows" },
  { id: "charges", label: "charges", meta: "18,904 rows" },
  { id: "refunds", label: "refunds", meta: "312 rows" },
];

export default function Example() {
  const [grant, setGrant] = createSignal<PermissionDecision | null>(null);

  return (
    <div style={{ display: "grid", gap: "12px" }}>
      <PermissionRequest
        agent={{ name: "Ops agent", model: "Gemini 3.8 Flash" }}
        action="read the billing table"
        target="warehouse · read-only"
        risk="safe"
        reason="Reconciling last month's refunds against the invoices table."
        previewTitle="Tables in scope"
        preview={TABLES}
        scopes={["once", "timed"]}
        duration={15}
        decision={grant()}
        onDecisionChange={setGrant}
      />
      <span>
        {grant() === null
          ? "Waiting for you – no grant yet."
          : grant()?.allow
            ? grant()?.scope === "timed"
              ? "Granted until the 15-minute window runs out."
              : "Granted once – the next read asks again."
            : "Declined – the agent has to ask again."}
      </span>
    </div>
  );
}
