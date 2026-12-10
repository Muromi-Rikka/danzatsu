import { defineComponent, h } from "vue";
import { Toggle } from "@danzatsu/agent-ui-vue/toggle";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { display: "flex", gap: "8px" } }, [
        h(Toggle, { defaultPressed: true }, { default: () => "Bold" }),
        h(Toggle, null, { default: () => "Italic" }),
      ]);
  },
});
