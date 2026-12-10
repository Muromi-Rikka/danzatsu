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

const EFFORTS = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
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
            "Model",
          ),
          h(
            Select,
            { defaultValue: "sonnet", items: MODELS },
            {
              default: () => [
                h(
                  SelectTrigger,
                  { "aria-label": "Model" },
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
          ),
        ]),
        h("div", { style: { display: "grid", gap: "6px" } }, [
          h(
            "span",
            { style: { fontSize: "13px", color: "var(--dz-muted, rgba(0, 0, 0, 0.45))" } },
            "Effort",
          ),
          h(
            Select,
            { defaultValue: "high", items: EFFORTS },
            {
              default: () => [
                h(
                  SelectTrigger,
                  { size: "sm", "aria-label": "Effort" },
                  {
                    default: () => h(SelectValue),
                  },
                ),
                h(SelectContent, null, {
                  default: () => [
                    ...EFFORTS.map((effort) =>
                      h(
                        SelectItem,
                        { key: effort.value, value: effort.value },
                        {
                          default: () => effort.label,
                        },
                      ),
                    ),
                  ],
                }),
              ],
            },
          ),
        ]),
      ]);
  },
});
