import { defineComponent, h } from "vue";
import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@danzatsu/agent-ui-vue/combobox";

const COUNTRIES = [
  { value: "se", label: "Sweden" },
  { value: "ch", label: "Switzerland" },
  { value: "jp", label: "Japan" },
];

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(
        Combobox,
        { defaultValue: "ch", items: COUNTRIES as any },
        {
          default: () => [
            h(ComboboxInput, { "aria-label": "Country", placeholder: "Search countries" }),
            h(ComboboxContent, null, {
              default: () =>
                h(ComboboxList, null, {
                  default: () =>
                    COUNTRIES.map((country) =>
                      h(
                        ComboboxItem,
                        { key: country.value, value: country.value },
                        {
                          default: () => country.label,
                        },
                      ),
                    ),
                }),
            }),
          ],
        },
      );
  },
});
