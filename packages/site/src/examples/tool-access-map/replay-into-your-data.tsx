import { useEffect, useRef, useState } from "react";
import {
  ToolAccessMap,
  type AccessTool,
  type MapAgent,
  type ToolCall,
} from "@danzatsu/agent-ui-blocks/tool-access-map";

const Mark = ({ color }: { color: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="9" fill={color} />
  </svg>
);

const AGENTS: MapAgent[] = [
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
];

export default function Example() {
  const [agents, setAgents] = useState<MapAgent[]>(AGENTS);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const timer of pending) window.clearTimeout(timer);
    };
  }, []);

  const replay = (call: ToolCall, input: unknown, tool: AccessTool, owner: MapAgent) => {
    const id = `replay-${Date.now()}`;
    const at = Date.now();
    setAgents((list) =>
      list.map((agent) =>
        agent.id !== owner.id
          ? agent
          : {
              ...agent,
              tools: agent.tools.map((entry) =>
                entry.id !== tool.id
                  ? entry
                  : {
                      ...entry,
                      calls: [
                        ...(entry.calls ?? []),
                        { id, status: "running", input, replay: true, at },
                      ],
                    },
              ),
            },
      ),
    );
    const timer = window.setTimeout(() => {
      setAgents((list) =>
        list.map((agent) =>
          agent.id !== owner.id
            ? agent
            : Object.assign({}, agent, {
                tools: agent.tools.map((entry) =>
                  entry.id !== tool.id
                    ? entry
                    : Object.assign({}, entry, {
                        calls: (entry.calls ?? []).map((row) =>
                          row.id === id
                            ? Object.assign({}, row, {
                                status: "done",
                                output: { ok: true, replayed: call.id },
                                duration: 860,
                              })
                            : row,
                        ),
                      }),
                ),
              }),
        ),
      );
    }, 1600);
    timers.current.push(timer);
  };

  return <ToolAccessMap agents={agents} onReplay={replay} />;
}
