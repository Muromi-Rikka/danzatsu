import { defineComponent, h } from "vue";
import { Checkbox } from "@danzatsu/agent-ui-vue/checkbox";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "14px", width: "100%", maxWidth: "420px" } }, [
        h("div", null, [
          h("div", { style: { fontSize: "15px", fontWeight: 600 } }, "Run permissions"),
          h(
            "div",
            { style: { fontSize: "13px", opacity: 0.6 } },
            "Applies to every run in this workspace.",
          ),
        ]),
        h("div", { style: { display: "flex", alignItems: "center", gap: "10px" } }, [
          h(Checkbox, {
            defaultChecked: true,
            "aria-label": "Read repository files without asking",
          }),
          h("span", null, "Read repository files without asking"),
        ]),
        h("div", { style: { display: "flex", alignItems: "center", gap: "10px" } }, [
          h(Checkbox, {
            defaultChecked: true,
            "aria-label": "Open pull requests in draft mode",
          }),
          h("span", null, "Open pull requests in draft mode"),
        ]),
        h("div", { style: { display: "flex", alignItems: "center", gap: "10px" } }, [
          h(Checkbox, { "aria-label": "Deploy to staging after a green build" }),
          h("span", null, "Deploy to staging after a green build"),
        ]),
      ]);
  },
});
