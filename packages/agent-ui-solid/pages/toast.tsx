import { Toaster, useToast } from "@danzatsu/agent-ui-solid/toast";

const button = {
  padding: "8px 14px",
  border: "1px solid #e5e5e5",
  "border-radius": "8px",
  background: "#ffffff",
  "font-size": "13px",
  cursor: "pointer",
};

export default function Page() {
  const { toast, dismiss } = useToast();

  return (
    <div style={{ width: "100%", "max-width": "520px", display: "grid", gap: "14px" }}>
      <div>
        <span style={{ "font-size": "14px", "font-weight": 600 }}>Notifications</span>
        <p style={{ margin: "6px 0 0", "font-size": "13px", color: "#71717a" }}>
          Toasts stack in the corner, pause on hover, and close on Escape or a swipe.
        </p>
      </div>
      <div style={{ display: "flex", "flex-wrap": "wrap", gap: "8px" }}>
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
