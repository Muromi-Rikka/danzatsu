import { CodeBlock } from "@danzatsu/agent-ui-blocks-solid/code-block";

const CONFIG = `export default {
  model: "claude-opus",
  tools: ["github", "linear"],
  // Review only, never push
  approval: { required: true, timeout: "2h" },
  maxSteps: 24,
};
`;

export default function Example() {
  return (
    <CodeBlock
      language="ts"
      filename="agents/reviewer.ts"
      showLineNumbers
      highlightLines={[5, 6]}
      code={CONFIG}
    />
  );
}
