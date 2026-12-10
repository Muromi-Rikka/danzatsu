import { createEffect, createSignal } from "solid-js";
import {
  AgentCheckpoints,
  type Checkpoint,
} from "@danzatsu/agent-ui-blocks-solid/agent-checkpoints";

const HISTORY: Checkpoint[] = [
  {
    id: "c1",
    title: "Read the brief",
    status: "done",
    at: 9_000,
    cost: 0.02,
  },
  {
    id: "c2",
    parent: "c1",
    title: "Scaffolded the pricing page",
    files: 4,
    status: "done",
    at: 30_000,
    cost: 0.06,
  },
  {
    id: "c3",
    parent: "c2",
    title: "Wrote the plan copy",
    files: 1,
    status: "done",
    at: 47_000,
    cost: 0.05,
  },
  {
    id: "c4",
    parent: "c3",
    title: "Built the pricing table",
    files: 3,
    status: "done",
    at: 81_000,
    cost: 0.11,
  },
  {
    id: "c5",
    parent: "c4",
    title: "Added the checkout",
    files: 5,
    status: "failed",
    at: 122_000,
    cost: 0.14,
  },
];

type Run = {
  list: Checkpoint[];
  head: string;
  next: number;
};

export default function Example() {
  const [run, setRun] = createSignal<Run>({ list: HISTORY, head: "c5", next: 6 });

  const rewind = (checkpoint: Checkpoint) => {
    setRun((current) => {
      const list = current.list.map((item) =>
        item.id === current.head && item.status === "running"
          ? { ...item, status: "stopped" as const }
          : item,
      );
      const from = list.find((item) => item.id === checkpoint.id);
      const id = `c${current.next}`;
      return {
        list: [
          ...list,
          {
            id,
            parent: checkpoint.id,
            title: "Switched to Stripe Elements",
            files: 3,
            cost: 0.12,
            at: (from?.at ?? 0) + 38_000,
            status: "running" as const,
          },
        ],
        head: id,
        next: current.next + 1,
      };
    });
  };

  createEffect(
    () => run().head,
    (head) => {
      if (head === null) return;
      const timer = window.setTimeout(() => {
        setRun((current) => ({
          ...current,
          list: current.list.map((item) =>
            item.id === head && item.status === "running"
              ? { ...item, status: "done" as const }
              : item,
          ),
        }));
      }, 1800);
      return () => window.clearTimeout(timer);
    },
  );

  return (
    <AgentCheckpoints
      task="Ship the pricing page"
      checkpoints={run().list}
      head={run().head}
      onRewind={rewind}
    />
  );
}
