import { defineComponent, h } from "vue";
import { ToggleGroup, ToggleGroupItem } from "@danzatsu/agent-ui-vue/toggle-group";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "20px", width: "100%", maxWidth: "420px" } }, [
        h("div", { style: { display: "grid", gap: "8px" } }, [
          h("div", { style: { fontSize: "14px", fontWeight: 600 } }, "Dock position"),
          h(
            ToggleGroup,
            { type: "single", defaultValue: "right", "aria-label": "Dock position" },
            {
              default: () => [
                h(ToggleGroupItem, { value: "left" }, { default: () => "Left" }),
                h(ToggleGroupItem, { value: "center" }, { default: () => "Center" }),
                h(ToggleGroupItem, { value: "right" }, { default: () => "Right" }),
              ],
            },
          ),
        ]),
        h("div", { style: { display: "grid", gap: "8px" } }, [
          h("div", { style: { fontSize: "14px", fontWeight: 600 } }, "Text actions"),
          h(
            ToggleGroup,
            {
              type: "multiple",
              variant: "outline",
              defaultValue: ["bold"],
              "aria-label": "Text actions",
            },
            {
              default: () => [
                h(ToggleGroupItem, { value: "bold" }, { default: () => "Bold" }),
                h(ToggleGroupItem, { value: "italic" }, { default: () => "Italic" }),
                h(ToggleGroupItem, { value: "underline" }, { default: () => "Underline" }),
              ],
            },
          ),
        ]),
      ]);
  },
});
