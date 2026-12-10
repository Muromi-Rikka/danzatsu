import { defineComponent, h } from "vue";
import { ToggleGroup, ToggleGroupItem } from "@danzatsu/agent-ui-vue/toggle-group";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(
        ToggleGroup,
        {
          type: "multiple",
          variant: "outline",
          size: "sm",
          defaultValue: ["bold", "italic"],
          "aria-label": "Text formatting",
        },
        {
          default: () => [
            h(ToggleGroupItem, { value: "bold" }, { default: () => "Bold" }),
            h(ToggleGroupItem, { value: "italic" }, { default: () => "Italic" }),
            h(ToggleGroupItem, { value: "underline" }, { default: () => "Underline" }),
          ],
        },
      );
  },
});
