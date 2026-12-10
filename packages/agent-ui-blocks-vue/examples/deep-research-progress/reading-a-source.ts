import { defineComponent, h, onUnmounted, shallowRef, watch } from "vue";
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

const BASE: ResearchSource[] = [
  {
    id: "stripe",
    title: "Billing for AI products",
    domain: "stripe.com",
    logo: LOGO,
    status: "queued",
    full: true,
    quote: "Most AI companies now combine a platform fee with usage.",
    mark: "a platform fee with usage",
  },
  {
    id: "github",
    title: "Premium requests in Copilot",
    domain: "github.blog",
    logo: LOGO,
    status: "queued",
    quote: "Every plan includes a monthly allowance of premium requests.",
    mark: "monthly allowance",
  },
  {
    id: "figma",
    title: "AI credits on every plan",
    domain: "figma.com",
    logo: LOGO,
    status: "queued",
    quote: "Seats come with AI credits each month.",
    mark: "AI credits each month",
  },
  {
    id: "notion",
    title: "Notion AI in Business",
    domain: "notion.com",
    logo: LOGO,
    status: "queued",
    quote: "AI agents are now part of the Business plan.",
    mark: "part of the Business plan",
  },
];

const SECTION_TITLES: Record<string, string> = {
  s1: "Pricing models in use",
  s2: "What the big platforms charge",
  s3: "Paying per outcome",
};

function sectionsAt(at: number): ResearchSection[] {
  return Object.entries(SECTION_TITLES).map(([id, title]) => {
    const own = id === "s1" ? 0 : id === "s2" ? 2 : 3;
    if (at > own)
      return {
        id,
        title,
        status: "done",
        summary: "Three per-seat prices, all with a free tier.",
        words: 96,
        cites: BASE.map((entry) => entry.id),
      };
    if (at === own)
      return {
        id,
        title,
        status: "writing",
        summary: "Comparing platform fees with usage credits…",
        words: 48,
        cites: BASE.slice(0, at).map((entry) => entry.id),
      };
    return { id, title, status: "queued" };
  });
}

export default defineComponent({
  name: "Example",
  setup() {
    const at = shallowRef(1);
    const running = shallowRef(true);

    let id: number | undefined;
    watch(
      running,
      (isRunning) => {
        window.clearInterval(id);
        id = undefined;
        if (!isRunning) return;
        id = window.setInterval(() => {
          at.value = at.value >= BASE.length ? 0 : at.value + 1;
        }, 2600);
      },
      { immediate: true },
    );
    onUnmounted(() => {
      window.clearInterval(id);
    });

    return () => {
      const sources = BASE.map((entry, index) =>
        Object.assign({}, entry, {
          status:
            index < at.value
              ? ("read" as const)
              : index === at.value
                ? ("reading" as const)
                : ("queued" as const),
        }),
      );

      return h("div", { style: { width: "680px", maxWidth: "100%" } }, [
        h(DeepResearchProgress, {
          question: "How are SaaS companies pricing AI agents in 2026?",
          agent: { id: "research", name: "Research agent", model: "Claude Opus 5.5", logo: LOGO },
          sources,
          sections: sectionsAt(at.value),
          elapsed: 74 + at.value * 12,
          status: running.value ? "running" : "stopped",
          onStop: () => (running.value = false),
        }),
      ]);
    };
  },
});
