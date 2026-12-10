import { defineComponent, h } from "vue";
import { Slider, SliderThumb, SliderTrack } from "@danzatsu/agent-ui-vue/slider";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { width: "340px" } }, [
        h(
          Slider,
          { defaultValue: 32, max: 100 },
          {
            default: () =>
              h(SliderTrack, null, {
                default: () => h(SliderThumb, { index: 0, "aria-label": "Context budget" }),
              }),
          },
        ),
      ]);
  },
});
