import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { AgentInbox } from "@danzatsu/agent-ui-blocks-angular/agent-inbox";
import type { AgentTask } from "@danzatsu/agent-ui-blocks-angular/agent-inbox";

const MINUTE = 60_000;

function makeTasks(): AgentTask[] {
  const now = Date.now();
  return [
    {
      id: "migrate",
      title: "Migrate users table",
      description: "Dry run on staging passed. It wants to run the split on production.",
      agent: "Claude Opus 5.5",
      status: "waiting",
      startedAt: now - 6 * MINUTE,
      tools: 14,
      sources: 9,
      steps: [
        { label: "Read schema and 14 migrations", time: "6m ago" },
        { label: "Dry run on staging – no errors", time: "2m ago" },
        { label: "Wants to run it on production", time: "1m ago" },
      ],
    },
    {
      id: "crm",
      title: "Clean up CRM contacts",
      description: "The merge hit the API rate limit after 1,312 duplicates.",
      agent: "Llama 5 8B",
      status: "failed",
      elapsed: 161_000,
      tools: 6,
      sources: 2,
      steps: [
        { label: "Loaded 18,240 contacts", time: "9m ago" },
        { label: "Merge stopped – API rate limit (429)", time: "7m ago" },
      ],
    },
    {
      id: "review",
      title: "Review PR #482",
      description: "Reading the billing webhook diff and writing review comments.",
      agent: "DeepSeek V4",
      status: "running",
      startedAt: now - 3 * MINUTE,
      tools: 21,
      sources: 12,
      steps: [
        { label: "Read 12 changed files", time: "2m ago" },
        { label: "Ran the test suite – 214 passed", time: "1m ago" },
      ],
    },
    {
      id: "digest",
      title: "Weekly metrics digest",
      description: "Pulled numbers from three dashboards and posted to #metrics.",
      agent: "Llama 5 8B",
      status: "done",
      elapsed: 252_000,
      tools: 8,
      sources: 3,
      steps: [
        { label: "Pulled numbers from 3 dashboards", time: "22m ago" },
        { label: "Posted to #metrics", time: "18m ago" },
      ],
    },
  ];
}

@Component({
  selector: "dz-example",
  imports: [AgentInbox],
  template: `
    <div style="width: 100%; max-width: 720px">
      <dz-agent-inbox
        [tasks]="tasks()"
        title="Background tasks"
        [highlight]="highlight()"
        (onApprove)="approve($event)"
        (onReject)="reject($event)"
        (onRetry)="retry($event)"
        (onOpen)="toggleHighlight($event.id)"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  readonly tasks = signal<AgentTask[]>(makeTasks());
  readonly highlight = signal<string | undefined>(undefined);

  approve(task: AgentTask): void {
    this.patch(task.id, { status: "done", elapsed: 252_000 });
  }

  reject(task: AgentTask): void {
    this.patch(task.id, { status: "failed", elapsed: task.elapsed ?? 161_000 });
  }

  retry(task: AgentTask): void {
    this.patch(task.id, { status: "running", startedAt: Date.now() - 40_000 });
  }

  patch(id: string, next: Partial<AgentTask>): void {
    this.tasks.update((current) =>
      current.map((task) => (task.id === id ? { ...task, ...next } : task)),
    );
  }

  toggleHighlight(id: string): void {
    const next = this.highlight() === id ? undefined : id;
    this.highlight.set(next);
  }
}
