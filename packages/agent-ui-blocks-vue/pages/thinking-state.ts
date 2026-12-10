import { defineComponent, h, shallowRef } from "vue";
import "../../../packages/site/src/pages/thinking-state.css";
import { ThinkingState, type ThinkingEntry } from "@danzatsu/agent-ui-blocks-vue/thinking-state";

/** Simplified brand tiles for the favicon chips – 14×14 boxes with a mark. */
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
    activeLabel: "Searching",
    sources: [
      {
        label: "Slack – #team-offsite",
        icon: Tile("#fff", "S"),
        href: "https://slack.com",
      },
      { label: "X – @lisbonguide", icon: Tile("#000", "X"), href: "https://x.com" },
      {
        label: "Notion – Offsite plan",
        icon: Tile("#fff", "N"),
        href: "https://www.notion.so",
      },
      {
        label: "Wikipedia – Lisbon",
        icon: Tile("#fff", "W"),
        href: "https://en.wikipedia.org/wiki/Lisbon",
      },
    ],
    moreSources: [
      {
        label: "Google Flights – LIS",
        icon: Tile("#fff", "G"),
        href: "https://www.google.com/travel/flights",
      },
      {
        label: "Booking.com – Lisbon",
        icon: Tile("#fff", "B"),
        href: "https://www.booking.com",
      },
      {
        label: "Airbnb – Alfama",
        icon: Tile("#fff", "A"),
        href: "https://www.airbnb.com",
      },
    ],
  },
  { label: "Reading 7 sources about the trip" },
  { label: "Comparing flights and hotels" },
  { label: "Checking dates against the team calendar" },
  { label: "Drafting the offsite agenda" },
];

export default defineComponent({
  name: "DzPage",
  setup() {
    const bare = shallowRef(
      typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1",
    );
    return () =>
      h("div", { class: "thinkc-demo" }, [
        // Frozen at the state the capture took: first search step active, nothing done
        // yet. 60s keeps every step timer past the sampling window without overflowing
        // setTimeout (delays above 2^31 ms fire immediately).
        bare.value
          ? h(ThinkingState, { steps: STEPS, stepMs: 60000 })
          : h(ThinkingState, { steps: STEPS, loop: true }),
      ]);
  },
});
