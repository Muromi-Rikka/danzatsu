import { defineComponent, h } from "vue";
import { WritingAssistant } from "@danzatsu/agent-ui-blocks-vue/writing-assistant";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { display: "grid", width: "100%", maxWidth: "640px" } }, [
        h(WritingAssistant, {
          greeting: "What should we write?",
          suggestions: ["Shorten this paragraph", "Make it friendlier", "Translate to German"],
        }),
      ]);
  },
});
