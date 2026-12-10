import { defineComponent, h } from "vue";
import { Calendar } from "@danzatsu/agent-ui-vue/calendar";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(Calendar, {
        mode: "single",
        defaultValue: "2026-10-16",
        defaultMonth: "2026-10",
        today: "2026-10-16",
        "aria-label": "Run date",
      });
  },
});
