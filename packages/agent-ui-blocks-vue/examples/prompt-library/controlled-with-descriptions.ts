import { defineComponent, h, shallowRef } from "vue";
import { PromptLibrary, type PromptTemplate } from "@danzatsu/agent-ui-blocks-vue/prompt-library";

const TEMPLATES: PromptTemplate[] = [
  {
    id: "release",
    title: "Write release notes",
    category: "Product",
    body: "Write release notes for {product} {version} for {audience}. Keep the tone {tone} and group the changes into New, Improved and Fixed.",
    variables: {
      product: { description: "Name of the product" },
      version: { description: "Version number, e.g. 2.4" },
      audience: { description: "Who reads the notes" },
      tone: { description: "How it should sound", default: "friendly" },
    },
  },
  {
    id: "meeting",
    title: "Summarize a meeting",
    category: "Notes",
    body: "Summarize the meeting below for {audience} in under {length}. Lead with the decisions, then list open questions about {topic}.",
    variables: {
      audience: { description: "Who reads the summary" },
      length: { description: "How long it may be", default: "150 words" },
      topic: { description: "What the open questions are about" },
    },
  },
  {
    id: "error",
    title: "Explain an error",
    category: "Debug",
    body: "Explain this {language} error in plain words: {error}. Say what most likely caused it and suggest a fix.",
    variables: {
      language: { description: "Programming language" },
      error: { description: "The error message" },
    },
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    const selected = shallowRef("release");
    const draft = shallowRef<string | null>(null);

    return () =>
      h("div", { style: { display: "grid", gap: "10px", width: "100%", maxWidth: "640px" } }, [
        h(PromptLibrary, {
          templates: TEMPLATES,
          value: selected.value,
          onSelect: (id: string) => (selected.value = id),
          onUse: (prompt: string) => (draft.value = prompt),
        }),
        draft.value
          ? h("p", null, [`Composer would receive: “${draft.value}”`])
          : h("p", null, "Fill the variables to use the prompt."),
      ]);
  },
});
