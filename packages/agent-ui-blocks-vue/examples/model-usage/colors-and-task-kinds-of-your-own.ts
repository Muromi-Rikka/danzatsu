import { defineComponent, h } from "vue";
import {
  ModelUsage,
  type UsageCompany,
  type UsageModel,
} from "@danzatsu/agent-ui-blocks-vue/model-usage";

const GlobeIcon = () =>
  h(
    "svg",
    {
      viewBox: "0 0 24 24",
      width: "14",
      height: "14",
      fill: "none",
      stroke: "currentColor",
      "aria-hidden": "true",
    },
    [
      h("circle", { cx: "12", cy: "12", r: "9" }),
      h("path", { d: "M3 12h18M12 3c2.5 3 2.5 15 0 18" }),
    ],
  );

const ClaudeMark = () =>
  h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    h("path", { d: "M12 2 22 20H2Z", fill: "#d97757" }),
  ]);

const OpenAIMark = () =>
  h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    h("circle", {
      cx: "12",
      cy: "12",
      r: "9",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.6",
    }),
    h("circle", { cx: "12", cy: "12", r: "3.2", fill: "currentColor" }),
  ]);

const usage = (tokens: number, rate: number) => ({
  tokens,
  cost: (tokens / 1e6) * rate,
  requests: Math.round(tokens / 2600),
});

const model = (
  id: string,
  name: string,
  tokens: number,
  rate: number,
  shares: Record<string, number>,
): UsageModel => ({
  id,
  name,
  usage: usage(tokens, rate),
  tasks: Object.fromEntries(
    Object.entries(shares).map(([kind, share]) => [kind, usage(Math.round(tokens * share), rate)]),
  ),
});

const COMPANIES: UsageCompany[] = [
  {
    id: "anthropic",
    name: "Anthropic",
    color: "#d97757",
    logo: ClaudeMark(),
    models: [
      model("opus", "Claude Opus 5.5", 1_240_000, 15, { browse: 0.3, code: 0.4, analyze: 0.3 }),
      model("sonnet", "Claude Sonnet 5.5", 2_180_000, 3, { browse: 0.5, code: 0.3, test: 0.2 }),
    ],
  },
  {
    id: "openai",
    name: "OpenAI",
    logo: OpenAIMark(),
    models: [model("gpt", "GPT-5.5", 1_520_000, 10, { browse: 0.35, code: 0.35, search: 0.3 })],
  },
  {
    id: "moonshot",
    name: "Moonshot",
    color: "#16161A",
    models: [
      model("k3", "Kimi K3", 640_000, 12, { browse: 0.45, code: 0.35, analyze: 0.2 }),
      model("k25", "Kimi K2.5", 480_000, 4, { code: 0.4, test: 0.3, analyze: 0.3 }),
    ],
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { display: "grid", width: "100%", maxWidth: "680px" } }, [
        h(ModelUsage, {
          companies: COMPANIES,
          kinds: {
            browse: { label: "Browse", color: "var(--dz-teal, #13b3a0)", icon: GlobeIcon() },
          },
          title: "November",
        }),
      ]);
  },
});
