import { defineComponent, h } from "vue";
import {
  AgentQueue,
  type QueueJob,
  type QueueWorker,
  type QueueRateLimit,
} from "@danzatsu/agent-ui-blocks-vue/agent-queue";

const NOW = Date.now();

const WORKERS: QueueWorker[] = [
  { id: "w1", name: "DeepSeek V4", detail: "Worker 1" },
  { id: "w2", name: "GPT-6 Sol", detail: "Worker 2" },
  { id: "w3", name: "Gemini 3.8 Flash", detail: "Worker 3" },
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
  {
    id: "open-pr",
    name: "Open PR #500",
    kind: "tool",
    status: "queued",
    enqueuedAt: NOW - 2_000,
  },
  {
    id: "score-lead",
    name: "Score lead – Tailspin",
    kind: "llm",
    status: "queued",
    enqueuedAt: NOW - 1_500,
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

const LIMIT: QueueRateLimit = {
  from: NOW - 6_000,
  until: NOW + 8_000,
  label: "429 from the model API",
};

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(AgentQueue, {
        jobs: JOBS,
        workers: WORKERS,
        now: NOW,
        rateLimits: [LIMIT],
        window: 96_000,
        totals: { done: 132, failed: 3 },
        backpressure: 12,
        name: "agent-jobs",
      });
  },
});
