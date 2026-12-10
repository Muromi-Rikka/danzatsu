import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { AgentLanes } from "@danzatsu/agent-ui-blocks-angular/agent-lanes";
import type { LaneAgent, LaneTask } from "@danzatsu/agent-ui-blocks-angular/agent-lanes";

const MINUTE = 60_000;
const NOW = 18 * MINUTE;

const AGENTS: LaneAgent[] = [
  { id: "research", name: "Researcher", model: "Claude Opus 5.5" },
  { id: "writer", name: "Writer", model: "DeepSeek V4" },
  { id: "ops", name: "Ops", model: "Gemini 3.8 Flash" },
];

const BASE: LaneTask[] = [
  {
    id: "r1",
    agentId: "research",
    title: "Competitor pricing",
    status: "done",
    start: 0,
    end: 12 * MINUTE,
    relayTo: "w1",
    summary: ["Read 9 pricing pages", "Per-seat wins, two have a free tier"],
  },
  {
    id: "w1",
    agentId: "writer",
    title: "Draft pricing page",
    status: "running",
    start: 12 * MINUTE,
    summary: ["Outlined the page", "Writing the plan copy"],
  },
  {
    id: "o1",
    agentId: "ops",
    title: "Rotate API keys",
    status: "waiting",
    start: 6 * MINUTE,
    ask: "Rotate the production Stripe and OpenAI keys? Jobs reconnect in ~30 s.",
  },
];

@Component({
  selector: "dz-example",
  imports: [AgentLanes],
  template: `
    <dz-agent-lanes
      [agents]="AGENTS"
      [tasks]="tasks()"
      [now]="NOW"
      (onApprove)="approve($event)"
      (onReject)="reject($event)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly AGENTS = AGENTS;
  protected readonly NOW = NOW;
  protected readonly tasks = signal<LaneTask[]>(BASE.map((task) => ({ ...task })));

  protected approve(task: LaneTask): void {
    this.tasks.update((current) =>
      current.map((item): LaneTask =>
        item.id === task.id ? { ...item, status: "running" } : item,
      ),
    );
  }

  protected reject(task: LaneTask): void {
    this.tasks.update((current) =>
      current.map((item): LaneTask =>
        item.id === task.id ? { ...item, status: "failed", end: NOW } : item,
      ),
    );
  }
}
