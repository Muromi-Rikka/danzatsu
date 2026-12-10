import { defineComponent, h } from "vue";
import { Skeleton } from "@danzatsu/agent-ui-vue/skeleton";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h(
        "div",
        {
          style: {
            display: "grid",
            gap: "12px",
            width: "100%",
            maxWidth: "420px",
            padding: "16px",
            border: "1px solid var(--dz-border, #e5e5e5)",
            borderRadius: "10px",
          },
        },
        [
          h("div", { style: { display: "flex", gap: "12px" } }, [
            h(Skeleton, {
              style: { width: "44px", height: "44px", borderRadius: "9999px", flexShrink: 0 },
            }),
            h("div", { style: { display: "grid", gap: "8px", flex: 1 } }, [
              h(Skeleton, { style: { height: "18px", width: "55%" } }),
              h(Skeleton, { style: { height: "18px", width: "80%" } }),
            ]),
          ]),
          h(Skeleton, { style: { height: "72px", marginTop: "4px" } }),
          h("div", { style: { display: "flex", gap: "8px" } }, [
            h(Skeleton, { style: { height: "32px", width: "96px" } }),
            h(Skeleton, { style: { height: "32px", width: "96px" } }),
          ]),
        ],
      );
  },
});
