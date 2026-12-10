import { defineComponent, h } from "vue";
import { ToggleGroup, ToggleGroupItem } from "@danzatsu/agent-ui-vue/toggle-group";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(
        ToggleGroup,
        { type: "single", defaultValue: "left", "aria-label": "Panel position" },
        {
          default: () => [
            h(ToggleGroupItem, { value: "left" }, { default: () => "Left" }),
            h(ToggleGroupItem, { value: "center" }, { default: () => "Center" }),
            h(ToggleGroupItem, { value: "right" }, { default: () => "Right" }),
          ],
        },
      );
  },
});
