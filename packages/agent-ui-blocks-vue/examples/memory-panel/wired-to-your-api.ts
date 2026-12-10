import { defineComponent, h, shallowRef } from "vue";
import { MemoryPanel, type Memory } from "@danzatsu/agent-ui-blocks-vue/memory-panel";

const MEMORIES: Memory[] = [
  {
    id: "ts",
    text: "Prefers TypeScript examples over plain JavaScript",
    category: "Preferences",
    source: "From chat",
    date: "Oct 12",
  },
  {
    id: "short",
    text: "Likes short answers first, details only when asked",
    category: "Preferences",
    source: "You added",
    date: "Oct 2",
  },
  {
    id: "inter",
    text: "Designs with Inter and a 4px spacing grid",
    category: "Preferences",
    source: "From Figma",
    date: "Oct 7",
  },
  {
    id: "role",
    text: "Product designer and front-end developer at a small studio",
    category: "Work",
    source: "From chat",
    date: "Sep 28",
  },
  {
    id: "stack",
    text: "Ships with React, Vite and Tailwind; deploys on Vercel",
    category: "Work",
    source: "From chat",
    date: "Oct 3",
  },
  {
    id: "notes",
    text: "Sends release notes to clients every Friday",
    category: "Work",
    source: "From chat",
    date: "Oct 9",
  },
  {
    id: "fintech",
    text: "Redesigning the onboarding flow for a fintech client, due Oct 24",
    category: "Projects",
    source: "From chat",
    date: "Oct 11",
  },
  {
    id: "tokens",
    text: "Keeps design tokens in one tokens.json shared with the code",
    category: "Projects",
    source: "From chat",
    date: "Oct 5",
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    const memories = shallowRef<Memory[]>(MEMORIES);
    const enabled = shallowRef(true);

    const patch = (id: string, change: Partial<Memory>) => {
      memories.value = memories.value.map((entry) =>
        entry.id === id ? { ...entry, ...change } : entry,
      );
    };

    return () =>
      h(MemoryPanel, {
        memories: memories.value,
        onChange: (next: Memory[]) => {
          memories.value = next;
        },
        onForget: (id: string) => {
          memories.value = memories.value.filter((entry) => entry.id !== id);
        },
        onRestore: (memory: Memory) => {
          memories.value = [...memories.value, memory];
        },
        onPause: (id: string, paused: boolean) => patch(id, { paused }),
        onEdit: (id: string, text: string) => patch(id, { text }),
        onAdd: (memory: Memory) => {
          memories.value = [...memories.value, memory];
        },
        enabled: enabled.value,
        onEnabledChange: (next: boolean) => {
          enabled.value = next;
        },
        maxHeight: 420,
      });
  },
});
