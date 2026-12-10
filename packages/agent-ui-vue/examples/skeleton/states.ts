import { defineComponent, h } from "vue";
import { Skeleton } from "@danzatsu/agent-ui-vue/skeleton";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { display: "flex", gap: "12px", width: "320px" } }, [
        h(Skeleton, {
          style: { width: "40px", height: "40px", borderRadius: "9999px", flexShrink: 0 },
        }),
        h("div", { style: { display: "grid", gap: "8px", flex: 1 } }, [
          h(Skeleton, { style: { height: "16px", width: "60%" } }),
          h(Skeleton, { style: { height: "16px" } }),
          h(Skeleton, { style: { height: "64px", marginTop: "4px" } }),
        ]),
      ]);
  },
});
