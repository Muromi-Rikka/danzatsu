import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  effect,
  signal,
  viewChild,
} from "@angular/core";
import { DeepResearchProgress } from "@danzatsu/agent-ui-blocks-angular/deep-research-progress";
import type {
  ResearchSection,
  ResearchSource,
} from "@danzatsu/agent-ui-blocks-angular/deep-research-progress";

const BASE: ResearchSource[] = [
  {
    id: "stripe",
    title: "Billing for AI products",
    domain: "stripe.com",
    status: "queued",
    full: true,
    quote: "Most AI companies now combine a platform fee with usage.",
    mark: "a platform fee with usage",
  },
  {
    id: "github",
    title: "Premium requests in Copilot",
    domain: "github.blog",
    status: "queued",
    quote: "Every plan includes a monthly allowance of premium requests.",
    mark: "monthly allowance",
  },
  {
    id: "figma",
    title: "AI credits on every plan",
    domain: "figma.com",
    status: "queued",
    quote: "Seats come with AI credits each month.",
    mark: "AI credits each month",
  },
  {
    id: "notion",
    title: "Notion AI in Business",
    domain: "notion.com",
    status: "queued",
    quote: "AI agents are now part of the Business plan.",
    mark: "part of the Business plan",
  },
];

const TITLES: Record<string, string> = {
  s1: "Pricing models in use",
  s2: "What the big platforms charge",
  s3: "Paying per outcome",
};

function sectionsAt(at: number): ResearchSection[] {
  return Object.entries(TITLES).map(([id, title]) => {
    const own = id === "s1" ? 0 : id === "s2" ? 2 : 3;
    if (at > own)
      return {
        id,
        title,
        status: "done",
        summary: "Three per-seat prices, all with a free tier.",
        words: 96,
        cites: BASE.map((entry) => entry.id),
      };
    if (at === own)
      return {
        id,
        title,
        status: "writing",
        summary: "Comparing platform fees with usage credits…",
        words: 48,
        cites: BASE.slice(0, at).map((entry) => entry.id),
      };
    return { id, title, status: "queued" };
  });
}

@Component({
  selector: "dz-example",
  imports: [DeepResearchProgress],
  template: `
    <div style="width: 680px; max-width: 100%">
      <dz-deep-research-progress
        question="How are SaaS companies pricing AI agents in 2026?"
        [agent]="agent()"
        [sources]="sources()"
        [sections]="sections()"
        [elapsed]="elapsed()"
        [status]="running() ? 'running' : 'stopped'"
        [onStop]="stop"
      />
    </div>
    <ng-template #logo>
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.4" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly at = signal(1);
  protected readonly running = signal(true);
  protected readonly stop = (): void => this.running.set(false);
  private readonly logo = viewChild<TemplateRef<unknown>>("logo");

  protected readonly agent = computed(() => ({
    id: "research",
    name: "Research agent",
    model: "Claude Opus 5.5",
    logo: this.logo(),
  }));
  protected readonly sources = computed(() =>
    BASE.map((entry, index) => ({
      ...entry,
      logo: this.logo(),
      status:
        index < this.at()
          ? ("read" as const)
          : index === this.at()
            ? ("reading" as const)
            : ("queued" as const),
    })),
  );
  protected readonly sections = computed(() => sectionsAt(this.at()));
  protected readonly elapsed = computed(() => 74 + this.at() * 12);

  constructor() {
    effect((onCleanup) => {
      if (!this.running()) return;
      const id = window.setInterval(
        () => this.at.update((value) => (value >= BASE.length ? 0 : value + 1)),
        2600,
      );
      onCleanup(() => window.clearInterval(id));
    });
  }
}
