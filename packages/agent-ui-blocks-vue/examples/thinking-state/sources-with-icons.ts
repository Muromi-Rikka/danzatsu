import { defineComponent, h } from "vue";
import { ThinkingState, type ThinkingEntry } from "@danzatsu/agent-ui-blocks-vue/thinking-state";

const Tile = (bg: string, letter: string) =>
  h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    h("rect", { width: "24", height: "24", fill: bg }),
    h(
      "text",
      {
        x: "12",
        y: "16.5",
        "text-anchor": "middle",
        "font-family": "Inter, sans-serif",
        "font-size": "11",
        "font-weight": "700",
        fill: "rgba(255,255,255,0.95)",
      },
      letter,
    ),
  ]);

const STEPS: ThinkingEntry[] = [
  {
    kind: "search",
    label: "Searched",
    activeLabel: "Searching the web",
    sources: [
      {
        label: "Slack – #launch",
        icon: Tile("#4a154b", "S"),
        href: "https://slack.com",
      },
      {
        label: "Notion – Roadmap",
        icon: Tile("#202020", "N"),
        href: "https://notion.so",
        tooltip: "Team roadmap",
      },
    ],
    moreSources: [
      {
        label: "Wikipedia – Product launch",
        icon: Tile("#111", "W"),
        href: "https://en.wikipedia.org",
      },
    ],
  },
  { label: "Comparing the results" },
  { label: "Drafting the summary" },
];

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { display: "grid", width: "100%", maxWidth: "480px" } }, [
        h(ThinkingState, { steps: STEPS, stepMs: 3200, loop: true }),
      ]);
  },
});
