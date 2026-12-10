import { useState } from "react";
import {
  acceptSuggestion,
  AgentCursors,
  type CursorAgent,
  type CursorBlock,
  type CursorSuggestion,
} from "@danzatsu/agent-ui-blocks/agent-cursors";

const Mark = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path
      d="M12 2.6 13.9 8l5.5-1.9-3.4 4.4 4.4 3.4-5.5 1.9.1 5.7-3.9-4.1-4 4 .3-5.7L2.4 14l4.3-3.5L3.4 6l5.5 2z"
      fill="currentColor"
    />
  </svg>
);

const AGENTS: CursorAgent[] = [
  { id: "planner", name: "Planner", avatar: <Mark /> },
  { id: "analyst", name: "Analyst", avatar: <Mark /> },
];

const ROW = (row: number, cells: Array<string | [string, "gray" | "blue" | "amber"]>) =>
  cells.map((cell, index) =>
    typeof cell === "string"
      ? { id: `t-${row}-${index}`, text: cell }
      : { id: `t-${row}-${index}`, text: cell[0], tone: cell[1] },
  );

const DOC: CursorBlock[] = [
  { id: "t-title", kind: "title", text: "Pulse 2.0 – launch tasks" },
  {
    id: "tasks",
    kind: "table",
    addRow: true,
    rows: [
      ROW(0, ["Task", "Owner", "Due", "Status"]),
      ROW(1, ["Write the launch post", "Writer", "Nov 3", ["Doing", "blue"]]),
      ROW(2, ["Record the demo video", "Designer", "Nov 5", ["To do", "gray"]]),
      ROW(3, ["Email the waitlist", "Ops", "Nov 12", ["To do", "gray"]]),
    ],
  },
];

const TABLE: CursorBlock[] = [
  { id: "t-title", kind: "title", text: "Pulse 2.0 – launch tasks" },
  {
    id: "tasks",
    kind: "table",
    addRow: true,
    rows: [
      ROW(0, ["Task", "Owner", "Due", "Status"]),
      ROW(1, ["Write the launch post", "Writer", "Nov 3", ["Done", "blue"]]),
      ROW(2, ["Record the demo video", "Designer", "Nov 5", ["Doing", "blue"]]),
      ROW(3, ["Email the waitlist", "Ops", "Nov 12", ["To do", "gray"]]),
    ],
  },
];

const SUGGESTIONS: CursorSuggestion[] = [
  {
    id: "t1",
    agent: "analyst",
    block: "t-2-3",
    at: 0,
    remove: 5,
    insert: "Doing",
    note: "Designer started today",
  },
];

export default function Example() {
  const [tab, setTab] = useState("doc");
  const [blocks, setBlocks] = useState(DOC);
  const [suggestions, setSuggestions] = useState<CursorSuggestion[]>([]);

  return (
    <AgentCursors
      title="Product / Launches"
      tabs={[
        { id: "doc", label: "Doc" },
        { id: "table", label: "Table" },
      ]}
      tab={tab}
      onTabChange={(id) => {
        setTab(id);
        setBlocks(id === "table" ? TABLE : DOC);
        setSuggestions(id === "table" ? SUGGESTIONS : []);
      }}
      agents={AGENTS}
      blocks={blocks}
      suggestions={suggestions}
      cursors={{
        planner: {
          block: tab === "table" ? "t-2-3" : "t-1-3",
          at: 0,
          select: 5,
          doing: "Updating the status",
        },
      }}
      onAccept={(suggestion) => {
        const next = acceptSuggestion(blocks, suggestions, suggestion.id);
        setBlocks(next.blocks);
        setSuggestions(next.suggestions);
      }}
      onReject={(suggestion) =>
        setSuggestions((current) => current.filter((entry) => entry.id !== suggestion.id))
      }
    />
  );
}
