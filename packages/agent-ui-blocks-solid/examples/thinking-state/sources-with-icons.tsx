import { createMemo } from "solid-js";
import { ThinkingState, type ThinkingEntry } from "@danzatsu/agent-ui-blocks-solid/thinking-state";

function Tile(props: { bg: string; letter: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect width="24" height="24" fill={props.bg} />
      <text
        x="12"
        y="16.5"
        text-anchor="middle"
        font-family="Inter, sans-serif"
        font-size="11"
        font-weight="700"
        fill="rgba(255,255,255,0.95)"
      >
        {props.letter}
      </text>
    </svg>
  );
}

export default function Example() {
  const steps = createMemo<ThinkingEntry[]>(() => [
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
  ]);

  return (
    <div style={{ display: "grid", width: "100%", "max-width": "480px" }}>
      <ThinkingState steps={steps()} stepMs={3200} loop />
    </div>
  );
}
