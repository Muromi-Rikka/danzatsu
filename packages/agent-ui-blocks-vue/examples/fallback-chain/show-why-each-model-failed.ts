import { defineComponent, h } from "vue";
import { FallbackChain, type FallbackAttempt } from "@danzatsu/agent-ui-blocks-vue/fallback-chain";

const ClaudeLogo = () =>
  h("svg", { width: "16", height: "16", viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    h("circle", {
      cx: "12",
      cy: "12",
      r: "9",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.4",
    }),
    h("path", {
      d: "M7 15c2-4 4-6 5-6s3 2 5 6",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.4",
    }),
  ]);

const OpenAILogo = () =>
  h("svg", { width: "16", height: "16", viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    h("circle", {
      cx: "12",
      cy: "12",
      r: "9",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.4",
    }),
    h("circle", {
      cx: "12",
      cy: "12",
      r: "3.5",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.4",
    }),
  ]);

const GeminiLogo = () =>
  h("svg", { width: "16", height: "16", viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    h("path", {
      d: "M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z",
      fill: "currentColor",
    }),
  ]);

const ATTEMPTS: FallbackAttempt[] = [
  {
    id: "opus",
    model: "Claude Opus 5.5",
    provider: "AWS Bedrock",
    region: "us-east-1",
    logo: ClaudeLogo(),
    status: "failed",
    duration: 1600,
    timeout: 5000,
    cost: 0,
    reason: "Rate limited · 429",
    details: [
      { label: "Code", value: "429 · Too many requests" },
      { label: "Price", value: "$5 / $25 per 1M" },
    ],
  },
  {
    id: "gpt",
    model: "GPT-6 Sol",
    provider: "Azure OpenAI",
    region: "Sweden Central",
    logo: OpenAILogo(),
    status: "failed",
    duration: 5000,
    timeout: 5000,
    cost: 0.0006,
    reason: "Timed out",
    details: [
      { label: "Tokens", value: "1,284 in · 0 out" },
      { label: "Price", value: "$1.25 / $10 per 1M" },
    ],
  },
  {
    id: "gemini",
    model: "Gemini 3.8 Pro",
    provider: "Google Vertex",
    region: "europe-west4",
    logo: GeminiLogo(),
    status: "answered",
    duration: 1900,
    timeout: 5000,
    cost: 0.0021,
    note: "412 tokens",
    details: [
      { label: "Tokens", value: "1,284 in · 412 out" },
      { label: "Price", value: "$1.25 / $5 per 1M" },
    ],
  },
  {
    id: "grok",
    model: "Grok 4",
    provider: "xAI",
    region: "us-west",
    logo: GeminiLogo(),
    status: "skipped",
    timeout: 5000,
    details: [{ label: "Price", value: "$3 / $15 per 1M" }],
  },
  {
    id: "deepseek",
    model: "DeepSeek V4",
    provider: "DeepSeek Cloud",
    region: "us-east-2",
    status: "skipped",
    timeout: 5000,
    details: [{ label: "Price", value: "$0.7 / $2.2 per 1M" }],
  },
  {
    id: "qwen",
    model: "Qwen 4 Max",
    provider: "Alibaba Cloud",
    region: "cn-hangzhou",
    status: "skipped",
    timeout: 5000,
    details: [{ label: "Price", value: "$0.6 / $2 per 1M" }],
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { width: "620px", maxWidth: "100%" } }, [
        h(FallbackChain, {
          title: "Summarize support ticket",
          route: "openrouter/auto",
          attempts: ATTEMPTS,
          request: {
            name: "HubSpot · Ticket #4821",
            text: "Summarize this ticket for the on-call engineer: what broke, who’s affected and what the customer already tried.",
            details: [
              { label: "Input", value: "1,284 tokens" },
              { label: "Order", value: "Cheapest first, 5s each" },
            ],
          },
          response: {
            name: "Slack · #support-escalations",
            text: "Checkout fails for EU cards since 14:02 – about 40 merchants affected. Logs point to the new 3-D Secure step.",
            details: [{ label: "Output", value: "412 tokens" }],
          },
        }),
      ]);
  },
});
