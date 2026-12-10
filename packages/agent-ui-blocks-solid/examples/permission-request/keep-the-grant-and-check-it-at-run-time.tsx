import { createMemo, createSignal } from "solid-js";
import {
  PermissionRequest,
  type PermissionDecision,
  type PermissionPreview,
} from "@danzatsu/agent-ui-blocks-solid/permission-request";

function MailGlyph() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      stroke-width="1.3"
      aria-hidden="true"
    >
      <rect x="1.8" y="3.2" width="12.4" height="9.6" rx="1.4" />
      <path d="m2.4 4 5.6 4.6L13.6 4" />
    </svg>
  );
}

const NOW = Date.now();

const RECIPIENTS: PermissionPreview[] = [
  { id: "a", label: "anna.berg@northwind.com", meta: "Trial ends Fri", icon: <MailGlyph /> },
  { id: "b", label: "j.chen@lumen.io", meta: "Trial ends Sat", icon: <MailGlyph /> },
  { id: "c", label: "maria@acme-retail.co", meta: "Trial ends Sat", icon: <MailGlyph /> },
];

export default function Example() {
  const [grant, setGrant] = createSignal<PermissionDecision | null>(null);
  const [run, setRun] = createSignal<string | null>(null);
  const preview = createMemo<PermissionPreview[]>(() => RECIPIENTS);
  const allowed = () => {
    const current = grant();
    return current?.allow === true && (current.scope !== "timed" || (current.until ?? 0) > NOW);
  };

  return (
    <div style={{ display: "grid", gap: "12px" }}>
      <PermissionRequest
        agent={{ name: "Sales agent", model: "DeepSeek V4" }}
        action="send 40 emails"
        target="Gmail · to customers"
        risk="risky"
        reason="Follow-ups for everyone who started a trial last week and hasn't logged in since."
        previewTitle="Recipients"
        preview={preview()}
        decision={grant()}
        onDecisionChange={(next) => {
          setRun(null);
          setGrant(next);
        }}
      />
      <div style={{ display: "grid", gap: "6px" }}>
        <span>
          Run-time check:{" "}
          {allowed() ? "allowed to send" : "no live grant – the agent must ask again"}
        </span>
        <button
          type="button"
          onClick={() => setRun(allowed() ? "Ran – sent 40 emails." : "Stopped – asked you first.")}
        >
          Run “send 40 emails”
        </button>
        {run() ? <span>{run()}</span> : null}
      </div>
    </div>
  );
}
