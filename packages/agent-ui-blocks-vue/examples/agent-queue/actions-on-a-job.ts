import { defineComponent, h, shallowRef } from "vue";
import {
  AgentQueue,
  type QueueJob,
  type QueueWorker,
} from "@danzatsu/agent-ui-blocks-vue/agent-queue";

const NOW = Date.now();

const WORKERS: QueueWorker[] = [
  { id: "w1", name: "DeepSeek V4", detail: "Worker 1" },
  { id: "w2", name: "GPT-6 Sol", detail: "Worker 2" },
  { id: "w3", name: "Gemini 3.8 Flash", detail: "Worker 3" },
];

const INITIAL: QueueJob[] = [
  { id: "open-pr", name: "Open PR #500", kind: "tool", status: "queued", enqueuedAt: NOW - 2_000 },
  {
    id: "score-lead",
    name: "Score lead – Tailspin",
    kind: "llm",
    status: "queued",
    enqueuedAt: NOW - 1_500,
  },
  {
    id: "digest",
    name: "Post digest to #support",
    kind: "tool",
    status: "queued",
    enqueuedAt: NOW - 300,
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
];

export default defineComponent({
  name: "Example",
  setup() {
    const jobs = shallowRef<QueueJob[]>(INITIAL);

    return () =>
      h(AgentQueue, {
        jobs: jobs.value,
        workers: WORKERS,
        now: NOW,
        defaultOpenId: "open-pr",
        onPromote: (job: QueueJob) => {
          jobs.value = jobs.value.map((candidate) =>
            candidate.id === job.id ? { ...candidate, priority: "high" as const } : candidate,
          );
        },
        onCancel: (job: QueueJob) => {
          jobs.value = jobs.value.filter((candidate) => candidate.id !== job.id);
        },
        window: 96_000,
        totals: { done: 12, failed: 0 },
        name: "agent-jobs",
      });
  },
});
