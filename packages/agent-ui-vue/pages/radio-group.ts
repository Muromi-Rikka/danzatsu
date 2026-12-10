import { defineComponent, h } from "vue";
import { RadioGroup, RadioGroupItem } from "@danzatsu/agent-ui-vue/radio-group";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "14px", width: "100%", maxWidth: "420px" } }, [
        h("div", null, [
          h("div", { style: { fontSize: "15px", fontWeight: 600 } }, "Tool approvals"),
          h(
            "div",
            { style: { fontSize: "13px", opacity: 0.6 } },
            "Choose what happens when an agent wants to write.",
          ),
        ]),
        h(
          RadioGroup,
          {
            defaultValue: "ask",
            "aria-label": "Tool approvals",
            style: { display: "grid", gap: "14px" },
          },
          {
            default: () => [
              h("div", { style: { display: "flex", alignItems: "center", gap: "12px" } }, [
                h(RadioGroupItem, { value: "auto", "aria-label": "Auto-approve reads" }),
                h("div", null, [
                  h("div", { style: { fontSize: "14px" } }, "Auto-approve reads"),
                  h(
                    "div",
                    { style: { fontSize: "12px", opacity: 0.6 } },
                    "Schema, logs and source files.",
                  ),
                ]),
              ]),
              h("div", { style: { display: "flex", alignItems: "center", gap: "12px" } }, [
                h(RadioGroupItem, { value: "ask", "aria-label": "Ask before every write" }),
                h("div", null, [
                  h("div", { style: { fontSize: "14px" } }, "Ask before every write"),
                  h(
                    "div",
                    { style: { fontSize: "12px", opacity: 0.6 } },
                    "Commits, deploys and migrations.",
                  ),
                ]),
              ]),
              h("div", { style: { display: "flex", alignItems: "center", gap: "12px" } }, [
                h(RadioGroupItem, { value: "deny", "aria-label": "Deny writes" }),
                h("div", null, [
                  h("div", { style: { fontSize: "14px" } }, "Deny writes"),
                  h(
                    "div",
                    { style: { fontSize: "12px", opacity: 0.6 } },
                    "Runs only produce a plan.",
                  ),
                ]),
              ]),
            ],
          },
        ),
      ]);
  },
});
