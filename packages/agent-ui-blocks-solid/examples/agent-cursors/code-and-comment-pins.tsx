import { createMemo, createSignal, onSettled } from "solid-js";
import {
  AgentCursors,
  type CursorAgent,
  type CursorBlock,
  type CursorComment,
} from "@danzatsu/agent-ui-blocks-solid/agent-cursors";

function Mark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 2.8a5 5 0 0 1 4.3 2.4l3.2 1.9a5 5 0 0 1 .1 5.1 5 5 0 0 1-1.6 6.4l-3.7.1a5 5 0 0 1-4.3 2.5l-3.2-1.9a5 5 0 0 1-.1-5.1 5 5 0 0 1 1.6-6.4l3.7-.1z"
        fill="none"
        stroke="currentColor"
        stroke-width="1.4"
      />
    </svg>
  );
}

const AGENT = { id: "research", name: "Researcher" };

const BLOCKS: CursorBlock[] = [
  { id: "title", kind: "title", text: "Pulse 2.0 – launch brief" },
  { id: "why", text: "Teams lose about 40% of their week to status updates." },
  {
    id: "config",
    kind: "code",
    text: 'const rollout = {\n  waitlist: "Nov 3",\n  everyone: "second week of November",\n};',
  },
];

const NOTE = "Q3 survey of 1,240 teams: 38%, not 40%.";

export default function Example() {
  const [text, setText] = createSignal("");
  const [comments, setComments] = createSignal<CursorComment[]>([
    { id: "n1", agent: "research", block: "why", x: 0.62, y: 102, text: "", open: true },
  ]);

  onSettled(() => {
    let index = 0;
    const handle = window.setInterval(() => {
      index += 1;
      setText(() => NOTE.slice(0, index));
      if (index >= NOTE.length) window.clearInterval(handle);
    }, 40);
    return () => window.clearInterval(handle);
  });

  const typing = () => text().length < NOTE.length;
  const shown = (): CursorComment[] =>
    comments().map((comment) =>
      comment.id === "n1" ? Object.assign({}, comment, { text: text() }) : comment,
    );
  const agents = createMemo((): CursorAgent[] => [{ ...AGENT, avatar: <Mark /> }]);

  return (
    <AgentCursors
      title="Product / Launches"
      agents={agents()}
      blocks={BLOCKS}
      comments={shown()}
      cursors={{
        research: { block: "n1", at: text().length, doing: "Adding the source", typing: typing() },
      }}
      onResolveComment={(comment) =>
        setComments((current) => current.filter((entry) => entry.id !== comment.id))
      }
      onReply={(comment, reply) =>
        setComments((current) =>
          current.map((entry) =>
            entry.id === comment.id ? { ...entry, text: reply, open: false } : entry,
          ),
        )
      }
    />
  );
}
