import { ThinkingState, type ThinkingEntry } from "@danzatsu/agent-ui-blocks/thinking-state";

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
    activeLabel: "Searching the web",
    sources: [
      {
        label: "Slack – #launch",
        icon: <Tile bg="#4a154b" letter="S" />,
        href: "https://slack.com",
      },
      {
        label: "Notion – Roadmap",
        icon: <Tile bg="#202020" letter="N" />,
        href: "https://notion.so",
        tooltip: "Team roadmap",
      },
    ],
    moreSources: [
      {
        label: "Wikipedia – Product launch",
        icon: <Tile bg="#111" letter="W" />,
        href: "https://en.wikipedia.org",
      },
    ],
  },
  { label: "Comparing the results" },
  { label: "Drafting the summary" },
];

export default function Example() {
  return (
    <div style={{ display: "grid", width: "100%", maxWidth: 480 }}>
      <ThinkingState steps={STEPS} stepMs={3200} loop />
    </div>
  );
}
