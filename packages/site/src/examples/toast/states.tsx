import { Toaster, useToast } from "@danzatsu/agent-ui/toast";

const button = {
  justifySelf: "start",
  display: "inline-flex",
  alignItems: "center",
  height: 36,
  padding: "0 16px",
  border: "1px solid var(--dz-border-strong, rgba(0, 0, 0, 0.13))",
  borderRadius: "calc(var(--dz-radius, 7px) + 1px)",
  background: "var(--dz-surface, #ffffff)",
  color: "var(--dz-ink, rgba(0, 0, 0, 0.88))",
  fontFamily: "var(--dz-font, Inter, sans-serif)",
  fontSize: 14,
  fontWeight: 500,
  cursor: "pointer",
  boxShadow: "0 1px 2px rgba(0, 0, 0, 0.05)",
};

export default function Example() {
  const { toast } = useToast();

  return (
    <div style={{ display: "grid", gap: 12, width: "100%", maxWidth: 520 }}>
      <div style={{ display: "grid", gap: 4 }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>Alert severity</span>
        <span style={{ fontSize: 13, color: "var(--dz-muted, rgba(0, 0, 0, 0.45))" }}>
          Error, info and warning toasts share one region.
        </span>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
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
