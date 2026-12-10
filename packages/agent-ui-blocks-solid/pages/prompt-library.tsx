/* oxlint-disable jsx-a11y/click-events-have-key-events -- the demo replays its storyboard: timers reschedule themselves and pointer events drive the captured states */
import { createEffect, createSignal } from "solid-js";
import { PromptLibrary, type PromptTemplate } from "@danzatsu/agent-ui-blocks-solid/prompt-library";
import "../../../packages/site/src/pages/prompt-library.css";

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

/** Types into a React input the way a real keystroke would. */
function typeValue(element: HTMLInputElement, text: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.bind(
    element,
  );
  setter?.(text);
  element.dispatchEvent(new Event("input", { bubbles: true }));
}

export default function Page() {
  const [bare] = createSignal(new URLSearchParams(location.search).get("bare") === "1");
  const [round, setRound] = createSignal(0);
  const [selected, setSelected] = createSignal("meeting");
  let root: HTMLDivElement | undefined;
  let stopped = false;

  createEffect(
    () => [bare(), round()] as const,
    ([isBare, currentRound]) => {
      if (isBare || stopped) return undefined;
      const take = TAKES[currentRound % TAKES.length]!;
      const story: Array<[number, () => void]> = [
        [currentRound === 0 ? 700 : 900, () => setSelected(take.id)],
      ];
      take.type.forEach(([name, text], at) => {
        for (let end = 1; end <= text.length; end += 1) {
          const delay =
            end === 1 ? (at === 0 && currentRound === 0 ? 2500 : 520) : 55 + ((end * 37) % 40);
          story.push([
            delay,
            () => {
              const input = root?.querySelector<HTMLInputElement>(
                `.ui-plic__panel:not([data-out]) .ui-plic__input[data-var="${name}"]`,
              );
              if (input) typeValue(input, text.slice(0, end));
            },
          ]);
        }
      });
      story.push([3600, () => setRound((value) => value + 1)]);
      let step = 0;
      let timer = 0;
      const next = (): void => {
        if (stopped || step >= story.length) return;
        timer = window.setTimeout(() => {
          if (stopped) return;
          story[step]![1]();
          step += 1;
          next();
        }, story[step]![0]);
      };
      next();
      return () => window.clearTimeout(timer);
    },
  );

  const stop = (): void => {
    stopped = true;
  };

  return (
    <div
      ref={(node) => (root = node)}
      class={bare() ? undefined : "pli-demo"}
      onPointerEnter={stop}
      onPointerDown={stop}
      onKeyDown={stop}
      onFocusIn={stop}
    >
      <PromptLibrary
        templates={TEMPLATES}
        value={selected()}
        onSelect={setSelected}
        onUse={() => {}}
      />
    </div>
  );
}
