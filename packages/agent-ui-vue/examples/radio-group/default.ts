import { defineComponent, h } from "vue";
import { RadioGroup, RadioGroupItem } from "@danzatsu/agent-ui-vue/radio-group";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(
        RadioGroup,
        {
          defaultValue: "ask",
          "aria-label": "Tool approvals",
          style: { display: "grid", gap: "12px", width: "320px" },
        },
        {
          default: () => [
            h("div", { style: { display: "flex", alignItems: "center", gap: "10px" } }, [
              h(RadioGroupItem, { value: "auto", "aria-label": "Auto-approve reads" }),
              h("span", null, "Auto-approve reads"),
            ]),
            h("div", { style: { display: "flex", alignItems: "center", gap: "10px" } }, [
              h(RadioGroupItem, { value: "ask", "aria-label": "Ask before every write" }),
              h("span", null, "Ask before every write"),
            ]),
            h("div", { style: { display: "flex", alignItems: "center", gap: "10px" } }, [
              h(RadioGroupItem, { value: "deny", "aria-label": "Deny writes" }),
              h("span", null, "Deny writes"),
            ]),
          ],
        },
      );
  },
});
