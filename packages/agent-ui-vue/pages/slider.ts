import { defineComponent, h } from "vue";
import { Slider, SliderThumb, SliderTrack } from "@danzatsu/agent-ui-vue/slider";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "26px", width: "100%", maxWidth: "420px" } }, [
        h("div", { style: { display: "grid", gap: "8px" } }, [
          h("div", { style: { display: "flex", justifyContent: "space-between" } }, [
            h("span", { style: { fontSize: "14px", fontWeight: 600 } }, "Context budget"),
            h("span", { style: { fontSize: "13px", opacity: 0.6 } }, "32 of 100"),
          ]),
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
        ]),
        h("div", { style: { display: "grid", gap: "8px" } }, [
          h("div", { style: { display: "flex", justifyContent: "space-between" } }, [
            h("span", { style: { fontSize: "14px", fontWeight: 600 } }, "Window range"),
            h("span", { style: { fontSize: "13px", opacity: 0.6 } }, "20 to 80"),
          ]),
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
      ]);
  },
});
