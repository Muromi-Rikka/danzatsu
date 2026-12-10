import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  signal,
  viewChild,
} from "@angular/core";
import { AgentCrew } from "@danzatsu/agent-ui-blocks-angular/agent-crew";
import type {
  TeamAgent,
  TeamProject,
  TeamTool,
} from "@danzatsu/agent-ui-blocks-angular/agent-crew";

const NOW = Date.now();

@Component({
  selector: "dz-example",
  imports: [AgentCrew],
  template: `
    <dz-agent-crew
      [root]="root()"
      [projects]="projects"
      [project]="project()"
      (onProjectChange)="project.set($event)"
    />
    <ng-template #model>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4z" fill="currentColor" />
      </svg>
    </ng-template>
    <ng-template #github>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M6 5.5v6a5 5 0 0 0 5 5h7"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
        />
        <circle cx="6" cy="4" r="2" fill="currentColor" />
        <circle cx="18" cy="18" r="2" fill="currentColor" />
        <circle cx="6" cy="13" r="2" fill="currentColor" />
      </svg>
    </ng-template>
    <ng-template #notion>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect
          x="3.5"
          y="3.5"
          width="17"
          height="17"
          rx="2.5"
          stroke="currentColor"
          stroke-width="2"
        />
        <path d="M8 17V8l7 9V8" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
      </svg>
    </ng-template>
    <ng-template #linear>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4 15 15 4M8 19 19 8M4 9l11 11" stroke="currentColor" stroke-width="2" />
      </svg>
    </ng-template>
    <ng-template #vercel>
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 4l9 16H3z" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [":host { display: block; width: 100%; }"],
})
export default class Example {
  readonly model = viewChild<TemplateRef<void>>("model");
  readonly github = viewChild<TemplateRef<void>>("github");
  readonly notion = viewChild<TemplateRef<void>>("notion");
  readonly linear = viewChild<TemplateRef<void>>("linear");
  readonly vercel = viewChild<TemplateRef<void>>("vercel");

  readonly project = signal("checkout");
  readonly projects: TeamProject[] = [
    { id: "checkout", name: "Fix the checkout crash", working: 3 },
    { id: "launch", name: "Write the launch post", attention: 1 },
    { id: "migrate", name: "Migrate to Postgres 17", working: 2 },
  ];

  readonly root = computed(() => this.teams()[this.project()]!);

  private teams(): Record<string, TeamAgent> {
    const TOOLS: Record<string, TeamTool> = {
      github: { logo: this.github() ?? null, name: "GitHub" },
      notion: { logo: this.notion() ?? null, name: "Notion" },
      linear: { logo: this.linear() ?? null, name: "Linear" },
      vercel: { logo: this.vercel() ?? null, name: "Vercel" },
    };
    const MODEL = this.model() ?? null;
    const agent = (
      id: string,
      name: string,
      status: TeamAgent["status"],
      activity: string,
      context: number,
      limit: number,
      model: string,
      tools: TeamTool[],
      task: string,
      started: number,
      ended: number | undefined,
      cost: number,
    ): TeamAgent => ({
      id,
      name,
      status,
      activity,
      context,
      contextLimit: limit,
      model,
      modelLogo: MODEL,
      tools,
      task,
      started,
      ended,
      cost,
    });
    return {
      checkout: {
        id: "lead",
        name: "Lead",
        status: "active",
        activity: "Merging PR #482",
        context: 0.33,
        contextLimit: 200_000,
        model: "Claude Opus",
        modelLogo: MODEL,
        tools: [TOOLS.linear!, TOOLS.github!],
        task: "Fix the checkout crash on empty carts, get it reviewed and merged",
        started: NOW - 420_000,
        cost: 0.54,
        children: [
          agent(
            "research",
            "Researcher",
            "done",
            "Found the cause",
            0.52,
            200_000,
            "Qwen 4 Pro",
            [TOOLS.linear!, TOOLS.notion!],
            "Find where and why empty carts crash the checkout",
            NOW - 390_000,
            NOW - 240_000,
            0.32,
          ),
          agent(
            "coder",
            "Coder",
            "done",
            "Opened PR #482",
            0.86,
            200_000,
            "Qwen 4 Pro",
            [TOOLS.github!, TOOLS.vercel!],
            "Guard empty carts in cart.ts, add tests and open a pull request",
            NOW - 300_000,
            NOW - 30_000,
            0.61,
          ),
          agent(
            "review",
            "Reviewer",
            "waiting",
            "Merge PR #482?",
            0.52,
            200_000,
            "Claude Opus",
            [TOOLS.github!],
            "Review PR #482 before it merges",
            NOW - 80_000,
            undefined,
            0.28,
          ),
        ],
      },
      launch: {
        id: "lead",
        name: "Editor",
        status: "waiting",
        activity: "Publish the post?",
        context: 0.31,
        contextLimit: 200_000,
        model: "Claude Opus",
        modelLogo: MODEL,
        tools: [TOOLS.notion!, TOOLS.linear!],
        task: "Get the 2.4 launch post written, checked and ready to publish",
        started: NOW - 300_000,
        cost: 0.41,
        children: [
          agent(
            "sources",
            "Researcher",
            "done",
            "Listed 6 features",
            0.48,
            200_000,
            "Qwen 4 Pro",
            [TOOLS.linear!, TOOLS.github!],
            "Collect what changed in 2.4 from the changelog and tickets",
            NOW - 290_000,
            NOW - 210_000,
            0.22,
          ),
          agent(
            "writer",
            "Writer",
            "done",
            "Draft ready",
            0.64,
            200_000,
            "Qwen 4 Pro",
            [TOOLS.notion!],
            "Draft the post – 800 words, friendly, with three examples",
            NOW - 200_000,
            NOW - 40_000,
            0.28,
          ),
          agent(
            "seo",
            "SEO",
            "done",
            "Title ready",
            0.31,
            32_000,
            "GLM-5 Air",
            [TOOLS.notion!],
            "Title, description and links for search",
            NOW - 160_000,
            NOW - 90_000,
            0.08,
          ),
        ],
      },
      migrate: {
        id: "lead",
        name: "Lead",
        status: "waiting",
        activity: "Switch production now?",
        context: 0.27,
        contextLimit: 200_000,
        model: "Claude Opus",
        modelLogo: MODEL,
        tools: [TOOLS.github!, TOOLS.vercel!],
        task: "Move the production database to Postgres 17 without downtime",
        started: NOW - 400_000,
        cost: 0.58,
        children: [
          agent(
            "plan",
            "Planner",
            "done",
            "Plan with 7 steps",
            0.38,
            200_000,
            "Qwen 4 Pro",
            [TOOLS.linear!],
            "Plan the migration steps and the rollback",
            NOW - 390_000,
            NOW - 300_000,
            0.19,
          ),
          agent(
            "migrator",
            "Migrator",
            "done",
            "Copy migrated",
            0.7,
            200_000,
            "Qwen 4 Pro",
            [TOOLS.github!, TOOLS.vercel!],
            "Run the migration on a copy, then on production",
            NOW - 280_000,
            NOW - 60_000,
            0.45,
          ),
          agent(
            "monitor",
            "Monitor",
            "active",
            "p95 at 91ms",
            0.2,
            64_000,
            "GLM-5 Air",
            [TOOLS.vercel!],
            "Watch errors and latency during the switch",
            NOW - 200_000,
            undefined,
            0.07,
          ),
        ],
      },
    };
  }
}
