import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { AgentQueue } from "@danzatsu/agent-ui-blocks-angular/agent-queue";
import type { QueueJob, QueueWorker } from "@danzatsu/agent-ui-blocks-angular/agent-queue";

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

@Component({
  selector: "dz-example",
  imports: [AgentQueue],
  template: `
    <dz-agent-queue
      [jobs]="jobs()"
      [workers]="WORKERS"
      [now]="NOW"
      defaultOpenId="open-pr"
      [window]="96000"
      [totals]="{ done: 12, failed: 0 }"
      name="agent-jobs"
      (onPromote)="promote($event)"
      (onCancel)="cancel($event)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly NOW = NOW;
  protected readonly WORKERS = WORKERS;
  protected readonly jobs = signal<QueueJob[]>(INITIAL);

  protected promote(job: QueueJob): void {
    this.jobs.update((current) =>
      current.map((candidate) =>
        candidate.id === job.id ? { ...candidate, priority: "high" as const } : candidate,
      ),
    );
  }

  protected cancel(job: QueueJob): void {
    this.jobs.update((current) => current.filter((candidate) => candidate.id !== job.id));
  }
}
