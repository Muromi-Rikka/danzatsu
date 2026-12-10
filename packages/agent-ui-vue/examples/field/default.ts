import { defineComponent, h } from "vue";
import { Field, FieldDescription, FieldLabel } from "@danzatsu/agent-ui-vue/field";

const inputStyle = {
  height: "36px",
  padding: "0 12px",
  border: "1px solid #e5e5e5",
  borderRadius: "8px",
  fontSize: "14px",
};

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(
        Field,
        { style: { width: "320px" } },
        {
          default: () => [
            h(FieldLabel, null, { default: () => "Work email" }),
            h("input", {
              id: "work-email",
              type: "email",
              defaultValue: "ada@northwind.dev",
              style: inputStyle,
            }),
            h(FieldDescription, null, {
              default: () => "Run summaries and approval requests go here.",
            }),
          ],
        },
      );
  },
});
