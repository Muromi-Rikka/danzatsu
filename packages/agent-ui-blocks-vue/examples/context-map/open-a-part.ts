import { defineComponent, h, shallowRef } from "vue";
import { ContextMap, type ContextBlock } from "@danzatsu/agent-ui-blocks-vue/context-map";

const BLOCKS: ContextBlock[] = [
  {
    id: "system",
    label: "System prompt",
    kind: "system",
    tokens: 6200,
    detail: "Coding agent instructions and repo rules",
  },
  { id: "tools", label: "Tool definitions", kind: "tools", tokens: 14_800 },
  { id: "memory", label: "Project memory", kind: "memory", tokens: 9400 },
  { id: "spec", label: "checkout.spec.ts", kind: "file", tokens: 8200, detail: "Read at 0:09" },
  { id: "payment", label: "payment.ts", kind: "file", tokens: 17_600, detail: "Read at 0:24" },
  { id: "chat", label: "Chat", kind: "chat", tokens: 62_000, detail: "41 turns" },
  { id: "run1", label: "Test run · 20×", kind: "result", tokens: 22_400, detail: "18 passed" },
  { id: "run2", label: "Test run · 20×", kind: "result", tokens: 21_200, detail: "20 passed" },
];

export default defineComponent({
  name: "Example",
  setup() {
    const selected = shallowRef<ContextBlock | null>(null);

    return () =>
      h("div", { style: { display: "grid", gap: "8px", width: "100%", maxWidth: "720px" } }, [
        h(ContextMap, {
          blocks: BLOCKS,
          limit: 200_000,
          onSelect: (block: ContextBlock | null) => {
            selected.value = block;
          },
        }),
        h("p", { style: { display: "flex", gap: "6px", padding: "0 2px" } }, [
          selected.value
            ? `${selected.value.label} · ${selected.value.tokens.toLocaleString()} tokens · ${selected.value.kind}`
            : "Click a tile to open its part",
        ]),
      ]);
  },
});
