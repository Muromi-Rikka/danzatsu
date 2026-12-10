import { defineComponent, h } from "vue";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@danzatsu/agent-ui-vue/select";

const MODELS = [
  { value: "sonnet", label: "Claude Sonnet" },
  { value: "opus", label: "Claude Opus" },
  { value: "haiku", label: "Claude Haiku" },
];

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(
        Select,
        { defaultValue: "haiku", items: MODELS },
        {
          default: () => [
            h(
              SelectTrigger,
              { size: "sm", "aria-label": "Model" },
              {
                default: () => h(SelectValue),
              },
            ),
            h(SelectContent, null, {
              default: () => [
                ...MODELS.map((model) =>
                  h(
                    SelectItem,
                    { key: model.value, value: model.value },
                    {
                      default: () => model.label,
                    },
                  ),
                ),
              ],
            }),
          ],
        },
      );
  },
});
