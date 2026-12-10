import { defineComponent, h, shallowRef } from "vue";
import { Input } from "@danzatsu/agent-ui-vue/input";

export default defineComponent({
  name: "Example",
  setup() {
    const value = shallowRef("Review PR #482");
    return () =>
      h("div", { style: { display: "grid", gap: "12px", maxWidth: "320px" } }, [
        h(Input, {
          "aria-label": "Task",
          value: value.value,
          onValueChange: (next: string) => {
            value.value = next;
          },
        }),
        h(Input, {
          "aria-label": "Queued task",
          defaultValue: "Queued behind two runs",
          disabled: true,
        }),
      ]);
  },
});
