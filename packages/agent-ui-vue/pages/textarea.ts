import { defineComponent, h } from "vue";
import { Textarea } from "@danzatsu/agent-ui-vue/textarea";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "12px", width: "100%", maxWidth: "480px" } }, [
        h(Textarea, {
          "aria-label": "Task instructions",
          placeholder: "What should the agent do next?",
          rows: 5,
        }),
      ]);
  },
});
