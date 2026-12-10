import { defineComponent, h, ref } from "vue";
import {
  CitedAnswer,
  type CitedSegment,
  type CitedSource,
} from "@danzatsu/agent-ui-blocks-vue/cited-answer";

const SOURCES: CitedSource[] = [
  {
    id: "caching",
    site: "Tokenwise",
    title: "Prompt caching, explained: what gets stored and for how long",
    url: "https://tokenwise.dev/blog/prompt-caching",
    date: "Sep 18, 2026",
    quote:
      "A cached prefix is read instead of recomputed. On prompts over 10,000 tokens this cut time to first token by up to 80% in our tests.",
    highlight: ["read instead of recomputed", "cut time to first token by up to 80%"],
  },
  {
    id: "prompts",
    site: "Latency Notes",
    title: "Designing cache-friendly prompts",
    url: "https://latencynotes.io/cache-friendly-prompts",
    date: "Aug 2, 2026",
    quote:
      "Keep the stable part – system prompt, tool definitions, long documents – at the very start, and put anything that changes per request after it.",
    highlight: ["at the very start", "anything that changes per request after it"],
  },
  {
    id: "semantic",
    site: "Inference Weekly",
    title: "Semantic caching for LLM apps in production",
    url: "https://inferenceweekly.com/semantic-caching",
    date: "Jul 24, 2026",
    quote:
      "For FAQ-style traffic, the semantic cache answered 31% of requests without calling the model at all, at a median of 40 ms.",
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
];

export default defineComponent({
  name: "Example",
  setup() {
    const opened = ref<string | null>(null);
    const followUps = ref(0);

    return () =>
      h("div", { style: { display: "grid", gap: "10px", width: "100%", maxWidth: "680px" } }, [
        h(CitedAnswer, {
          segments: SEGMENTS,
          sources: SOURCES,
          pagesRead: 12,
          onOpenSource: (source: CitedSource) => {
            opened.value = source.site;
          },
          action: {
            label: "Follow up",
            onClick: () => {
              followUps.value += 1;
            },
          },
        }),
        h("p", null, [
          opened.value
            ? `Source opened: ${opened.value}.`
            : "Citations are mapped from your model's blocks.",
          followUps.value > 0 ? ` Follow-up queued ${followUps.value}×.` : "",
        ]),
      ]);
  },
});
