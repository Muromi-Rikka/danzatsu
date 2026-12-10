import { defineComponent, h } from "vue";
import { Textarea } from "@danzatsu/agent-ui-vue/textarea";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(Textarea, {
        "aria-label": "Task instructions",
        placeholder: "What should the agent do next?",
        rows: 4,
        style: { maxWidth: "360px" },
      });
  },
});
