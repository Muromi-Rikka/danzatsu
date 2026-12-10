import { defineComponent, h } from "vue";
import { AspectRatio } from "@danzatsu/agent-ui-vue/aspect-ratio";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { display: "flex", alignItems: "flex-start", gap: "12px" } }, [
        h(
          AspectRatio,
          {
            ratio: 1,
            style: {
              width: "140px",
              borderRadius: "8px",
              background: "#f4f4f5",
              display: "grid",
              placeItems: "center",
            },
          },
          {
            default: () =>
              h("span", { style: { fontSize: "14px", color: "rgba(0, 0, 0, 0.45)" } }, "1 : 1"),
          },
        ),
        h(
          AspectRatio,
          {
            ratio: 4 / 3,
            style: {
              width: "200px",
              borderRadius: "8px",
              background: "#f4f4f5",
              display: "grid",
              placeItems: "center",
            },
          },
          {
            default: () =>
              h("span", { style: { fontSize: "14px", color: "rgba(0, 0, 0, 0.45)" } }, "4 : 3"),
          },
        ),
      ]);
  },
});
