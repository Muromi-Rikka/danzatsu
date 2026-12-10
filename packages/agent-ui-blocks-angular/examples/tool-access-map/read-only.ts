import { ChangeDetectionStrategy, Component, TemplateRef, ViewChild } from "@angular/core";
import { ToolAccessMap } from "@danzatsu/agent-ui-blocks-angular/tool-access-map";
import type { MapAgent } from "@danzatsu/agent-ui-blocks-angular/tool-access-map";

const AGENTS: MapAgent[] = [
  {
    id: "research",
    name: "Researcher",
    model: "DeepSeek V4",
    status: "running",
    task: "Compare the pricing of five competitors",
    tools: [
      {
        id: "web",
        name: "Web search",
        description: "Search API",
        calls: [
          {
            id: "r1",
            status: "done",
            input: { query: "linear pricing per seat" },
            output: { results: 8, top: "linear.app/pricing" },
            at: 41_000,
            duration: 880,
          },
          {
            id: "r2",
            status: "done",
            input: { query: "notion plans 2026" },
            output: { results: 6, top: "notion.com/pricing" },
            at: 63_000,
            duration: 920,
          },
        ],
      },
      {
        id: "notion",
        name: "Notion",
        description: "Launch workspace",
        calls: [
          {
            id: "r3",
            status: "done",
            input: { query: "Competitor pricing" },
            output: { pages: ["Pricing teardown", "Q3 win/loss"] },
            at: 88_000,
            duration: 610,
          },
        ],
      },
      {
        id: "db",
        name: "Database",
        description: "Postgres replica",
        calls: [
          {
            id: "r4",
            status: "failed",
            input: { sql: "select plan, count(*) from accounts group by plan" },
            error: "permission denied for table accounts",
            at: 151_000,
            duration: 340,
          },
        ],
      },
    ],
  },
  {
    id: "coder",
    name: "Coder",
    model: "GPT-6 Sol",
    status: "running",
    task: "Build the pricing page and wire up checkout",
    tools: [
      {
        id: "github",
        name: "GitHub",
        description: "acme/web",
        calls: [
          {
            id: "c1",
            status: "done",
            input: { branch: "pricing-page", from: "main" },
            output: { ref: "refs/heads/pricing-page" },
            at: 52_000,
            duration: 450,
          },
          {
            id: "c2",
            status: "done",
            input: { path: "app/pricing/page.tsx", lines: 184 },
            output: { sha: "4b1e09a" },
            at: 140_000,
            duration: 520,
          },
        ],
      },
      {
        id: "terminal",
        name: "Terminal",
        description: "Sandbox shell",
        calls: [
          {
            id: "c3",
            status: "failed",
            input: { cmd: "npm test -- checkout" },
            error: "2 of 14 tests failed – coupon codes aren't applied",
            at: 182_000,
            duration: 21_400,
          },
        ],
      },
    ],
  },
  {
    id: "writer",
    name: "Writer",
    model: "DeepSeek V4",
    status: "waiting",
    task: "Write the copy for the three plans",
    tools: [
      {
        id: "notion",
        name: "Notion",
        description: "Launch workspace",
        calls: [{ id: "w1", status: "waiting", input: { page: "Plan names" }, at: 76_000 }],
      },
      {
        id: "slack",
        name: "Slack",
        description: "#launch, #pricing",
        calls: [
          {
            id: "w2",
            status: "done",
            input: {
              channel: "#launch",
              text: "Formal or friendly plan names? Both drafts are in Notion.",
            },
            output: { ok: true, ts: "1730.4211" },
            at: 133_000,
            duration: 390,
          },
        ],
      },
    ],
  },
];

@Component({
  selector: "dz-example",
  imports: [ToolAccessMap],
  template: `
    <dz-tool-access-map [agents]="agents" />
    <ng-template #researchAvatar>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#D97757" />
      </svg>
    </ng-template>
    <ng-template #coderAvatar>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#10A37F" />
      </svg>
    </ng-template>
    <ng-template #writerAvatar>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#7c3aed" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  @ViewChild("researchAvatar", { read: TemplateRef, static: true })
  private readonly researchAvatar!: TemplateRef<unknown>;
  @ViewChild("coderAvatar", { read: TemplateRef, static: true })
  private readonly coderAvatar!: TemplateRef<unknown>;
  @ViewChild("writerAvatar", { read: TemplateRef, static: true })
  private readonly writerAvatar!: TemplateRef<unknown>;

  protected get agents(): MapAgent[] {
    return AGENTS.map((entry) => ({
      ...entry,
      avatar:
        entry.id === "research"
          ? this.researchAvatar
          : entry.id === "writer"
            ? this.writerAvatar
            : this.coderAvatar,
    }));
  }
}
