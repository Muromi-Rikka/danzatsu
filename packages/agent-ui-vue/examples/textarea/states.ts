import { defineComponent, h, ref } from "vue";
import { Textarea } from "@danzatsu/agent-ui-vue/textarea";

export default defineComponent({
  name: "Example",
  setup() {
    const value = ref("Read the billing webhook diff and list every changed header.");

    return () =>
      h("div", { style: { display: "grid", gap: "12px", maxWidth: "360px" } }, [
        h(Textarea, {
          "aria-label": "Instructions",
          rows: 4,
          value: value.value,
          onValueChange: (next) => {
            value.value = next;
          },
        }),
        h(Textarea, {
          "aria-label": "Archived instructions",
          rows: 2,
          defaultValue: "Archived: summarize the release notes.",
          disabled: true,
        }),
      ]);
  },
});
