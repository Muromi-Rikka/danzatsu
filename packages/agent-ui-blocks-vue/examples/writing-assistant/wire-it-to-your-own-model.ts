import { defineComponent, h } from "vue";
import { WritingAssistant } from "@danzatsu/agent-ui-blocks-vue/writing-assistant";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { display: "grid", width: "100%", maxWidth: "640px" } }, [
        h(WritingAssistant, {
          name: "Quill",
          tagline: "A stand-in for your writing endpoint.",
          respond: async (message: string) => {
            const { promise, resolve } = Promise.withResolvers<void>();
            setTimeout(resolve, 700);
            await promise;
            return `Quill drafted a revision of “${message}”: shorter opening, one clear ask, and a friendlier closing line.`;
          },
        }),
      ]);
  },
});
