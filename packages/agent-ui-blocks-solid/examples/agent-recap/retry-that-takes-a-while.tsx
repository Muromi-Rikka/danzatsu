import { createMemo, createSignal } from "solid-js";
import {
  AgentRecap,
  type RecapAction,
  type RecapEvent,
} from "@danzatsu/agent-ui-blocks-solid/agent-recap";

function Mark(props: { letter: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <circle cx="9" cy="9" r="7" fill="none" stroke="currentColor" stroke-width="1.4" />
      <text x="9" y="12.2" text-anchor="middle" font-size="8" fill="currentColor">
        {props.letter}
      </text>
    </svg>
  );
}

export default function Example() {
  const [line, setLine] = createSignal("Overnight: two approvals, one retry, 38 tickets.");

  const events = createMemo<RecapEvent[]>(() => [
    {
      id: "refund",
      kind: "needs",
      at: "2026-11-25T02:14",
      title: "Refund $240 to Acme Corp",
      detail: "Support agent · over the $200 auto-approve limit",
      logo: <Mark letter="S" />,
      action: "Approve",
      doneLabel: "Approved",
    },
    {
      id: "merge",
      kind: "needs",
      at: "2026-11-25T04:37",
      title: "Merge the checkout fix",
      detail: "All 212 tests green · needs a code owner",
      logo: <Mark letter="G" />,
      action: "Merge",
      doneLabel: "Merged",
    },
    {
      id: "sync",
      kind: "failed",
      at: "2026-11-25T03:02",
      title: "Contact sync to the CRM",
      detail: "Token expired after 1,284 of 3,900 contacts",
      logo: <Mark letter="C" />,
    },
    {
      id: "tickets",
      kind: "done",
      at: "2026-11-24T19:05",
      title: "Answered support tickets",
      detail: "first reply in 2 min",
      count: 38,
      logo: <Mark letter="S" />,
    },
  ]);

  const handle = async (event: RecapEvent, action: RecapAction) => {
    if (action === "primary" && event.kind === "failed") {
      setLine(() => `Retrying ${event.title}…`);
      const { promise, resolve } = Promise.withResolvers<void>();
      window.setTimeout(resolve, 1500);
      await promise;
      setLine(() => `${event.title} retried from the start.`);
      return;
    }
    setLine(() => (action === "review" ? `Reviewing ${event.title}.` : `${event.title} handled.`));
  };

  return (
    <div style={{ display: "grid", gap: "12px" }}>
      <span>{line()}</span>
      <AgentRecap
        events={events()}
        since="2026-11-24T18:40"
        until="2026-11-25T08:10"
        locale="en-US"
        onAction={handle}
        onUndo={(event) => setLine(() => `Undid ${event.title}.`)}
        onRedo={(event) => setLine(() => `Redid ${event.title}.`)}
      />
    </div>
  );
}
