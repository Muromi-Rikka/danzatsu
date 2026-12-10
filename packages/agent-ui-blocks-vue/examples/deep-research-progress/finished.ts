import { defineComponent, h } from "vue";
import {
  DeepResearchProgress,
  type ResearchSection,
  type ResearchSource,
} from "@danzatsu/agent-ui-blocks-vue/deep-research-progress";

const LOGO = h("svg", { width: "18", height: "18", viewBox: "0 0 24 24", "aria-hidden": "true" }, [
  h("circle", {
    cx: "12",
    cy: "12",
    r: "9",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "1.4",
  }),
]);

const SOURCES: ResearchSource[] = [
  {
    id: "stripe",
    title: "Billing for AI products",
    domain: "stripe.com",
    logo: LOGO,
    status: "read",
    full: true,
    quote: "Most AI companies now combine a platform fee with usage.",
    mark: "a platform fee with usage",
  },
  {
    id: "github",
    title: "Premium requests in Copilot",
    domain: "github.blog",
    logo: LOGO,
    status: "read",
    quote: "Every plan includes a monthly allowance of premium requests.",
    mark: "monthly allowance",
  },
  {
    id: "figma",
    title: "AI credits on every plan",
    domain: "figma.com",
    logo: LOGO,
    status: "read",
    quote: "Seats come with AI credits each month.",
    mark: "AI credits each month",
  },
  {
    id: "notion",
    title: "Notion AI in Business",
    domain: "notion.com",
    logo: LOGO,
    status: "read",
    quote: "AI agents are now part of the Business plan.",
    mark: "part of the Business plan",
  },
  {
    id: "intercom",
    title: "Fin's price per resolution",
    domain: "intercom.com",
    logo: LOGO,
    status: "skipped",
    quote: "You pay only when Fin resolves a conversation.",
    mark: "only when Fin resolves",
  },
];

const SECTIONS: ResearchSection[] = [
  {
    id: "s1",
    title: "Pricing models in use",
    status: "done",
    summary: "Platform fee plus usage credits is the common shape; seat-based tiers sit beside it.",
    words: 148,
    cites: ["stripe", "github", "figma", "notion"],
  },
  {
    id: "s2",
    title: "What the big platforms charge",
    status: "done",
    summary: "Linear $10, Notion $12, Figma $15 per seat – each keeps a free tier.",
    words: 96,
    cites: ["github", "figma", "notion"],
  },
  {
    id: "s3",
    title: "Paying per outcome",
    status: "done",
    summary:
      "Fin charges per resolution; Gartner expects a third of agentic products to price on outcomes by 2027.",
    words: 74,
    cites: ["intercom"],
  },
  {
    id: "s4",
    title: "Model costs and margins",
    status: "done",
    summary: "Cached input is billed at a tenth; batch requests cost half.",
    words: 63,
    cites: ["stripe"],
  },
  {
    id: "s5",
    title: "What to recommend",
    status: "done",
    summary: "Price close to the work done, but keep a predictable base so buyers can budget.",
    words: 52,
    deeper: false,
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { width: "680px", maxWidth: "100%" } }, [
        h(DeepResearchProgress, {
          question: "How are SaaS companies pricing AI agents in 2026?",
          agent: { id: "research", name: "Research agent", model: "Claude Opus 5.5", logo: LOGO },
          sources: SOURCES,
          sections: SECTIONS,
          elapsed: 412,
          status: "done",
          rows: 5,
        }),
      ]);
  },
});
