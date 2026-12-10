import { defineComponent, h } from "vue";
import { Calendar } from "@danzatsu/agent-ui-vue/calendar";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "12px" } }, [
        h(Calendar, {
          mode: "range",
          defaultValue: ["2026-10-05", "2026-10-12"],
          defaultMonth: "2026-10",
          today: "2026-10-16",
          "aria-label": "Run range",
        }),
      ]);
  },
});
