/* oxlint-disable react/exhaustive-effect-dependencies react/set-state-in-effect jsx-a11y/click-events-have-key-events -- the demo replays its storyboard: timers reschedule themselves and pointer events drive the captured states */
import { useEffect, useRef, useState } from "react";
import {
  CitedAnswer,
  type CitedSegment,
  type CitedSource,
} from "@danzatsu/agent-ui-blocks/cited-answer";
import "./cited-answer.css";

const SOURCES: CitedSource[] = [
  {
    id: "caching",
    site: "Tokenwise",
    title: "Prompt caching, explained: what gets stored and for how long",
    url: "https://tokenwise.dev/blog/prompt-caching",
    date: "Sep 18, 2026",
    quote:
      "A cached prefix is read instead of recomputed. On prompts over 10,000 tokens this cut time to first token by up to 80% in our tests, and cached input is billed at a fraction of the normal rate.",
    highlight: ["read instead of recomputed", "cut time to first token by up to 80%"],
  },
  {
    id: "prompts",
    site: "Latency Notes",
    title: "Designing cache-friendly prompts",
    url: "https://latencynotes.io/cache-friendly-prompts",
    date: "Aug 2, 2026",
    quote:
      "Keep the stable part – system prompt, tool definitions, long documents – at the very start, and put anything that changes per request after it. A single changed character early on invalidates everything behind it.",
    highlight: [
      "at the very start",
      "anything that changes per request after it",
      "invalidates everything behind it",
    ],
  },
  {
    id: "semantic",
    site: "Inference Weekly",
    title: "Semantic caching for LLM apps in production",
    url: "https://inferenceweekly.com/semantic-caching",
    date: "Jul 24, 2026",
    quote:
      "For FAQ-style traffic, the semantic cache answered 31% of requests without calling the model at all, at a median of 40 ms. We only serve a stored answer above a similarity of 0.92.",
    highlight: ["31% of requests", "median of 40 ms"],
  },
];

const SEGMENTS: CitedSegment[] = [
  {
    text: "The biggest win is prompt caching: the provider reuses the processed start of your prompt, so a long system prompt isn't recomputed on every call.",
    cite: ["caching"],
  },
  {
    text: " On prompts over 10K tokens that can cut time to first token by up to 80%.",
    cite: ["caching"],
  },
  {
    text: " It only works while that start stays identical, so put the system prompt, tools and long documents first and anything that changes per request last.",
    cite: ["prompts", "caching"],
  },
  {
    text: "For repeated questions, add a semantic cache in front of the model: close matches get a stored answer in about 40 ms,",
    cite: ["semantic"],
    paragraph: true,
  },
  {
    text: " which covered nearly a third of FAQ-style traffic in one production setup.",
    cite: ["semantic"],
  },
  {
    text: " Stream the rest, so people see the first words while the answer is still being written.",
  },
];

export default function Page() {
  const [bare] = useState(() => new URLSearchParams(location.search).get("bare") === "1");
  const root = useRef<HTMLDivElement>(null);
  const stopped = useRef(false);

  useEffect(() => {
    if (bare || stopped.current) return undefined;
    const query = (selector: string): HTMLElement | null =>
      root.current?.querySelector(selector) ?? null;
    const hover = (element: HTMLElement | null, kind: "pointerover" | "pointerout"): void => {
      if (!element) return;
      stopped.current = true;
      element.dispatchEvent(
        new PointerEvent(kind, {
          bubbles: true,
          pointerType: "mouse",
          relatedTarget: kind === "pointerout" ? root.current : null,
        }),
      );
      stopped.current = false;
    };
    const marker = (id: string): HTMLElement | null =>
      query(`.ui-cac__marker[data-source="${id}"]`);
    const story: Array<[number, () => void]> = [
      [700, () => hover(marker("caching"), "pointerover")],
      [2600, () => hover(marker("caching"), "pointerout")],
      [500, () => chipClick("prompts")],
      [3800, () => query(".ui-cac__close")?.click()],
      [1800, () => {}],
    ];
    function chipClick(id: string): void {
      stopped.current = true;
      query(`.ui-cac__chip[data-source="${id}"]`)?.click();
      stopped.current = false;
    }
    let step = 0;
    let timer = 0;
    const next = (): void => {
      if (stopped.current || step >= story.length) return;
      timer = window.setTimeout(() => {
        if (stopped.current) return;
        story[step]![1]();
        step = (step + 1) % story.length;
        next();
      }, story[step]![0]);
    };
    next();
    return () => window.clearTimeout(timer);
  }, [bare]);

  const stop = (): void => {
    stopped.current = true;
  };

  return (
    <div
      ref={root}
      className={bare ? undefined : "ca-demo"}
      onPointerEnter={stop}
      onPointerDownCapture={stop}
      onKeyDownCapture={stop}
      onFocusCapture={stop}
    >
      <CitedAnswer
        segments={SEGMENTS}
        sources={SOURCES}
        pagesRead={12}
        onOpenSource={() => {}}
        action={{ label: "Follow up", onClick: () => {} }}
      />
    </div>
  );
}
