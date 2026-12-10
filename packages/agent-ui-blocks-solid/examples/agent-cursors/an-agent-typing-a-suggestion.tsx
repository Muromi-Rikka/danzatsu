import { createMemo, createSignal, onSettled } from "solid-js";
import {
  AgentCursors,
  type CursorAgent,
  type CursorBlock,
} from "@danzatsu/agent-ui-blocks-solid/agent-cursors";

function Mark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 2.6 13.9 8l5.5-1.9-3.4 4.4 4.4 3.4-5.5 1.9.1 5.7-3.9-4.1-4 4 .3-5.7L2.4 14l4.3-3.5L3.4 6l5.5 2z"
        fill="currentColor"
      />
    </svg>
  );
}

const AGENT = { id: "writer", name: "Writer" };

const BLOCKS: CursorBlock[] = [
  { id: "title", kind: "title", text: "The Friday note" },
  {
    id: "brief",
    text: "Pulse sends your team one short brief, written from the work itself",
  },
];

const INSERT = " – one page, every Friday";

export default function Example() {
  const [insert, setInsert] = createSignal("");

  onSettled(() => {
    let index = 0;
    const handle = window.setInterval(() => {
      index += 1;
      setInsert(() => INSERT.slice(0, index));
      if (index >= INSERT.length) window.clearInterval(handle);
    }, 90);
    return () => window.clearInterval(handle);
  });

  const typing = () => insert().length < INSERT.length;
  const agents = createMemo((): CursorAgent[] => [{ ...AGENT, avatar: <Mark /> }]);

  return (
    <AgentCursors
      title="Product / Launches"
      agents={agents()}
      blocks={BLOCKS}
      suggestions={[
        {
          id: "s1",
          agent: "writer",
          block: "brief",
          at: BLOCKS[1]!.text!.length,
          insert: insert(),
        },
      ]}
      cursors={{
        writer: {
          block: "brief",
          at: insert().length,
          in: "s1",
          doing: "Adding detail",
          typing: typing(),
        },
      }}
    />
  );
}
