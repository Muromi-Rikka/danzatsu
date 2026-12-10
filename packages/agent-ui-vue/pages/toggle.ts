import { defineComponent, h } from "vue";
import { Toggle } from "@danzatsu/agent-ui-vue/toggle";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "14px", width: "100%", maxWidth: "420px" } }, [
        h("div", null, [
          h("div", { style: { fontSize: "15px", fontWeight: 600 } }, "Formatting"),
          h(
            "div",
            { style: { fontSize: "13px", opacity: 0.6 } },
            "Applies to the selected answer.",
          ),
        ]),
        h("div", { style: { display: "flex", flexWrap: "wrap", gap: "8px" } }, [
          h(Toggle, { defaultPressed: true }, { default: () => "Bold" }),
          h(Toggle, null, { default: () => "Italic" }),
          h(Toggle, null, { default: () => "Underline" }),
          h(Toggle, { variant: "outline" }, { default: () => "Quote" }),
          h(Toggle, { variant: "outline", disabled: true }, { default: () => "Code" }),
        ]),
      ]);
  },
});
