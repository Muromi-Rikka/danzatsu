import { defineComponent, h, shallowRef } from "vue";
import { ChatComposer } from "@danzatsu/agent-ui-blocks-vue/chat-composer";

export default defineComponent({
  name: "Example",
  setup() {
    const mode = shallowRef("auto");

    return () =>
      h("div", { style: { display: "grid", gap: "10px", width: "100%", maxWidth: "640px" } }, [
        h(ChatComposer, {
          approval: "auto",
          onApprovalChange: (next: string) => {
            mode.value = next;
          },
        }),
        h("p", null, `Approval mode: ${mode.value}. Open the approval chip to change it.`),
      ]);
  },
});
