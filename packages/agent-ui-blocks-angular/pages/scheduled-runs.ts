import { ChangeDetectionStrategy, Component } from "@angular/core";
import { ScheduledRuns } from "@danzatsu/agent-ui-blocks-angular/scheduled-runs";
import type { ScheduledTask } from "@danzatsu/agent-ui-blocks-angular/scheduled-runs";

const tasks: ScheduledTask[] = [
  {
    id: "react-19",
    title: "Upgrade to React 19",
    usage: 30,
    agent: "Claude Code",
    detail: "Bump every package and fix the breaking changes across the app",
    logo: "github",
    at: { day: 0, session: 0 },
    stats: [
      { label: "48 files changed", value: "48", glyph: "file" },
      { label: "1 pull request", value: "1", glyph: "pr" },
    ],
  },
  {
    id: "metrics",
    title: "Q4 metrics report",
    usage: 40,
    agent: "Claude Code",
    detail: "Signups, activation and churn with a one-page summary for the board",
    logo: "drive",
    at: { day: 0, session: 1 },
    stats: [
      { label: "6 sheets", value: "6", glyph: "file" },
      { label: "3 comments", value: "3", glyph: "comment" },
    ],
  },
  {
    id: "triage",
    title: "Triage 120 open issues",
    usage: 25,
    agent: "Codex",
    detail: "Label, size and route every issue older than 30 days",
    logo: "linear",
    at: { day: 1, session: 0 },
    stats: [{ label: "120 issues", value: "120", glyph: "issue" }],
  },
  {
    id: "help-search",
    title: "Rebuild help center search",
    usage: 20,
    agent: "Gemini CLI",
    detail: "Index 340 articles and tune ranking on the top 50 queries",
    logo: "notion",
    at: { day: 1, session: 2 },
    stats: [
      { label: "340 articles", value: "340", glyph: "file" },
      { label: "50 queries", value: "50", glyph: "link" },
    ],
  },
  {
    id: "v3",
    title: "Ship the v3.0 release",
    usage: 60,
    agent: "Claude Code",
    detail: "Changelog, migration guide, tags and the npm publish",
    logo: "github",
    at: { day: 2, session: 0 },
    stats: [
      { label: "14 pull requests", value: "14", glyph: "pr" },
      { label: "22 files changed", value: "22", glyph: "file" },
    ],
  },
  {
    id: "oauth",
    title: "Migrate auth to OAuth 2.1",
    usage: 140,
    agent: "Claude Code",
    detail: "Move every login to PKCE and keep the old tokens working",
    logo: "github",
    stats: [
      { label: "63 files changed", value: "63", glyph: "file" },
      { label: "210 tests", value: "210", glyph: "check" },
    ],
  },
  {
    id: "api-docs",
    title: "Public API reference",
    usage: 45,
    agent: "Codex",
    detail: "Every endpoint with a curl and an SDK example",
    logo: "notion",
    stats: [
      { label: "38 pages", value: "38", glyph: "file" },
      { label: "52 endpoints", value: "52", glyph: "link" },
    ],
  },
  {
    id: "flaky",
    title: "Fix the flaky checkout suite",
    usage: 35,
    agent: "Claude Code",
    detail: "Find why 12 tests fail one run in twenty and fix them",
    logo: "github",
    stats: [
      { label: "12 flaky tests", value: "12", glyph: "check" },
      { label: "1 pull request", value: "1", glyph: "pr" },
    ],
  },
  {
    id: "support",
    title: "Support themes for October",
    usage: 25,
    agent: "Gemini CLI",
    detail: "Cluster 480 tickets into themes, with quotes for each",
    logo: "slack",
    stats: [{ label: "480 tickets", value: "480", glyph: "comment" }],
  },
  {
    id: "billing",
    title: "Split billing into a service",
    usage: 90,
    agent: "Claude Code",
    detail: "Move invoices, usage and webhooks out of the monolith",
    logo: "linear",
    stats: [
      { label: "112 files changed", value: "112", glyph: "file" },
      { label: "3 pull requests", value: "3", glyph: "pr" },
    ],
  },
  {
    id: "changelog",
    title: "November changelog",
    usage: 20,
    agent: "Gemini CLI",
    detail: "Everything merged since November 1, grouped for skimmers",
    logo: "notion",
    stats: [{ label: "46 pull requests", value: "46", glyph: "pr" }],
  },
];

@Component({
  selector: "dz-page",
  imports: [ScheduledRuns],
  template: `
    <dz-scheduled-runs
      [tasks]="tasks"
      [days]="days"
      [now]="now"
      note="5-hour sessions"
      [agents]="agents"
      [autoRun]="bare ? false : 1200"
      [loop]="!bare"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly bare =
    typeof location === "undefined"
      ? true
      : new URLSearchParams(location.search).get("bare") === "1";
  protected readonly tasks = tasks;
  protected readonly days = [
    { name: "Tue", date: "27" },
    { name: "Wed", date: "28" },
    { name: "Thu", date: "29" },
  ];
  protected readonly now = { day: 0, session: 1 };
  protected readonly agents = [
    { name: "Claude Code", logo: "claude" },
    { name: "Codex", logo: "openai" },
    { name: "Gemini CLI", logo: "gemini" },
  ];
}
