import { defineComponent, h } from "vue";
import {
  ReasoningSummary,
  type ReasonSource,
  type ReasonStep,
} from "@danzatsu/agent-ui-blocks-vue/reasoning-summary";

function mark(color: string) {
  return h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    h("circle", { cx: "12", cy: "12", r: "8", fill: color }),
  ]);
}

const STEPS: ReasonStep[] = [
  { id: "s1", kind: "search", label: "Searched the docs for rate limits", ms: 1800 },
  { id: "s2", kind: "search", label: "Searched GitHub issues for 429 errors", ms: 1500 },
  { id: "s3", kind: "analyze", label: "Compared the limits across three plans", ms: 2200 },
  { id: "s4", kind: "search", label: "Read the Notion API limits page", ms: 900 },
  { id: "s5", kind: "analyze", label: "Cross-checked the Linear tickets", ms: 1700 },
  { id: "s6", kind: "check", label: "Confirmed the banner in the Figma file", ms: 800 },
];

const SOURCES: ReasonSource[] = [
  {
    id: "gh",
    name: "GitHub",
    logo: mark("#24292f"),
    detail: "11 issues · 3 PRs",
    href: "https://github.com/acme/api/issues",
  },
  {
    id: "no",
    name: "Notion",
    logo: mark("#111"),
    detail: "API limits",
  },
  {
    id: "li",
    name: "Linear",
    logo: mark("#5E6AD2"),
    detail: "6 tickets",
  },
  {
    id: "fi",
    name: "Figma",
    logo: mark("#0ACF83"),
    detail: "Rate limit banner",
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    return () => h(ReasoningSummary, { steps: STEPS, sources: SOURCES, sourceCount: 24 });
  },
});
