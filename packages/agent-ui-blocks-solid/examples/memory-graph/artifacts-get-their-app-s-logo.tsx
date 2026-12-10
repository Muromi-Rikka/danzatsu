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

function KeynoteMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" fill="#0a84ff" />
      <path d="M8 17V7l7 10V7" stroke="#fff" stroke-width="1.6" fill="none" />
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

  const memories: Memory[] = [
    {
      id: "doc",
      tag: "File",
      text: "Kickoff notes",
      artifact: { name: "kickoff-notes.docx" },
      source: "You added it just now",
      learned: NOW - 1 * MINUTE,
      uses: 0,
    },
    {
      id: "mail",
      tag: "File",
      text: "Email from Lea",
      artifact: { name: "Email from Lea", kind: "mail" },
      source: "Pulled from your inbox",
      learned: NOW - 4 * MINUTE,
      uses: 2,
    },
    {
      id: "chat",
      tag: "File",
      text: "Design review",
      artifact: { name: "Design review", kind: "chat" },
      source: "From the redesign thread",
      learned: NOW - 7 * MINUTE,
      uses: 4,
    },
    {
      id: "key",
      tag: "File",
      text: "Q4 keynote",
      artifact: { name: "Q4.key", logo: <KeynoteMark /> },
      source: "You added it just now",
      learned: NOW - 9 * MINUTE,
      uses: 1,
    },
    {
      id: "sheet",
      tag: "File",
      text: "Q4 design budget",
      artifact: { name: "budget-q4.xlsx" },
      source: "From the budget sheet",
      learned: NOW - 12 * MINUTE,
      uses: 5,
    },
    {
      id: "link",
      tag: "File",
      text: "Linear roadmap",
      artifact: { name: "Linear roadmap", kind: "link" },
      source: "Shared in #redesign",
      learned: NOW - 20 * MINUTE,
      uses: 3,
    },
  ];

  const tools: MemoryTool[] = [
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
    {
      id: "notion",
      name: "Notion",
      logo: <Mark color="#111" />,
      access: "Read",
      scope: "Design wiki",
      note: "Read the standup notes",
      used: NOW - 1560 * MINUTE,
      calls: 71,
    },
  ];

  return (
    <MemoryGraph
      title="Artifacts Assistant learned from"
      agent={agent}
      memories={memories}
      tools={tools}
      now={NOW}
    />
  );
}
