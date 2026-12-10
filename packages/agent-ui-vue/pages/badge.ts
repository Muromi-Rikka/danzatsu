import { defineComponent, h } from "vue";
import { Badge } from "@danzatsu/agent-ui-vue/badge";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "12px", width: "100%", maxWidth: "420px" } }, [
        h(
          "div",
          { style: { display: "flex", alignItems: "center", justifyContent: "space-between" } },
          [
            h("span", { style: { fontSize: "15px", fontWeight: 600 } }, "Background tasks"),
            h(Badge, null, { default: () => "3 waiting" }),
          ],
        ),
        h(
          "div",
          { style: { display: "flex", alignItems: "center", justifyContent: "space-between" } },
          [
            h("span", { style: { fontSize: "15px" } }, "Billing sync"),
            h(Badge, { variant: "destructive" }, { default: () => "Failed" }),
          ],
        ),
        h(
          "div",
          { style: { display: "flex", alignItems: "center", justifyContent: "space-between" } },
          [
            h("span", { style: { fontSize: "15px" } }, "Usage page"),
            h(Badge, { variant: "secondary" }, { default: () => "Running" }),
          ],
        ),
        h(
          "div",
          { style: { display: "flex", alignItems: "center", justifyContent: "space-between" } },
          [
            h("span", { style: { fontSize: "15px" } }, "Evalkit docs"),
            h(Badge, { variant: "outline" }, { default: () => "Done" }),
          ],
        ),
      ]);
  },
});
