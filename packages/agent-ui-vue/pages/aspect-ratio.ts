import { defineComponent, h } from "vue";
import { AspectRatio } from "@danzatsu/agent-ui-vue/aspect-ratio";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h(
        AspectRatio,
        {
          ratio: 16 / 9,
          style: {
            width: "100%",
            maxWidth: "480px",
            borderRadius: "10px",
            background: "#f4f4f5",
            display: "grid",
            placeItems: "center",
          },
        },
        {
          default: () =>
            h("div", { style: { display: "grid", gap: "6px", justifyItems: "center" } }, [
              h("span", { style: { fontSize: "16px", fontWeight: 600 } }, "Run preview"),
              h("span", { style: { fontSize: "14px", color: "rgba(0, 0, 0, 0.45)" } }, "16 : 9"),
            ]),
        },
      );
  },
});
