import { createSignal } from "solid-js";
import {
  AgentQueue,
  type QueueJob,
  type QueueWorker,
} from "@danzatsu/agent-ui-blocks-solid/agent-queue";

const NOW = Date.now();

const WORKERS: QueueWorker[] = [
  { id: "w1", name: "DeepSeek V4", detail: "Worker 1" },
  { id: "w2", name: "GPT-6 Sol", detail: "Worker 2" },
  { id: "w3", name: "Gemini 3.8 Flash", detail: "Worker 3" },
  { id: "w4", name: "Kimi K3 Turbo", detail: "Worker 4" },
];

const JOBS: QueueJob[] = [
  {
    id: "embed-5",
    name: "Embed 240 docs · 5/5",
    kind: "tool",
    status: "running",
    worker: "w2",
    enqueuedAt: NOW - 3_000,
    startedAt: NOW - 800,
    progress: 0.59,
  },
  {
    id: "roadmap",
    name: "Update roadmap page",
    kind: "tool",
    status: "running",
    worker: "w1",
    enqueuedAt: NOW - 3_500,
    startedAt: NOW - 500,
    progress: 0.47,
  },
  { id: "open-pr", name: "Open PR #500", kind: "tool", status: "queued", enqueuedAt: NOW - 2_000 },
  {
    id: "digest",
    name: "Post digest to #support",
    kind: "tool",
    status: "queued",
    enqueuedAt: NOW - 300,
  },
  {
    id: "draft-reply",
    name: "Draft reply – Acme VIP",
    kind: "llm",
    status: "done",
    enqueuedAt: NOW - 9_000,
    startedAt: NOW - 7_000,
    endedAt: NOW - 5_400,
  },
];

export default function Example() {
  const [paused, setPaused] = createSignal(false);
  const [team, setTeam] = createSignal(3);

  return (
    <AgentQueue
      jobs={JOBS}
      workers={WORKERS.slice(0, team())}
      now={NOW}
      paused={paused()}
      onPausedChange={(value) => setPaused(value)}
      onConcurrencyChange={(value) => setTeam(value)}
      maxConcurrency={WORKERS.length}
      window={96_000}
      totals={{ done: 34, failed: 1 }}
      name="agent-jobs"
    />
  );
}
