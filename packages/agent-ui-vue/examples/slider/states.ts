import { defineComponent, h } from "vue";
import { Slider, SliderThumb, SliderTrack } from "@danzatsu/agent-ui-vue/slider";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "24px", width: "340px" } }, [
        h("div", { style: { display: "grid", gap: "8px" } }, [
          h("span", null, "Context window, in thousands of tokens"),
          h(
            Slider,
            { defaultValue: [20, 80], max: 100 },
            {
              default: () =>
                h(SliderTrack, null, {
                  default: () => [
                    h(SliderThumb, { index: 0, "aria-label": "Minimum context" }),
                    h(SliderThumb, { index: 1, "aria-label": "Maximum context" }),
                  ],
                }),
            },
          ),
        ]),
        h("div", { style: { display: "grid", gap: "8px" } }, [
          h("span", null, "Retries, disabled"),
          h(
            Slider,
            { defaultValue: 60, max: 100, disabled: true },
            {
              default: () =>
                h(SliderTrack, null, {
                  default: () => h(SliderThumb, { index: 0, "aria-label": "Retries" }),
                }),
            },
          ),
        ]),
      ]);
  },
});
