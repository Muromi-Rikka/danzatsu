import { defineComponent, h } from "vue";
import { ThinkingState, type ThinkingEntry } from "@danzatsu/agent-ui-blocks-vue/thinking-state";

const STEPS: ThinkingEntry[] = [
  { label: "Reading the release notes" },
  { label: "Checking the changelog" },
  { label: "Summarizing the changes" },
  { label: "Writing the answer" },
];

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { display: "grid", width: "100%", maxWidth: "480px" } }, [
        h(ThinkingState, { steps: STEPS, stepMs: 800, loop: true }),
      ]);
  },
});
