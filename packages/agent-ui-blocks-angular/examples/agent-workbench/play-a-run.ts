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
  WorkbenchStep,
  WorkbenchTool,
  WorkbenchFile,
  WorkbenchAgent,
  WorkbenchUser,
} from "@danzatsu/agent-ui-blocks-angular/agent-workbench";

const STEPS: WorkbenchStep[] = [
  { id: "s1", label: "Reading Ryan's request", at: "user" },
  { id: "s2", label: "Reading budget-q4.xlsx", at: "files" },
  { id: "s3", label: "Checking Marc's calendar next week", at: "calendar" },
  { id: "s4", label: "Booking Tue 10:30 – 11:00", at: "calendar" },
  { id: "s5", label: "Sharing budget-q4.xlsx with Marc", at: "drive" },
  { id: "s6", label: "Sending the invite to Marc", at: "gmail" },
];

const READING = ["", "budget", "", "", "", ""];

const FILES: WorkbenchFile[] = [
  {
    id: "budget",
    name: "budget-q4.xlsx",
    meta: "48 KB",
    details: [
      { label: "Type", value: "Excel spreadsheet" },
      { label: "Added by", value: "Ryan Brooks" },
    ],
  },
  { id: "brief", name: "kickoff-brief.docx", meta: "6 pages" },
];

const TOOLS: WorkbenchTool[] = [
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

const AGENT: WorkbenchAgent = {
  id: "assistant",
  name: "Assistant",
  subtitle: "Works in your Google account",
  details: [
    { label: "Model", value: "Kimi K2.5" },
    { label: "Started", value: "9:41 AM" },
  ],
};

const USER: WorkbenchUser = {
  name: "Ryan Brooks",
  message: "Find 30 minutes with Marc next week and send him the Q4 budget before we meet.",
};

@Component({
  selector: "dz-example",
  imports: [AgentWorkbench],
  template: `
    <dz-agent-workbench
      title="Agent workbench"
      [user]="user"
      [agent]="agent"
      [steps]="steps()"
      [reading]="reading()"
      [done]="done()"
      [files]="files"
      [tools]="tools"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly user = USER;
  protected readonly agent = AGENT;
  protected readonly files = FILES;
  protected readonly tools = TOOLS;

  protected readonly count = signal(1);

  protected readonly steps = computed(() => {
    const count = this.count();
    return STEPS.slice(0, Math.min(count, STEPS.length)).map((step, index) => ({
      ...step,
      running: index === count - 1,
    }));
  });
  protected readonly done = computed(() => this.count() > STEPS.length);
  protected readonly reading = computed(() =>
    this.count() > 0 && this.count() <= STEPS.length
      ? READING[this.count() - 1] || undefined
      : undefined,
  );

  constructor() {
    const destroyRef = inject(DestroyRef);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      this.count.update((value) => (value > STEPS.length ? 1 : value + 1));
      timer = setTimeout(tick, 1800);
    };
    timer = setTimeout(tick, 1800);
    destroyRef.onDestroy(() => clearTimeout(timer));
  }
}
