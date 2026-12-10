import { defineComponent, h } from "vue";
import { Separator } from "@danzatsu/agent-ui-vue/separator";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "12px", width: "280px" } }, [
        h(
          "div",
          { style: { display: "flex", alignItems: "center", gap: "12px", minHeight: "48px" } },
          [
            h("span", null, "Runs"),
            h(Separator, { orientation: "vertical", decorative: false }),
            h("span", null, "Costs"),
          ],
        ),
        h(Separator),
        h("span", null, "Sources"),
      ]);
  },
});
