import { defineComponent, h } from "vue";
import { Switch } from "@danzatsu/agent-ui-vue/switch";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "12px", width: "320px" } }, [
        h(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
            },
          },
          [
            h("span", null, "Compact size"),
            h(Switch, { size: "sm", defaultChecked: true, "aria-label": "Compact size" }),
          ],
        ),
        h(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
            },
          },
          [
            h("span", null, "Compact size, off"),
            h(Switch, { size: "sm", "aria-label": "Compact size, off" }),
          ],
        ),
        h(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
            },
          },
          [
            h("span", null, "Managed by your admin"),
            h(Switch, {
              defaultChecked: true,
              disabled: true,
              "aria-label": "Managed by your admin",
            }),
          ],
        ),
      ]);
  },
});
