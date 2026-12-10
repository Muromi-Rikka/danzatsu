import { defineComponent, h } from "vue";
import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@danzatsu/agent-ui-vue/combobox";

const PEOPLE = [
  { value: "ada", label: "Ada Lovelace" },
  { value: "grace", label: "Grace Hopper" },
  { value: "alan", label: "Alan Turing" },
];

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "16px", width: "100%", maxWidth: "320px" } }, [
        h("div", { style: { display: "grid", gap: "6px" } }, [
          h(
            "span",
            { style: { fontSize: "13px", color: "var(--dz-muted, rgba(0, 0, 0, 0.45))" } },
            "Assignee",
          ),
          h(
            Combobox,
            { defaultValue: "ada", items: PEOPLE as any },
            {
              default: () => [
                h(ComboboxInput, { "aria-label": "Assignee", placeholder: "Search people" }),
                h(ComboboxContent, null, {
                  default: () =>
                    h(ComboboxList, null, {
                      default: () =>
                        PEOPLE.map((person) =>
                          h(
                            ComboboxItem,
                            { key: person.value, value: person.value },
                            {
                              default: () => person.label,
                            },
                          ),
                        ),
                    }),
                }),
              ],
            },
          ),
        ]),
        h("div", { style: { display: "grid", gap: "6px" } }, [
          h(
            "span",
            { style: { fontSize: "13px", color: "var(--dz-muted, rgba(0, 0, 0, 0.45))" } },
            "Reviewer",
          ),
          h(Combobox, null, {
            default: () => [
              h(ComboboxInput, { "aria-label": "Reviewer", placeholder: "Search reviewers" }),
              h(ComboboxContent, null, {
                default: () =>
                  h(ComboboxList, null, {
                    default: () => [
                      h(ComboboxItem, { value: "grace" }, { default: () => "Grace Hopper" }),
                      h(ComboboxItem, { value: "alan" }, { default: () => "Alan Turing" }),
                    ],
                  }),
              }),
            ],
          }),
        ]),
      ]);
  },
});
