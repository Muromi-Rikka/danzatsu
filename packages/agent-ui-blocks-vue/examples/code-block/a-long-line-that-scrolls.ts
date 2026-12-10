import { defineComponent, h, ref } from "vue";
import { CodeBlock } from "@danzatsu/agent-ui-blocks-vue/code-block";

const COMMAND =
  "bunx create-agent --name reviewer --model claude-opus --tools github,linear --approval timeout=2h --max-steps 24 --log-level debug --output ./agents/reviewer.ts";

export default defineComponent({
  name: "Example",
  setup() {
    const wrap = ref(false);

    return () =>
      h("div", { style: { display: "grid", gap: "10px", width: "100%" } }, [
        h(CodeBlock, { code: COMMAND, language: "bash", maxHeight: 64, wrap: wrap.value }),
        h(
          "button",
          {
            type: "button",
            onClick: () => {
              wrap.value = !wrap.value;
            },
          },
          wrap.value ? "Scroll sideways" : "Wrap the line",
        ),
      ]);
  },
});
