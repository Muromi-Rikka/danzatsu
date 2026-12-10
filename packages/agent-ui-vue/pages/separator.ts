import { defineComponent, h } from "vue";
import { Separator } from "@danzatsu/agent-ui-vue/separator";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "14px", width: "100%", maxWidth: "480px" } }, [
        h("span", { style: { fontSize: "15px", fontWeight: 600 } }, "Run 482"),
        h(Separator),
        h(
          "span",
          { style: { fontSize: "14px" } },
          "Reading 12 changed files in the billing webhook.",
        ),
        h(Separator),
        h("span", { style: { fontSize: "14px" } }, "Ran the test suite – 214 passed, 0 failed."),
      ]);
  },
});
