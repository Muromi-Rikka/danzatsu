import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { AgentLanes } from "@danzatsu/agent-ui-blocks-angular/agent-lanes";
import type { LaneAgent, LaneTask } from "@danzatsu/agent-ui-blocks-angular/agent-lanes";

const MINUTE = 60_000;
const NOW = 120 * MINUTE;
const SPAN = 2 * 60 * MINUTE;

const AGENTS: LaneAgent[] = [
  { id: "research", name: "Researcher", model: "Claude Opus 5.5" },
  { id: "writer", name: "Writer", model: "DeepSeek V4" },
  { id: "review", name: "Reviewer", model: "GPT-6 Sol" },
  { id: "ops", name: "Ops", model: "Gemini 3.8 Flash" },
];

const BASE: LaneTask[] = [
  {
    id: "pricing",
    agentId: "research",
    title: "Pricing research",
    status: "done",
    start: 0,
    end: 55 * MINUTE,
    summary: ["Five competitors compared", "Summary saved in Notion"],
  },
  {
    id: "copy",
    agentId: "writer",
    title: "Launch copy",
    status: "done",
    start: 62 * MINUTE,
    end: 102 * MINUTE,
    relayTo: "read",
    summary: ["Three plans written", "CTA variants drafted"],
  },
  {
    id: "read",
    agentId: "review",
    title: "Review the copy",
    status: "done",
    start: 104 * MINUTE,
    end: 118 * MINUTE,
    summary: ["214 tests passed", "Left 3 comments"],
  },
  {
    id: "crm",
    agentId: "ops",
    title: "Sync CRM",
    status: "failed",
    start: 20 * MINUTE,
    end: 38 * MINUTE,
    summary: ["Loaded 18,240 contacts", "Stopped at the API rate limit"],
  },
  {
    id: "keys",
    agentId: "ops",
    title: "Rotate API keys",
    status: "waiting",
    start: 106 * MINUTE,
    ask: "Rotate the production keys? Jobs reconnect in ~30 s.",
  },
  {
    id: "sweep",
    agentId: "research",
    title: "Competitor sweep",
    status: "running",
    start: 108 * MINUTE,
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
      [span]="SPAN"
      (onApprove)="approve($event)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly AGENTS = AGENTS;
  protected readonly NOW = NOW;
  protected readonly SPAN = SPAN;
  protected readonly tasks = signal<LaneTask[]>(BASE.map((task) => ({ ...task })));

  protected approve(task: LaneTask): void {
    this.tasks.update((current) =>
      current.map((item): LaneTask =>
        item.id === task.id ? { ...item, status: "running" } : item,
      ),
    );
  }
}
