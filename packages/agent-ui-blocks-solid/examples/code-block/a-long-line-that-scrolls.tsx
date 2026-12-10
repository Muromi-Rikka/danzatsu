import { createSignal } from "solid-js";
import { CodeBlock } from "@danzatsu/agent-ui-blocks-solid/code-block";

const COMMAND =
  "bunx create-agent --name reviewer --model claude-opus --tools github,linear --approval timeout=2h --max-steps 24 --log-level debug --output ./agents/reviewer.ts";

export default function Example() {
  const [wrap, setWrap] = createSignal(false);

  return (
    <div style={{ display: "grid", gap: "10px", width: "100%" }}>
      <CodeBlock code={COMMAND} language="bash" maxHeight={64} wrap={wrap()} />
      <button type="button" onClick={() => setWrap((value) => !value)}>
        {wrap() ? "Scroll sideways" : "Wrap the line"}
      </button>
    </div>
  );
}
