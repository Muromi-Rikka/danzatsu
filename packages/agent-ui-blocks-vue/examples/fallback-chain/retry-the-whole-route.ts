import { defineComponent, h, shallowRef, watch } from "vue";
import { FallbackChain, type FallbackAttempt } from "@danzatsu/agent-ui-blocks-vue/fallback-chain";

const Glyph = () =>
  h("svg", { width: "16", height: "16", viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    h("circle", {
      cx: "12",
      cy: "12",
      r: "9",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.4",
    }),
  ]);

const ENDS = [
  {
    id: "opus",
    model: "Claude Opus 5.5",
    provider: "AWS Bedrock",
    cost: 0,
    reason: "Rate limited · 429",
  },
  { id: "gpt", model: "GPT-6 Sol", provider: "Azure OpenAI", cost: 0.0006, reason: "Timed out" },
  {
    id: "gemini",
    model: "Gemini 3.8 Pro",
    provider: "Google Vertex",
    cost: 0.0021,
    reason: undefined,
  },
  { id: "grok", model: "Grok 4", provider: "xAI", cost: 0, reason: undefined },
];

function attemptsAt(phase: number): FallbackAttempt[] {
  return ENDS.map((entry, index) => {
    const base: FallbackAttempt = {
      id: entry.id,
      model: entry.model,
      provider: entry.provider,
      logo: Glyph(),
      status: "waiting",
      timeout: 5000,
      details: [{ label: "Price", value: "$1.25 – $5 per 1M" }],
    };
    if (index < phase) {
      const answered = index === 2;
      return Object.assign({}, base, {
        status: answered ? "answered" : "failed",
        duration: 1200,
        cost: entry.cost,
        reason: entry.reason,
        note: answered ? "412 tokens" : undefined,
      });
    }
    if (index === phase && phase < 3) {
      return Object.assign({}, base, { status: "trying", startedAt: Date.now(), cost: 0 });
    }
    if (phase === 3 && index === 3) return Object.assign({}, base, { status: "skipped" });
    return base;
  });
}

export default defineComponent({
  name: "Example",
  setup() {
    const phase = shallowRef(3);

    watch(
      phase,
      (value, _previous, onCleanup) => {
        if (value >= 3) return;
        const timer = window.setTimeout(() => {
          phase.value = phase.value + 1;
        }, 1200);
        onCleanup(() => window.clearTimeout(timer));
      },
      { immediate: true },
    );

    return () =>
      h("div", { style: { width: "620px", maxWidth: "100%" } }, [
        h(FallbackChain, {
          title: "Summarize support ticket",
          route: "openrouter/auto",
          attempts: attemptsAt(phase.value),
          request: {
            name: "HubSpot · Ticket #4821",
            text: "Summarize this ticket for the on-call engineer.",
          },
          response: {
            name: "Slack · #support-escalations",
            text: "Checkout fails for EU cards since 14:02 – about 40 merchants affected.",
          },
          onRetry: () => {
            phase.value = 0;
          },
        }),
      ]);
  },
});
