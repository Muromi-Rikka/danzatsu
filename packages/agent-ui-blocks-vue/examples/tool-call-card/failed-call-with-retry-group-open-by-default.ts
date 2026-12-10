import { defineComponent, h, onUnmounted, shallowRef } from "vue";
import {
  ToolCallCard,
  ToolCallGroup,
  type ToolCallStatus,
} from "@danzatsu/agent-ui-blocks-vue/tool-call-card";

const HITS = {
  hits: [
    { title: "Refund policy", section: "Payments", score: 0.92 },
    { title: "Double charges", section: "Billing", score: 0.87 },
    { title: "Refund timelines", section: "Payments", score: 0.81 },
  ],
  took_ms: 380,
};

export default defineComponent({
  name: "Example",
  setup() {
    const fetchStatus = shallowRef<ToolCallStatus>("error");
    let timer: number | undefined;
    onUnmounted(() => window.clearTimeout(timer));

    const retry = () => {
      fetchStatus.value = "running";
      timer = window.setTimeout(() => {
        fetchStatus.value = "success";
      }, 900);
    };

    return () =>
      h("div", { style: { display: "grid", gap: "10px", width: "100%", maxWidth: "520px" } }, [
        h(
          ToolCallGroup,
          { defaultOpen: true, label: "Checked the knowledge base" },
          {
            default: () => [
              h(ToolCallCard, {
                name: "kb.search",
                status: "success",
                args: { q: "refund policy" },
                result: HITS,
                duration: 380,
              }),
              h(ToolCallCard, {
                name: "kb.fetch",
                status: fetchStatus.value,
                args: { id: "doc_381" },
                result:
                  fetchStatus.value === "success"
                    ? { id: "doc_381", title: "Refunds and double charges", words: 1840 }
                    : undefined,
                error:
                  fetchStatus.value === "error"
                    ? "403 – the agent has no access to this space"
                    : undefined,
                duration: fetchStatus.value === "success" ? 940 : undefined,
                onRetry: fetchStatus.value === "error" ? retry : undefined,
              }),
            ],
          },
        ),
      ]);
  },
});
