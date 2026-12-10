import { defineComponent, h } from "vue";
import { Progress, ProgressIndicator, ProgressTrack } from "@danzatsu/agent-ui-vue/progress";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { width: "340px" } }, [
        h(
          Progress,
          { value: 42, max: 100, "aria-label": "Indexing documents" },
          {
            default: () => h(ProgressTrack, null, { default: () => h(ProgressIndicator) }),
          },
        ),
      ]);
  },
});
