import { createSignal } from "solid-js";
import {
  MemoryGraph,
  type Memory,
  type MemoryTool,
} from "@danzatsu/agent-ui-blocks-solid/memory-graph";

const MINUTE = 60_000;
const NOW = Date.now();

function Mark(props: { color: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill={props.color} />
    </svg>
  );
}

export default function Example() {
  const agent = {
    id: "assistant",
    name: "Assistant",
    subtitle: "Personal assistant",
    logo: <Mark color="#7c3aed" />,
  };

  const initialMemories: Memory[] = [
    {
      id: "f1",
      tag: "Preference",
      text: "Prefers short answers",
      artifact: { name: "Chat · Feedback", kind: "chat" },
      source: "You asked for it twice",
      learned: NOW - 9 * MINUTE,
      uses: 63,
    },
    {
      id: "p1",
      tag: "Project",
      text: "Redesign ships Dec 4",
      artifact: { name: "kickoff-notes.docx" },
      via: "notion",
      source: "From the kickoff notes",
      learned: NOW - 6 * MINUTE,
      uses: 17,
    },
    {
      id: "p5",
      tag: "Project",
      text: "Q4 design budget €48k",
      artifact: { name: "budget-q4.xlsx" },
      related: ["p1"],
      source: "From the budget sheet",
      learned: NOW - 2 * MINUTE,
      uses: 5,
    },
  ];

  const initialTools: MemoryTool[] = [
    {
      id: "github",
      name: "GitHub",
      logo: <Mark color="#24292f" />,
      access: "Read & write",
      scope: "lumen/web",
      note: "Opened PR #482",
      used: NOW - 42 * MINUTE,
      calls: 318,
    },
    {
      id: "figma",
      name: "Figma",
      logo: <Mark color="#0ACF83" />,
      access: "Read",
      scope: "Lumen files",
      note: "Looked at the latest drafts",
      used: NOW - 300 * MINUTE,
      calls: 44,
    },
  ];

  const catalog: MemoryTool[] = [
    {
      id: "slack",
      name: "Slack",
      logo: <Mark color="#611f69" />,
      access: "Read",
      scope: "#redesign",
      note: "Just connected",
    },
    {
      id: "gmail",
      name: "Gmail",
      logo: <Mark color="#c5221f" />,
      access: "Read",
      scope: "Inbox",
      note: "Just connected",
    },
    {
      id: "drive",
      name: "Google Drive",
      logo: <Mark color="#1a73e8" />,
      access: "Read",
      scope: "Lumen",
      note: "Just connected",
    },
  ];

  const [memories, setMemories] = createSignal<Memory[]>(initialMemories);
  const [tools, setTools] = createSignal<MemoryTool[]>(initialTools);

  return (
    <MemoryGraph
      title="What Assistant knows and can reach"
      agent={agent}
      memories={memories()}
      tools={tools()}
      onToggle={(kind, id, enabled) => {
        if (kind === "memory") {
          setMemories((list) =>
            list.map((entry) => (entry.id === id ? { ...entry, disabled: !enabled } : entry)),
          );
          return;
        }
        setTools((list) =>
          list.map((entry) => (entry.id === id ? { ...entry, disabled: !enabled } : entry)),
        );
      }}
      onForget={(memory) => setMemories((list) => list.filter((entry) => entry.id !== memory.id))}
      catalog={catalog}
      onAddTool={(tool) =>
        setTools((list) => (list.some((entry) => entry.id === tool.id) ? list : [...list, tool]))
      }
      onAddFiles={(files) =>
        setMemories((list) => [
          ...list,
          ...files.map((file, index) => ({
            id: `file-${Date.now()}-${index}`,
            tag: "File",
            text: file.name.replace(/\.[^.]+/, "").replace(/[-_]+/g, " "),
            artifact: { name: file.name },
            source: "You added it just now",
            learned: Date.now(),
            uses: 0,
          })),
        ])
      }
      now={NOW}
    />
  );
}
