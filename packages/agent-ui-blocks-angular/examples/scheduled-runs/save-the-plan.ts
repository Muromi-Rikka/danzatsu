import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { ScheduledRuns } from "@danzatsu/agent-ui-blocks-angular/scheduled-runs";
import type {
  ScheduledPart,
  ScheduledTask,
} from "@danzatsu/agent-ui-blocks-angular/scheduled-runs";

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
    id: "oauth",
    title: "Migrate auth to OAuth 2.1",
    usage: 60,
    agent: "Claude Code",
    logo: "github",
    detail: "Move every login to PKCE and keep old tokens working",
  },
  {
    id: "flaky",
    title: "Fix the flaky checkout suite",
    usage: 35,
    agent: "Codex",
    logo: "github",
    detail: "Find why 12 tests fail one run in twenty",
  },
  {
    id: "support",
    title: "Cluster support tickets",
    usage: 40,
    agent: "Gemini CLI",
    logo: "slack",
    detail: "Group the week's tickets into themes",
  },
  {
    id: "changelog",
    title: "November changelog",
    usage: 25,
    agent: "Gemini CLI",
    logo: "notion",
    detail: "Everything merged since November 1",
  },
];

const AGENTS = [
  { name: "Claude Code", logo: "claude" },
  { name: "Codex", logo: "openai" },
  { name: "Gemini CLI", logo: "gemini" },
];

/** `onScheduled` hands the finished week to your own save call. */
@Component({
  selector: "dz-example",
  imports: [ScheduledRuns],
  template: `
    <div style="display: grid; gap: 10px; width: 100%">
      <dz-scheduled-runs
        [tasks]="tasks"
        [days]="days"
        [sessions]="sessions"
        [agents]="agents"
        [autoRun]="900"
        (onScheduled)="save($event)"
      />
      <p style="display: grid; gap: 4px; padding: 0 4px">
        @if (saved(); as result) {
          Saved {{ result.blocks }} blocks · {{ result.usage }} minutes booked
        } @else {
          Waiting for the auto-schedule…
        }
      </p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly tasks = TASKS;
  protected readonly days = ["Mon", "Tue", "Wed"];
  protected readonly sessions = ["07:00", "12:00", "17:00"];
  protected readonly agents = AGENTS;
  protected readonly saved = signal<{ blocks: number; usage: number } | null>(null);

  protected save(parts: ScheduledPart[]): void {
    this.saved.set({
      blocks: parts.length,
      usage: parts.reduce((sum, part) => sum + part.usage, 0),
    });
  }
}
