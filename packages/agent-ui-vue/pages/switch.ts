import { defineComponent, h } from "vue";
import { Switch } from "@danzatsu/agent-ui-vue/switch";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "14px", width: "100%", maxWidth: "420px" } }, [
        h("div", { style: { fontSize: "15px", fontWeight: 600 } }, "Notifications"),
        h(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "16px",
            },
          },
          [
            h("span", null, "Notify me when a run finishes"),
            h(Switch, { defaultChecked: true, "aria-label": "Notify me when a run finishes" }),
          ],
        ),
        h(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "16px",
            },
          },
          [
            h("span", null, "Stream intermediate output"),
            h(Switch, { defaultChecked: true, "aria-label": "Stream intermediate output" }),
          ],
        ),
        h(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "16px",
            },
          },
          [
            h("span", null, "Email a weekly digest"),
            h(Switch, { "aria-label": "Email a weekly digest" }),
          ],
        ),
        h(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "16px",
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
