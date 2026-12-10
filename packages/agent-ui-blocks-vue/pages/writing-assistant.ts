import { defineComponent, h } from "vue";
import { WritingAssistant } from "@danzatsu/agent-ui-blocks-vue/writing-assistant";
import "../../../packages/site/src/pages/writing-assistant.css";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () => h("div", { class: "wac-demo" }, [h(WritingAssistant)]);
  },
});
