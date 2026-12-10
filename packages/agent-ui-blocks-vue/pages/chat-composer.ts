import { defineComponent, h } from "vue";
import { ChatComposer } from "@danzatsu/agent-ui-blocks-vue/chat-composer";
import "../../../packages/site/src/pages/chat-composer.css";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () => h("div", { class: "ccc-demo" }, [h(ChatComposer)]);
  },
});
