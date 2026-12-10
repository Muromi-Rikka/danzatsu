import { ChangeDetectionStrategy, Component } from "@angular/core";
import { ScheduledRuns } from "@danzatsu/agent-ui-blocks-angular/scheduled-runs";
import type { ScheduledTask } from "@danzatsu/agent-ui-blocks-angular/scheduled-runs";

const DAYS = [
  { name: "Mon", date: "23" },
  { name: "Tue", date: "24" },
  { name: "Wed", date: "25" },
  { name: "Thu", date: "26" },
  { name: "Fri", date: "27" },
  { name: "Sat", date: "28" },
  { name: "Sun", date: "29" },
];

const TASKS: ScheduledTask[] = [
  {
    id: "prs",
    title: "Review open pull requests",
    usage: 45,
    agent: "Claude Code",
    logo: "github",
    at: { day: 0, session: 0 },
    detail: "Read every PR against the checklist",
  },
  {
    id: "weekly",
    title: "Weekly metrics report",
    usage: 60,
    agent: "Codex",
    logo: "drive",
    at: { day: 1, session: 1 },
    detail: "Signups, activation and churn for the board",
  },
  {
    id: "triage",
    title: "Triage new issues",
    usage: 30,
    agent: "Claude Code",
    logo: "linear",
    at: { day: 1, session: 3 },
    detail: "Label, size and route every issue filed since Monday",
  },
  {
    id: "docs",
    title: "Refresh API docs",
    usage: 80,
    agent: "Gemini CLI",
    logo: "notion",
    at: { day: 2, session: 2 },
    detail: "Every endpoint with a curl and an SDK example",
  },
  {
    id: "billing",
    title: "Split billing into a service",
    usage: 120,
    agent: "Claude Code",
    logo: "github",
    at: { day: 3, session: 0 },
    detail: "Invoices, usage and webhooks out of the monolith",
  },
  {
    id: "support",
    title: "Cluster support tickets",
    usage: 40,
    agent: "Gemini CLI",
    logo: "slack",
    at: { day: 4, session: 1 },
    detail: "Group the week's tickets into themes",
  },
  {
    id: "changelog",
    title: "Monthly changelog",
    usage: 35,
    agent: "Gemini CLI",
    logo: "notion",
    at: { day: 5, session: 0 },
    detail: "Everything merged since the 1st, grouped for skimmers",
  },
  {
    id: "cleanup",
    title: "Archive stale branches",
    usage: 25,
    agent: "Codex",
    logo: "github",
    at: { day: 6, session: 2 },
    detail: "Anything untouched for 90 days gets archived",
  },
];

/** A whole week at four sessions a day – drag a card to move it between slots. */
@Component({
  selector: "dz-example",
  imports: [ScheduledRuns],
  template: `
    <dz-scheduled-runs
      [tasks]="tasks"
      [days]="days"
      [sessions]="sessions"
      [now]="now"
      note="5-hour sessions"
      defaultMode="manual"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly tasks = TASKS;
  protected readonly days = DAYS;
  protected readonly sessions = ["00:00", "06:00", "12:00", "18:00"];
  protected readonly now = { day: 0, session: 1 };
}
