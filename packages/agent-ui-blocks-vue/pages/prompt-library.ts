import { defineComponent, h, onUnmounted, shallowRef } from "vue";
import { PromptLibrary, type PromptTemplate } from "@danzatsu/agent-ui-blocks-vue/prompt-library";

const TEMPLATES: PromptTemplate[] = [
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
    id: "error",
    title: "Explain an error",
    category: "Debug",
    body: "Explain this {language} error in plain words: {error}. Say what most likely caused it and suggest a fix that works with {framework}.",
    variables: {
      language: { description: "Programming language" },
      error: { description: "The error message" },
      framework: { description: "Framework or runtime in use" },
    },
  },
  {
    id: "email",
    title: "Draft a cold email",
    category: "Sales",
    body: "Draft a short cold email to {name}, {role} at {company}. Open with {hook} and ask for a 15-minute call. No more than {length}.",
    variables: {
      name: { description: "First name of the person" },
      role: { description: "Their job title" },
      company: { description: "Where they work" },
      hook: { description: "Something specific about them" },
      length: { description: "How long it may be", default: "120 words" },
    },
  },
];

/** Each take picks a template and types its variables, one prefix step at a time. */
const TAKES: Array<{ id: string; type: Array<[string, string]> }> = [
  {
    id: "release",
    type: [
      ["product", "Relay"],
      ["version", "2.4"],
      ["audience", "existing customers"],
    ],
  },
  {
    id: "error",
    type: [
      ["language", "TypeScript"],
      ["error", "Cannot read properties of undefined"],
      ["framework", "Next.js"],
    ],
  },
  {
    id: "meeting",
    type: [
      ["audience", "the design team"],
      ["topic", "the onboarding flow"],
    ],
  },
];

/** Types into an input the way a real keystroke would. */
function typeValue(element: HTMLInputElement, text: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.bind(
    element,
  );
  setter?.(text);
  element.dispatchEvent(new Event("input", { bubbles: true }));
}

export default defineComponent({
  name: "DzPage",
  setup() {
    const bare =
      typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
    const round = shallowRef(0);
    const selected = shallowRef("meeting");
    const root = shallowRef<HTMLElement | null>(null);
    let stopped = false;
    let timer = 0;

    const story = (): void => {
      const take = TAKES[round.value % TAKES.length]!;
      const steps: Array<[number, () => void]> = [
        [round.value === 0 ? 700 : 900, () => (selected.value = take.id)],
      ];
      take.type.forEach(([name, text], at) => {
        for (let end = 1; end <= text.length; end += 1) {
          const delay =
            end === 1 ? (at === 0 && round.value === 0 ? 2500 : 520) : 55 + ((end * 37) % 40);
          steps.push([
            delay,
            () => {
              const input = root.value?.querySelector<HTMLInputElement>(
                `.ui-plic__panel:not([data-out]) .ui-plic__input[data-var="${name}"]`,
              );
              if (input) typeValue(input, text.slice(0, end));
            },
          ]);
        }
      });
      steps.push([3600, () => (round.value = round.value + 1)]);

      let step = 0;
      const next = (): void => {
        if (stopped || step >= steps.length) return;
        timer = window.setTimeout(() => {
          if (stopped) return;
          steps[step]![1]();
          step += 1;
          if (step >= steps.length) {
            story();
            return;
          }
          next();
        }, steps[step]![0]);
      };
      next();
    };

    if (!bare) story();
    onUnmounted(() => {
      stopped = true;
      window.clearTimeout(timer);
    });

    const stop = (): void => {
      stopped = true;
    };

    return () =>
      h(
        "div",
        {
          ref: root,
          class: bare ? undefined : "pli-demo",
          onPointerenter: stop,
          onPointerdownCapture: stop,
          onKeydownCapture: stop,
          onFocusCapture: stop,
        },
        [
          h(PromptLibrary, {
            key: round.value,
            templates: TEMPLATES,
            value: selected.value,
            onSelect: (id: string) => (selected.value = id),
            onUse: () => undefined,
          }),
        ],
      );
  },
});
