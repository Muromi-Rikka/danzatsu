import { defineComponent, h } from "vue";
import { Toggle } from "@danzatsu/agent-ui-vue/toggle";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { display: "flex", alignItems: "center", gap: "8px" } }, [
        h(
          Toggle,
          { variant: "outline", size: "sm", defaultPressed: true },
          { default: () => "Small" },
        ),
        h(Toggle, { variant: "outline", size: "lg" }, { default: () => "Large" }),
        h(Toggle, { variant: "outline", disabled: true }, { default: () => "Disabled" }),
      ]);
  },
});
