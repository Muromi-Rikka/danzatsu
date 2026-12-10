import { defineComponent, h, shallowRef } from "vue";
import { ChatComposer } from "@danzatsu/agent-ui-blocks-vue/chat-composer";

export default defineComponent({
  name: "Example",
  setup() {
    const attached = shallowRef<string | null>(null);

    return () =>
      h("div", { style: { display: "grid", gap: "10px", width: "100%", maxWidth: "640px" } }, [
        h(ChatComposer, {
          onAttach: (item: string) => {
            attached.value = item;
          },
        }),
        h(
          "p",
          null,
          attached.value
            ? `Plus menu picked “${attached.value}” – here you would openFilePicker().`
            : "Open the plus menu next to the composer.",
        ),
      ]);
  },
});
