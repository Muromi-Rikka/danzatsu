import { defineComponent, h } from "vue";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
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
  name: "DzPage",
  setup() {
    return () =>
      h(
        FieldGroup,
        { style: { width: "100%", maxWidth: "420px" } },
        {
          default: () => [
            h(Field, null, {
              default: () => [
                h(FieldLabel, null, { default: () => "Workspace name" }),
                h("input", { id: "workspace-name", defaultValue: "Northwind", style: inputStyle }),
                h(FieldDescription, null, {
                  default: () => "Shown to everyone who joins this workspace.",
                }),
              ],
            }),
            h(Field, null, {
              default: () => [
                h(FieldLabel, null, { default: () => "Work email" }),
                h("input", {
                  id: "field-work-email",
                  type: "email",
                  defaultValue: "ada@northwind.dev",
                  style: inputStyle,
                }),
                h(FieldDescription, null, {
                  default: () => "Run summaries and approval requests go here.",
                }),
              ],
            }),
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
          ],
        },
      );
  },
});
