import { defineComponent, h } from "vue";
import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@danzatsu/agent-ui-vue/combobox";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(Combobox, null, {
        default: () => [
          h(ComboboxInput, { "aria-label": "Country", placeholder: "Search countries" }),
          h(ComboboxContent, null, {
            default: () =>
              h(ComboboxList, null, {
                default: () => [
                  h(ComboboxItem, { value: "se" }, { default: () => "Sweden" }),
                  h(ComboboxItem, { value: "ch" }, { default: () => "Switzerland" }),
                  h(ComboboxItem, { value: "jp" }, { default: () => "Japan" }),
                ],
              }),
          }),
        ],
      });
  },
});
