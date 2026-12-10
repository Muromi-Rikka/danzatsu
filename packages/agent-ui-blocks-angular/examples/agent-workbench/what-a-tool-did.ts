import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from "@angular/core";
import { AgentWorkbench } from "@danzatsu/agent-ui-blocks-angular/agent-workbench";
import type {
  WorkbenchAgent,
  WorkbenchStep,
  WorkbenchTool,
  WorkbenchUser,
} from "@danzatsu/agent-ui-blocks-angular/agent-workbench";

const STEPS: WorkbenchStep[] = [
  { id: "s1", label: "Reading Ryan's request", at: "user", state: "done" },
  { id: "s2", label: "Checking Marc's calendar next week", at: "calendar", state: "done" },
  { id: "s3", label: "Sending the invite to Marc", at: "gmail", state: "running", running: true },
];

const BASE_TOOLS: WorkbenchTool[] = [
  {
    id: "gmail",
    name: "Gmail",
    scope: "Read & send · ryan@lumen.co",
    last: "Sent the weekly digest",
    when: "2h ago",
  },
  {
    id: "calendar",
    name: "Google Calendar",
    scope: "Read & book · Work",
    last: "Moved the design review",
    when: "Yesterday",
  },
  {
    id: "drive",
    name: "Google Drive",
    scope: "Read & share · Finance",
    last: "Found the Q3 report",
    when: "Mon",
  },
];

const UPDATES: Partial<Record<string, Pick<WorkbenchTool, "last" | "when">>> = {
  calendar: { last: "Booked Tue 10:30 – 11:00", when: "Just now" },
  gmail: { last: "Sent the invite to Marc", when: "Just now" },
};

const AGENT: WorkbenchAgent = {
  id: "assistant",
  name: "Assistant",
  subtitle: "Works in your Google account",
};

const USER: WorkbenchUser = {
  name: "Ryan Brooks",
  message: "Find 30 minutes with Marc next week and send him the Q4 budget.",
};

@Component({
  selector: "dz-example",
  imports: [AgentWorkbench],
  template: `
    <dz-agent-workbench
      title="What each tool did for this request"
      [user]="user"
      [agent]="agent"
      [steps]="steps"
      [tools]="tools()"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly user = USER;
  protected readonly agent = AGENT;
  protected readonly steps = STEPS;

  private readonly tick = signal(0);

  protected readonly tools = computed<WorkbenchTool[]>(() =>
    BASE_TOOLS.map((tool) => {
      const update = this.tick() > 0 ? UPDATES[tool.id] : undefined;
      return update ? { ...tool, ...update } : tool;
    }),
  );

  constructor() {
    const destroyRef = inject(DestroyRef);
    const timer = setInterval(() => this.tick.update((value) => (value + 1) % 3), 2200);
    destroyRef.onDestroy(() => clearInterval(timer));
  }
}
