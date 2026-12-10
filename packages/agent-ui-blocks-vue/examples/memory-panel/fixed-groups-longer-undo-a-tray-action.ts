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
  {
    id: "coffee",
    text: "Works from home on Thursdays, prefers async updates",
    category: "Personal",
    source: "You added",
    date: "Oct 1",
  },
  {
    id: "podcasts",
    text: "Listens to design podcasts while shipping",
    category: "Personal",
    source: "From chat",
    date: "Sep 30",
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    const exported = shallowRef(0);

    return () =>
      h("div", { style: { display: "grid", gap: "10px", width: "100%", maxWidth: "560px" } }, [
        h(MemoryPanel, {
          memories: MEMORIES,
          categories: ["Work", "Preferences", "Projects", "Personal"],
          undoFor: 8000,
          maxHeight: 480,
          action: {
            label: "Export",
            onClick: () => {
              exported.value = exported.value + 1;
            },
          },
        }),
        h(
          "p",
          { style: { display: "flex", gap: "6px", padding: "0 2px" } },
          exported.value > 0
            ? `Export ${exported.value} · ${MEMORIES.length} memories written to memory.json`
            : "Export writes every memory to memory.json",
        ),
      ]);
  },
});
