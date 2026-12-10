import { Textarea } from "@danzatsu/agent-ui/textarea";

export default function Example() {
  return (
    <Textarea
      aria-label="Task instructions"
      placeholder="What should the agent do next?"
      rows={4}
      style={{ maxWidth: 360 }}
    />
  );
}
