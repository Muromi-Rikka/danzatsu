import { defineComponent, h } from "vue";
import { Toaster, useToast } from "@danzatsu/agent-ui-vue/toast";

const button = {
  padding: "8px 14px",
  border: "1px solid #e5e5e5",
  borderRadius: "8px",
  background: "#ffffff",
  fontSize: "13px",
  cursor: "pointer",
};

export default defineComponent({
  name: "DzPage",
  setup() {
    const { toast, dismiss } = useToast();

    return () =>
      h("div", { style: { width: "100%", maxWidth: "520px", display: "grid", gap: "14px" } }, [
        h("div", null, [
          h("span", { style: { fontSize: "14px", fontWeight: 600 } }, "Notifications"),
          h(
            "p",
            { style: { margin: "6px 0 0", fontSize: "13px", color: "#71717a" } },
            "Toasts stack in the corner, pause on hover, and close on Escape or a swipe.",
          ),
        ]),
        h("div", { style: { display: "flex", flexWrap: "wrap", gap: "8px" } }, [
          h(
            "button",
            { type: "button", style: button, onClick: () => toast("Background task finished.") },
            "Summary",
          ),
          h(
            "button",
            {
              type: "button",
              style: button,
              onClick: () => toast.success("Invoices 1,001–1,284 synced"),
            },
            "Success",
          ),
          h(
            "button",
            {
              type: "button",
              style: button,
              onClick: () => toast.error("Billing sync stopped: 429 from Stripe"),
            },
            "Error",
          ),
          h(
            "button",
            {
              type: "button",
              style: button,
              onClick: () => toast.warning("Rate limit reached; retrying in 30s"),
            },
            "Warning",
          ),
          h("button", { type: "button", style: button, onClick: () => dismiss() }, "Dismiss all"),
        ]),
        h(Toaster),
      ]);
  },
});
