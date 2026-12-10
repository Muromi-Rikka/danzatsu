import { ChangeDetectionStrategy, Component, effect, signal } from "@angular/core";
import { AgentHandoff } from "@danzatsu/agent-ui-blocks-angular/agent-handoff";
import type {
  Relay,
  RelayAgent,
  RelayItem,
  RelayTask,
} from "@danzatsu/agent-ui-blocks-angular/agent-handoff";

const AGENTS: RelayAgent[] = [
  {
    id: "research",
    name: "Researcher",
    model: "Claude Opus 5.5",
    description: "Finds the sources and the angle.",
    cost: 1.24,
  },
  {
    id: "writer",
    name: "Writer",
    model: "GPT-5",
    description: "Turns the brief into a first draft.",
    cost: 0.57,
  },
  {
    id: "reviewer",
    name: "Reviewer",
    model: "Gemini 3.8 Pro",
    description: "Checks every claim before it ships.",
    cost: 0.3,
  },
];

const ITEMS: RelayItem[] = [
  { id: "steps", label: "first-run.md", kind: "file" },
  { id: "drop", label: "Where teams drop off", kind: "fact" },
  { id: "one", label: "One step only", kind: "decision" },
  { id: "d0", label: "Draft v1", kind: "file" },
  { id: "tone", label: "Tone: warm", kind: "note" },
];

const RELAYS: Relay[] = [
  {
    id: "onboard-0",
    from: "research",
    to: "writer",
    task: "Onboarding email",
    items: ["steps", "drop", "one"],
  },
  {
    id: "onboard-1",
    from: "writer",
    to: "reviewer",
    task: "Onboarding email",
    items: ["d0", "tone"],
  },
];

const TASKS: RelayTask[] = [
  { id: "onboard", title: "Onboarding email", status: "todo" },
  { id: "changelog", title: "Changelog v2", status: "todo" },
];

@Component({
  selector: "dz-example",
  imports: [AgentHandoff],
  template: `
    <dz-agent-handoff
      [agents]="agents"
      [relays]="relays"
      [items]="items"
      [tasks]="tasks()"
      (onAssign)="assign($event)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly agents = AGENTS;
  protected readonly relays = RELAYS;
  protected readonly items = ITEMS;
  protected readonly tasks = signal<RelayTask[]>(TASKS);

  protected assign(event: { task: RelayTask; agent: RelayAgent }): void {
    const { task, agent } = event;
    this.tasks.update((list) =>
      list.map((entry) =>
        entry.id === task.id
          ? {
              ...entry,
              status: "working" as const,
              agent: agent.id,
              note: `Handing to ${agent.name}`,
            }
          : entry,
      ),
    );
  }

  constructor() {
    effect((onCleanup) => {
      if (!this.tasks().some((task) => task.status === "working")) return;
      const timer = window.setTimeout(() => {
        this.tasks.update((current) =>
          current.map((task) =>
            task.status === "working"
              ? { ...task, status: "done" as const, note: "Looks good" }
              : task,
          ),
        );
      }, 2600);
      onCleanup(() => window.clearTimeout(timer));
    });
  }
}
