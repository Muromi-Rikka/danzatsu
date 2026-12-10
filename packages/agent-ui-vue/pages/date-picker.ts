import { defineComponent, h } from "vue";
import { DatePicker } from "@danzatsu/agent-ui-vue/date-picker";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "16px", width: "100%", maxWidth: "300px" } }, [
        h("div", { style: { display: "grid", gap: "6px" } }, [
          h(
            "span",
            { style: { fontSize: "13px", color: "var(--dz-muted, rgba(0, 0, 0, 0.45))" } },
            "Run date",
          ),
          h(DatePicker, {
            mode: "single",
            defaultValue: "2026-10-16",
            defaultMonth: "2026-10",
            today: "2026-10-16",
            "aria-label": "Run date",
          }),
        ]),
        h("div", { style: { display: "grid", gap: "6px" } }, [
          h(
            "span",
            { style: { fontSize: "13px", color: "var(--dz-muted, rgba(0, 0, 0, 0.45))" } },
            "Run range",
          ),
          h(DatePicker, {
            mode: "range",
            defaultValue: ["2026-10-05", "2026-10-12"],
            defaultMonth: "2026-10",
            today: "2026-10-16",
            "aria-label": "Run range",
          }),
        ]),
      ]);
  },
});
