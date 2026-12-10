/* oxlint-disable react/exhaustive-effect-dependencies react/set-state-in-effect jsx-a11y/click-events-have-key-events -- the demo replays its storyboard: timers reschedule themselves and pointer events drive the captured states */
import { useState } from "react";
import { ThinkingState, type ThinkingEntry } from "@danzatsu/agent-ui-blocks/thinking-state";
import "./thinking-state.css";

/** Simplified brand tiles for the favicon chips – 14×14 boxes with a mark. */
const Tile = ({ bg, letter }: { bg: string; letter: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect width="24" height="24" fill={bg} />
    <text
      x="12"
      y="16.5"
      textAnchor="middle"
      fontFamily="Inter, sans-serif"
      fontSize="11"
      fontWeight="700"
      fill="rgba(255,255,255,0.95)"
    >
      {letter}
    </text>
  </svg>
);

const STEPS: ThinkingEntry[] = [
  {
    kind: "search",
    label: "Searched",
    activeLabel: "Searching",
    sources: [
      {
        label: "Slack – #team-offsite",
        icon: <Tile bg="#fff" letter="S" />,
        href: "https://slack.com",
      },
      { label: "X – @lisbonguide", icon: <Tile bg="#000" letter="X" />, href: "https://x.com" },
      {
        label: "Notion – Offsite plan",
        icon: <Tile bg="#fff" letter="N" />,
        href: "https://www.notion.so",
      },
      {
        label: "Wikipedia – Lisbon",
        icon: <Tile bg="#fff" letter="W" />,
        href: "https://en.wikipedia.org/wiki/Lisbon",
      },
    ],
    moreSources: [
      {
        label: "Google Flights – LIS",
        icon: <Tile bg="#fff" letter="G" />,
        href: "https://www.google.com/travel/flights",
      },
      {
        label: "Booking.com – Lisbon",
        icon: <Tile bg="#fff" letter="B" />,
        href: "https://www.booking.com",
      },
      {
        label: "Airbnb – Alfama",
        icon: <Tile bg="#fff" letter="A" />,
        href: "https://www.airbnb.com",
      },
    ],
  },
  { label: "Reading 7 sources about the trip" },
  { label: "Comparing flights and hotels" },
  { label: "Checking dates against the team calendar" },
  { label: "Drafting the offsite agenda" },
];

export default function Page() {
  const [bare] = useState(() => new URLSearchParams(location.search).get("bare") === "1");
  return (
    <div className="thinkc-demo">
      {bare ? (
        // Frozen at the state the capture took: first search step active, nothing done
        // yet. 60s keeps every step timer past the sampling window without overflowing
        // setTimeout (delays above 2^31 ms fire immediately).
        <ThinkingState steps={STEPS} stepMs={60000} />
      ) : (
        <ThinkingState steps={STEPS} loop />
      )}
    </div>
  );
}
