import { defineComponent, h, shallowRef } from "vue";
import { PromptLibrary, type PromptTemplate } from "@danzatsu/agent-ui-blocks-vue/prompt-library";

const SAVED: PromptTemplate[] = [
  {
    id: "email",
    title: "Draft a cold email",
    category: "Sales",
    body: "Draft a short cold email to {name}, {role} at {company}. Open with {hook} and ask for a 15-minute call.",
    variables: {
      name: { description: "First name of the person" },
      role: { description: "Their job title" },
      company: { description: "Where they work" },
      hook: { description: "Something specific about them" },
    },
  },
  {
    id: "meeting",
    title: "Summarize a meeting",
    category: "Notes",
    body: "Summarize the meeting below for {audience} in under {length}. Lead with the decisions.",
    variables: {
      audience: { description: "Who reads the summary" },
      length: { description: "How long it may be", default: "150 words" },
    },
  },
  {
    id: "polish",
    title: "Polish a paragraph",
    category: "Writing",
    body: "Polish this paragraph for {tone} readers and keep it under {length}: {paragraph}",
    variables: {
      tone: { description: "How it should sound", default: "friendly" },
      length: { description: "Maximum length", default: "120 words" },
      paragraph: { description: "The paragraph to polish" },
    },
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    const draft = shallowRef<string | null>(null);
    const copied = shallowRef(false);

    return () =>
      h("div", { style: { display: "grid", gap: "10px", width: "100%", maxWidth: "640px" } }, [
        h(PromptLibrary, {
          templates: SAVED,
          title: "Saved prompts",
          useLabel: "Insert",
          onCopy: () => (copied.value = true),
          onUse: (prompt: string) => {
            draft.value = prompt;
            copied.value = false;
          },
        }),
        h("p", null, [
          draft.value
            ? `Inserted into the composer: “${draft.value}”`
            : "Pick a saved prompt to insert it.",
          copied.value ? " Copied to the clipboard." : "",
        ]),
      ]);
  },
});
