import { defineComponent, h } from "vue";
import { DatePicker } from "@danzatsu/agent-ui-vue/date-picker";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(DatePicker, {
        mode: "range",
        defaultValue: ["2026-10-05", "2026-10-12"],
        defaultMonth: "2026-10",
        today: "2026-10-16",
        "aria-label": "Run range",
      });
  },
});
