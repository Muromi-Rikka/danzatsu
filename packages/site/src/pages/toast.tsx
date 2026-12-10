import { Toaster, useToast } from "@danzatsu/agent-ui/toast";

const button = {
  padding: "8px 14px",
  border: "1px solid var(--dz-border, #e5e5e5)",
  borderRadius: 8,
  background: "var(--dz-surface, #ffffff)",
  fontSize: 13,
  cursor: "pointer",
};

export default function Page() {
  const { toast, dismiss } = useToast();

  return (
    <div style={{ width: "100%", maxWidth: 520, display: "grid", gap: 14 }}>
      <div>
        <span style={{ fontSize: 14, fontWeight: 600 }}>Notifications</span>
        <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--dz-muted, #71717a)" }}>
          Toasts stack in the corner, pause on hover, and close on Escape or a swipe.
        </p>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <button type="button" style={button} onClick={() => toast("Background task finished.")}>
          Summary
        </button>
        <button
          type="button"
          style={button}
          onClick={() => toast.success("Invoices 1,001–1,284 synced")}
        >
          Success
        </button>
        <button
          type="button"
          style={button}
          onClick={() => toast.error("Billing sync stopped: 429 from Stripe")}
        >
          Error
        </button>
        <button
          type="button"
          style={button}
          onClick={() => toast.warning("Rate limit reached; retrying in 30s")}
        >
          Warning
        </button>
        <button type="button" style={button} onClick={() => dismiss()}>
          Dismiss all
        </button>
      </div>
      <Toaster />
    </div>
  );
}
