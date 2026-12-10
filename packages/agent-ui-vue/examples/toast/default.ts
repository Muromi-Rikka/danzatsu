import { defineComponent, h } from "vue";
import { Toaster, useToast } from "@danzatsu/agent-ui-vue/toast";

const button = {
  justifySelf: "start",
  display: "inline-flex",
  alignItems: "center",
  height: "36px",
  padding: "0 16px",
  border: "1px solid var(--dz-border-strong, rgba(0, 0, 0, 0.13))",
  borderRadius: "calc(var(--dz-radius, 7px) + 1px)",
  background: "var(--dz-surface, #ffffff)",
  color: "var(--dz-ink, rgba(0, 0, 0, 0.88))",
  fontFamily: "var(--dz-font, Inter, sans-serif)",
  fontSize: "14px",
  fontWeight: "500",
  cursor: "pointer",
  boxShadow: "0 1px 2px rgba(0, 0, 0, 0.05)",
};

export default defineComponent({
  name: "Example",
  setup() {
    const { toast, dismiss } = useToast();

    return () =>
      h("div", { style: { display: "grid", gap: "12px", width: "100%", maxWidth: "520px" } }, [
        h("div", { style: { display: "grid", gap: "4px" } }, [
          h("span", { style: { fontSize: "13px", fontWeight: 600 } }, "Run notifications"),
          h(
            "span",
            { style: { fontSize: "13px", color: "var(--dz-muted, rgba(0, 0, 0, 0.45))" } },
            "Toasts queue in the corner and dismiss themselves.",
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
          h("button", { type: "button", style: button, onClick: () => dismiss() }, "Dismiss all"),
        ]),
        h(Toaster),
      ]);
  },
});
