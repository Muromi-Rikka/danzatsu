import { defineComponent, h } from "vue";
import { Progress, ProgressIndicator, ProgressTrack } from "@danzatsu/agent-ui-vue/progress";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "20px", width: "340px" } }, [
        h("div", { style: { display: "grid", gap: "8px" } }, [
          h("span", null, "Completed"),
          h(
            Progress,
            { value: 100, max: 100, "aria-label": "Completed" },
            {
              default: () => h(ProgressTrack, null, { default: () => h(ProgressIndicator) }),
            },
          ),
        ]),
        h("div", { style: { display: "grid", gap: "8px" } }, [
          h("span", null, "Waiting for the first byte"),
          h(
            Progress,
            { "aria-label": "Waiting for the first byte" },
            {
              default: () => h(ProgressTrack, null, { default: () => h(ProgressIndicator) }),
            },
          ),
        ]),
      ]);
  },
});
