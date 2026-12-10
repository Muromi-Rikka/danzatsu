import { Toaster, useToast } from "@danzatsu/agent-ui-solid/toast";

const button = {
  "justify-self": "start",
  display: "inline-flex",
  "align-items": "center",
  height: "36px",
  padding: "0 16px",
  border: "1px solid var(--dz-border-strong, rgba(0, 0, 0, 0.13))",
  "border-radius": "calc(var(--dz-radius, 7px) + 1px)",
  background: "var(--dz-surface, #ffffff)",
  color: "var(--dz-ink, rgba(0, 0, 0, 0.88))",
  "font-family": "var(--dz-font, Inter, sans-serif)",
  "font-size": "14px",
  "font-weight": "500",
  cursor: "pointer",
  "box-shadow": "0 1px 2px rgba(0, 0, 0, 0.05)",
};

export default function Example() {
  const { toast } = useToast();

  return (
    <div style={{ display: "grid", gap: "12px", width: "100%", "max-width": "520px" }}>
      <div style={{ display: "grid", gap: "4px" }}>
        <span style={{ "font-size": "13px", "font-weight": 600 }}>Alert severity</span>
        <span style={{ "font-size": "13px", color: "var(--dz-muted, rgba(0, 0, 0, 0.45))" }}>
          Error, info and warning toasts share one region.
        </span>
      </div>
      <div style={{ display: "flex", "flex-wrap": "wrap", gap: "8px" }}>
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
          onClick={() => toast.info("Approval requested from Dana")}
        >
          Info
        </button>
        <button
          type="button"
          style={button}
          onClick={() => toast.warning("Rate limit reached; retrying in 30s")}
        >
          Warning
        </button>
      </div>
      <Toaster side="top" align="center" />
    </div>
  );
}
