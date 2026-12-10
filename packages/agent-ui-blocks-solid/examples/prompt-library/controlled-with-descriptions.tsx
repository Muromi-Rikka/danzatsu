import { createSignal } from "solid-js";
import { PromptLibrary, type PromptTemplate } from "@danzatsu/agent-ui-blocks-solid/prompt-library";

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

export default function Example() {
  const [selected, setSelected] = createSignal("release");
  const [draft, setDraft] = createSignal<string | null>(null);

  return (
    <div style={{ display: "grid", gap: "10px", width: "100%", "max-width": "640px" }}>
      <PromptLibrary
        templates={TEMPLATES}
        value={selected()}
        onSelect={(id) => setSelected(() => id)}
        onUse={(prompt) => setDraft(() => prompt)}
      />
      {draft() ? (
        <p>Composer would receive: “{draft()}”</p>
      ) : (
        <p>Fill the variables to use the prompt.</p>
      )}
    </div>
  );
}
