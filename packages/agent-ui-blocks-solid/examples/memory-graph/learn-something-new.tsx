import { createSignal, onSettled } from "solid-js";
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

const LEARNED_F4: Memory = {
  id: "f4",
  tag: "Preference",
  text: "Likes dark mockups",
  artifact: { name: "redesign-drafts.fig" },
  via: "figma",
  source: "Picked in the last three drafts",
  learned: NOW,
  uses: 0,
};

const LEARNED_P4: Memory = {
  id: "p4",
  tag: "Project",
  text: "Redesign ships Dec 11",
  artifact: { name: "standup-nov-14.md" },
  via: "notion",
  replaces: "p1",
  related: ["p5"],
  source: "Lea moved it in today's standup",
  learned: NOW,
  uses: 0,
};

export default function Example() {
  const agent = {
    id: "assistant",
    name: "Assistant",
    subtitle: "Personal assistant",
    logo: <Mark color="#7c3aed" />,
  };

  const initial: Memory[] = [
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

  const [memories, setMemories] = createSignal<Memory[]>(initial);

  onSettled(() => {
    const learnPreference = window.setTimeout(() => {
      setMemories((list) =>
        list.some((entry) => entry.id === "f4") ? list : [...list, LEARNED_F4],
      );
    }, 1200);
    const replaceProject = window.setTimeout(() => {
      setMemories((list) =>
        list.some((entry) => entry.id === "f4")
          ? [...list.filter((entry) => entry.id !== "p4"), LEARNED_P4]
          : list,
      );
    }, 3600);
    return () => {
      window.clearTimeout(learnPreference);
      window.clearTimeout(replaceProject);
    };
  });

  return (
    <MemoryGraph
      title="What Assistant knows and can reach"
      agent={agent}
      memories={memories()}
      tools={tools}
      using={["figma"]}
      now={NOW}
    />
  );
}
