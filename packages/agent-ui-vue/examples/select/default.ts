import { defineComponent, h } from "vue";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@danzatsu/agent-ui-vue/select";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(Select, null, {
        default: () => [
          h(
            SelectTrigger,
            { "aria-label": "Model" },
            {
              default: () => h(SelectValue, { placeholder: "Pick a model" }),
            },
          ),
          h(SelectContent, null, {
            default: () => [
              h(SelectItem, { value: "sonnet" }, { default: () => "Claude Sonnet" }),
              h(SelectItem, { value: "opus" }, { default: () => "Claude Opus" }),
              h(SelectItem, { value: "haiku" }, { default: () => "Claude Haiku" }),
            ],
          }),
        ],
      });
  },
});
