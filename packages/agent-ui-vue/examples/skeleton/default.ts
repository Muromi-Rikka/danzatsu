import { defineComponent, h } from "vue";
import { Skeleton } from "@danzatsu/agent-ui-vue/skeleton";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "8px", width: "240px" } }, [
        h(Skeleton, { style: { height: "16px" } }),
        h(Skeleton, { style: { height: "16px", width: "70%" } }),
      ]);
  },
});
