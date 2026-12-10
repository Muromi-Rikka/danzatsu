import { ThinkingState, type ThinkingEntry } from "@danzatsu/agent-ui-blocks/thinking-state";

const STEPS: ThinkingEntry[] = [
  { label: "Reading the release notes" },
  { label: "Checking the changelog" },
  { label: "Summarizing the changes" },
  { label: "Writing the answer" },
];

export default function Example() {
  return (
    <div style={{ display: "grid", width: "100%", maxWidth: 480 }}>
      <ThinkingState steps={STEPS} stepMs={800} loop />
    </div>
  );
}
