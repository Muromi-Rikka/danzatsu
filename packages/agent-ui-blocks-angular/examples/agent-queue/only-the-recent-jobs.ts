import { ChangeDetectionStrategy, Component } from "@angular/core";
import { AgentQueue } from "@danzatsu/agent-ui-blocks-angular/agent-queue";
import type { QueueJob, QueueWorker } from "@danzatsu/agent-ui-blocks-angular/agent-queue";

const NOW = Date.now();

const WORKERS: QueueWorker[] = [
  { id: "w1", name: "DeepSeek V4", detail: "Worker 1" },
  { id: "w2", name: "GPT-6 Sol", detail: "Worker 2" },
  { id: "w3", name: "Gemini 3.8 Flash", detail: "Worker 3" },
];

const RECENT: QueueJob[] = [
  {
    id: "roadmap",
    name: "Update roadmap page",
    kind: "tool",
    status: "running",
    worker: "w1",
    enqueuedAt: NOW - 40_000,
    startedAt: NOW - 30_000,
    progress: 0.72,
  },
  {
    id: "embed-5",
    name: "Embed 240 docs · 5/5",
    kind: "tool",
    status: "running",
    worker: "w2",
    enqueuedAt: NOW - 30_000,
    startedAt: NOW - 20_000,
    progress: 0.44,
  },
  { id: "open-pr", name: "Open PR #500", kind: "tool", status: "queued", enqueuedAt: NOW - 12_000 },
  {
    id: "draft-reply",
    name: "Draft reply – Acme VIP",
    kind: "llm",
    status: "done",
    enqueuedAt: NOW - 150_000,
    startedAt: NOW - 120_000,
    endedAt: NOW - 96_000,
  },
  {
    id: "score-lead",
    name: "Score lead – Tailspin",
    kind: "llm",
    status: "done",
    enqueuedAt: NOW - 70_000,
    startedAt: NOW - 60_000,
    endedAt: NOW - 45_000,
  },
  {
    id: "digest",
    name: "Post digest to #support",
    kind: "tool",
    status: "failed",
    enqueuedAt: NOW - 105_000,
    startedAt: NOW - 100_000,
    endedAt: NOW - 94_000,
    error: "Slack returned 503 after three attempts",
  },
];

@Component({
  selector: "dz-example",
  imports: [AgentQueue],
  template: `
    <dz-agent-queue
      [jobs]="RECENT"
      [workers]="WORKERS"
      [now]="NOW"
      [window]="300000"
      [totals]="{ done: 18, failed: 1 }"
      name="agent-jobs"
      title="Queue · last 5 minutes"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly NOW = NOW;
  protected readonly WORKERS = WORKERS;
  protected readonly RECENT = RECENT;
}
