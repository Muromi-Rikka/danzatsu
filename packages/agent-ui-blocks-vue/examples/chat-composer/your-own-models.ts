import { defineComponent, h, shallowRef } from "vue";
import { ChatComposer, type ComposerModel } from "@danzatsu/agent-ui-blocks-vue/chat-composer";

const MODELS: ComposerModel[] = [
  { id: "fast", name: "Fast" },
  { id: "deep", name: "Deep" },
];

export default defineComponent({
  name: "Example",
  setup() {
    const model = shallowRef("fast");
    const sent = shallowRef<string | null>(null);

    return () =>
      h("div", { style: { display: "grid", gap: "10px", width: "100%", maxWidth: "640px" } }, [
        h(ChatComposer, {
          models: MODELS,
          onModelChange: (next: ComposerModel) => {
            model.value = next.id;
          },
          onSend: (text: string) => {
            sent.value = text;
          },
        }),
        h(
          "p",
          null,
          sent.value
            ? `Sent with ${model.value}: “${sent.value}”`
            : `Model: ${model.value}. Open the model menu to switch.`,
        ),
      ]);
  },
});
