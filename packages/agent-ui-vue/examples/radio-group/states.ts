import { defineComponent, h } from "vue";
import { RadioGroup, RadioGroupItem } from "@danzatsu/agent-ui-vue/radio-group";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "20px", width: "320px" } }, [
        h(
          RadioGroup,
          { defaultValue: "weekly", "aria-label": "Report cadence" },
          {
            default: () => [
              h("div", { style: { display: "flex", alignItems: "center", gap: "10px" } }, [
                h(RadioGroupItem, { value: "daily", "aria-label": "Daily digest" }),
                h("span", null, "Daily digest"),
              ]),
              h("div", { style: { display: "flex", alignItems: "center", gap: "10px" } }, [
                h(RadioGroupItem, { value: "weekly", "aria-label": "Weekly summary" }),
                h("span", null, "Weekly summary"),
              ]),
            ],
          },
        ),
        h(
          RadioGroup,
          { defaultValue: "weekly", disabled: true, "aria-label": "Locked report cadence" },
          {
            default: () => [
              h("div", { style: { display: "flex", alignItems: "center", gap: "10px" } }, [
                h(RadioGroupItem, { value: "daily", "aria-label": "Daily digest" }),
                h("span", null, "Daily digest"),
              ]),
              h("div", { style: { display: "flex", alignItems: "center", gap: "10px" } }, [
                h(RadioGroupItem, { value: "weekly", "aria-label": "Weekly summary" }),
                h("span", null, "Weekly summary"),
              ]),
            ],
          },
        ),
      ]);
  },
});
