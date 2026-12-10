import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  TemplateRef,
  afterNextRender,
  inject,
  signal,
  viewChild,
} from "@angular/core";
import { AgentCrew } from "@danzatsu/agent-ui-blocks-angular/agent-crew";
import type { TeamAgent, TeamRelay, TeamTool } from "@danzatsu/agent-ui-blocks-angular/agent-crew";

const NOW = Date.now();

@Component({
  selector: "dz-example",
  imports: [AgentCrew],
  template: `
    <dz-agent-crew title="Fix the checkout crash" [root]="root()" [relays]="relays()" />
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

  readonly relays = signal<TeamRelay[]>([]);
  private readonly destroyRef = inject(DestroyRef);

  readonly root = (): TeamAgent => {
    const TOOLS: Record<string, TeamTool> = {
      github: { logo: this.github() ?? null, name: "GitHub" },
      notion: { logo: this.notion() ?? null, name: "Notion" },
      linear: { logo: this.linear() ?? null, name: "Linear" },
      vercel: { logo: this.vercel() ?? null, name: "Vercel" },
    };
    const MODEL = this.model() ?? null;
    return {
      id: "lead",
      name: "Lead",
      status: "active",
      activity: "Watching the patch",
      context: 0.29,
      contextLimit: 200_000,
      model: "Claude Opus",
      modelLogo: MODEL,
      tools: [TOOLS.linear!, TOOLS.github!],
      task: "Fix the checkout crash on empty carts, get it reviewed and merged",
      started: NOW - 40_000,
      cost: 0.54,
      children: [
        {
          id: "research",
          name: "Researcher",
          status: "done",
          activity: "Found the cause",
          context: 0.52,
          contextLimit: 200_000,
          model: "Qwen 4 Pro",
          modelLogo: MODEL,
          tools: [TOOLS.linear!, TOOLS.notion!],
          task: "Find where and why empty carts crash the checkout",
          started: NOW - 39_000,
          ended: NOW - 20_000,
          cost: 0.32,
          children: [
            {
              id: "web",
              name: "Web search",
              status: "done",
              activity: "Found 3 matches",
              context: 0.41,
              contextLimit: 64_000,
              model: "GLM-5 Air",
              modelLogo: MODEL,
              task: "Look for known issues with empty payment sessions",
              started: NOW - 38_000,
              ended: NOW - 26_000,
              cost: 0.09,
            },
          ],
        },
        {
          id: "coder",
          name: "Coder",
          status: "active",
          activity: "Opening PR #482",
          context: 0.83,
          contextLimit: 200_000,
          model: "Qwen 4 Pro",
          modelLogo: MODEL,
          tools: [TOOLS.github!, TOOLS.vercel!],
          task: "Guard empty carts in cart.ts, add tests and open a pull request",
          started: NOW - 30_000,
          cost: 0.61,
          children: [
            {
              id: "tests",
              name: "Test runner",
              status: "active",
              activity: "214/214 passing",
              context: 0.74,
              contextLimit: 64_000,
              model: "GLM-5 Air",
              modelLogo: MODEL,
              tools: [TOOLS.github!],
              task: "Run the checkout test suite",
              started: NOW - 18_000,
              cost: 0.14,
            },
          ],
        },
        {
          id: "review",
          name: "Reviewer",
          status: "waiting",
          activity: "Merge PR #482?",
          context: 0.52,
          contextLimit: 200_000,
          model: "Claude Opus",
          modelLogo: MODEL,
          tools: [TOOLS.github!],
          task: "Review PR #482 before it merges",
          started: NOW - 12_000,
          cost: 0.28,
        },
      ],
    };
  };

  constructor() {
    const PINGS: [string, string, string][] = [
      ["lead", "research", "Find where empty carts crash"],
      ["research", "web", "Known empty-session issues?"],
      ["web", "research", "3 matching reports"],
      ["research", "lead", "Root cause: cart.ts:142"],
      ["lead", "coder", "Guard empty carts, add tests"],
      ["coder", "tests", "Run the checkout suite"],
      ["tests", "coder", "214/214 pass"],
      ["coder", "review", "Review PR #482"],
      ["review", "lead", "Approved – ready to merge"],
    ];
    afterNextRender(() => {
      let step = 0;
      const timer = window.setInterval(() => {
        const [from, to, label] = PINGS[step % PINGS.length]!;
        step += 1;
        this.relays.update((list) => [
          ...list.slice(-2),
          { id: `${from}-${to}-${step}`, from, to, label },
        ]);
      }, 1600);
      this.destroyRef.onDestroy(() => window.clearInterval(timer));
    });
  }
}
