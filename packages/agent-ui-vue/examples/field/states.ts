import { defineComponent, h } from "vue";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldTitle,
} from "@danzatsu/agent-ui-vue/field";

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
      h("div", { style: { display: "grid", gap: "20px", width: "320px" } }, [
        h(
          Field,
          { invalid: true },
          {
            default: () => [
              h(FieldLabel, null, { default: () => "Repo path" }),
              h("input", { id: "repo-path", defaultValue: "/northwind/api", style: inputStyle }),
              h(
                FieldError,
                { match: true },
                {
                  default: () => "That path has no package.json.",
                },
              ),
            ],
          },
        ),
        h(
          Field,
          { orientation: "horizontal" },
          {
            default: () => [
              h(FieldContent, null, {
                default: () => [
                  h(FieldTitle, null, { default: () => "Retry on timeout" }),
                  h(FieldDescription, null, {
                    default: () => "Runs restart once before the agent gives up.",
                  }),
                ],
              }),
              h("input", {
                type: "checkbox",
                defaultChecked: true,
                "aria-label": "Retry on timeout",
              }),
            ],
          },
        ),
      ]);
  },
});
