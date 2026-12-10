import { defineComponent, h } from "vue";
import {
  ReasoningSummary,
  type ReasonKind,
  type ReasonStep,
} from "@danzatsu/agent-ui-blocks-vue/reasoning-summary";

function GlobeIcon() {
  return h(
    "svg",
    {
      width: "14",
      height: "14",
      viewBox: "0 0 24 24",
      "aria-hidden": "true",
      fill: "none",
      stroke: "currentColor",
    },
    [
      h("circle", { cx: "12", cy: "12", r: "9", "stroke-width": "1.8" }),
      h("path", {
        d: "M3 12h18M12 3c2.5 2.6 4 5.7 4 9s-1.5 6.4-4 9c-2.5-2.6-4-5.7-4-9s1.5-6.4 4-9Z",
        "stroke-width": "1.8",
      }),
    ],
  );
}

const STEPS: ReasonStep[] = [
  { id: "s1", kind: "search", label: "Looked up the rate limits", ms: 1800 },
  { id: "s2", kind: "browse", label: "Browsed the changelog for retries", ms: 2400 },
  { id: "s3", kind: "analyze", label: "Weighed backoff against jitter", ms: 1600 },
  { id: "s4", kind: "code", label: "Wrote the retry loop", ms: 2100 },
];

const KINDS: Record<string, ReasonKind> = {
  browse: {
    label: "Browse",
    color: "var(--dz-teal, #13b3a0)",
    icon: h(GlobeIcon),
  },
  search: {
    label: "Look up",
    color: "var(--dz-red, #f04438)",
  },
};

export default defineComponent({
  name: "Example",
  setup() {
    return () => h(ReasoningSummary, { steps: STEPS, kinds: KINDS });
  },
});
