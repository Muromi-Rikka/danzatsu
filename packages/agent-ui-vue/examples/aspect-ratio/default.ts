import { defineComponent, h } from "vue";
import { AspectRatio } from "@danzatsu/agent-ui-vue/aspect-ratio";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(
        AspectRatio,
        {
          ratio: 16 / 9,
          style: {
            maxWidth: "360px",
            borderRadius: "8px",
            background: "#f4f4f5",
            display: "grid",
            placeItems: "center",
          },
        },
        {
          default: () =>
            h(
              "span",
              { style: { fontSize: "14px", color: "rgba(0, 0, 0, 0.45)" } },
              "16 : 9 preview",
            ),
        },
      );
  },
});
