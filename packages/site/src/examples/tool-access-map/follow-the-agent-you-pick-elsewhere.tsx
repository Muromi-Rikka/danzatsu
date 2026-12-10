import { useState } from "react";
import { ToolAccessMap, type MapAgent } from "@danzatsu/agent-ui-blocks/tool-access-map";

const Mark = ({ color }: { color: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="9" fill={color} />
  </svg>
);

const AGENTS: MapAgent[] = [
  {
    id: "research",
    name: "Researcher",
    model: "DeepSeek V4",
    avatar: <Mark color="#D97757" />,
    status: "running",
    task: "Compare the pricing of five competitors",
    tools: [
      {
        id: "web",
        name: "Web search",
        description: "Search API",
        calls: [
          {
            id: "r1",
            status: "done",
            input: { query: "linear pricing per seat" },
            output: { results: 8, top: "linear.app/pricing" },
            at: 41_000,
            duration: 880,
          },
        ],
      },
    ],
  },
  {
    id: "coder",
    name: "Coder",
    model: "GPT-6 Sol",
    avatar: <Mark color="#10A37F" />,
    status: "running",
    task: "Build the pricing page and wire up checkout",
    tools: [
      {
        id: "github",
        name: "GitHub",
        description: "acme/web",
        calls: [
          {
            id: "c1",
            status: "done",
            input: { branch: "pricing-page", from: "main" },
            output: { ref: "refs/heads/pricing-page" },
            at: 52_000,
            duration: 450,
          },
        ],
      },
      {
        id: "terminal",
        name: "Terminal",
        description: "Sandbox shell",
        calls: [
          {
            id: "c2",
            status: "failed",
            input: { cmd: "npm test -- checkout" },
            error: "2 of 14 tests failed – coupon codes aren't applied",
            at: 182_000,
            duration: 21_400,
          },
        ],
      },
    ],
  },
  {
    id: "analyst",
    name: "Analyst",
    model: "Gemini 3.8 Pro",
    avatar: <Mark color="#4285F4" />,
    status: "waiting",
    task: "Sum up 120 G2 reviews that mention price",
    tools: [
      {
        id: "db",
        name: "Database",
        description: "Postgres replica",
        calls: [
          {
            id: "a1",
            status: "running",
            input: { sql: "select theme, count(*) from reviews group by theme" },
            at: 205_000,
          },
        ],
      },
    ],
  },
];

export default function Example() {
  const [agent, setAgent] = useState("coder");

  return <ToolAccessMap agents={AGENTS} agent={agent} onAgentChange={setAgent} />;
}
