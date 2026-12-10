import { defineComponent, h } from "vue";
import { CodeBlock } from "@danzatsu/agent-ui-blocks-vue/code-block";

const CONFIG = `export default {
  model: "claude-opus",
  tools: ["github", "linear"],
  // Review only, never push
  approval: { required: true, timeout: "2h" },
  maxSteps: 24,
};
`;

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(CodeBlock, {
        language: "ts",
        filename: "agents/reviewer.ts",
        showLineNumbers: true,
        highlightLines: [5, 6],
        code: CONFIG,
      });
  },
});
