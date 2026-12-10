import { ThinkingState, type ThinkingEntry } from "@danzatsu/agent-ui-blocks-solid/thinking-state";

const STEPS: ThinkingEntry[] = [
  { label: "Reading the release notes" },
  { label: "Checking the changelog" },
  { label: "Summarizing the changes" },
  { label: "Writing the answer" },
];

export default function Example() {
  return (
    <div style={{ display: "grid", width: "100%", "max-width": "480px" }}>
      <ThinkingState steps={STEPS} stepMs={800} loop />
    </div>
  );
}
