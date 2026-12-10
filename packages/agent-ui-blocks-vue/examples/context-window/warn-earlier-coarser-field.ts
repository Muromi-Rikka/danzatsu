import { defineComponent, h, onScopeDispose, ref } from "vue";
import { ContextWindow, type ContextPart } from "@danzatsu/agent-ui-blocks-vue/context-window";

const LIMIT = 1_000_000;

export default defineComponent({
  name: "Example",
  setup() {
    const chat = ref(500_000);
    const timer = setInterval(() => {
      chat.value = chat.value >= 780_000 ? 480_000 : chat.value + 12_000;
    }, 1000);
    onScopeDispose(() => clearInterval(timer));

    const parts = (): ContextPart[] => [
      { id: "system", label: "System prompt", tokens: 4200, locked: true },
      { id: "tools", label: "Tools", tokens: 12_800 },
      { id: "files", label: "Files", tokens: 86_000 },
      { id: "chat", label: "Conversation", tokens: chat.value },
      { id: "memory", label: "Memory", tokens: 3900 },
    ];

    return () =>
      h(ContextWindow, {
        parts: parts(),
        limit: LIMIT,
        warnAt: 0.6,
        cells: 120,
        columns: 24,
        title: "Context",
      });
  },
});
