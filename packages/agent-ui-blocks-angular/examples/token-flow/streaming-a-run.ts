import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  effect,
  signal,
  viewChild,
} from "@angular/core";
import { TokenFlow } from "@danzatsu/agent-ui-blocks-angular/token-flow";
import type {
  TokenLink,
  TokenModel,
  TokenOutcome,
  TokenSource,
} from "@danzatsu/agent-ui-blocks-angular/token-flow";

const AVATAR =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 30'%3E%3Crect width='30' height='30' fill='%23c98f6b'/%3E%3Ccircle cx='15' cy='11.5' r='5.2' fill='%236b5b4d'/%3E%3Cpath d='M4.5 30c0-6.6 4.7-10.4 10.5-10.4S25.5 23.4 25.5 30z' fill='%236b5b4d'/%3E%3C/svg%3E";

const TOOL_APPS = [
  { name: "GitHub", ref: "github" },
  { name: "Linear", ref: "linear" },
  { name: "Notion", ref: "notion" },
];

const SOURCES: TokenSource[] = [
  { id: "system", label: "System prompt", kind: "system" },
  { id: "user", label: "You", kind: "user", avatar: AVATAR },
  { id: "agent", label: "Agent turns", kind: "agent" },
  { id: "tools", label: "Tool results", kind: "tool", total: 9 },
  { id: "files", label: "Files", kind: "file", file: "pdf" },
  { id: "memory", label: "Memory", kind: "memory" },
];

const MODELS: TokenModel[] = [
  { id: "sonnet", label: "Mistral Large 3", price: 6 },
  { id: "gpt", label: "Kimi K3", price: 5 },
  { id: "flash", label: "Gemini 3.8 Flash", price: 0.6 },
];

const OUTCOMES: TokenOutcome[] = [
  { id: "done", label: "Answer delivered", tone: "delivered" },
  { id: "retry", label: "Retried", tone: "retried" },
  { id: "waste", label: "Cancelled", tone: "wasted" },
];

interface DemoLink extends TokenLink {
  from0: number;
  to0: number;
}

const LINKS: DemoLink[] = [
  { from: "system", to: "sonnet", tokens: 9000, from0: 0, to0: 0.08 },
  { from: "system", to: "gpt", tokens: 3000, from0: 0.1, to0: 0.16 },
  { from: "system", to: "flash", tokens: 2000, from0: 0.18, to0: 0.22 },
  { from: "user", to: "sonnet", tokens: 4200, from0: 0, to0: 0.06 },
  { from: "user", to: "gpt", tokens: 1200, from0: 0.1, to0: 0.14 },
  { from: "user", to: "flash", tokens: 600, from0: 0.18, to0: 0.2 },
  { from: "tools", to: "sonnet", tokens: 104_000, from0: 0.08, to0: 0.9 },
  { from: "tools", to: "gpt", tokens: 46_000, from0: 0.16, to0: 0.75 },
  { from: "tools", to: "flash", tokens: 32_000, from0: 0.22, to0: 0.7 },
  { from: "files", to: "sonnet", tokens: 62_000, from0: 0.05, to0: 0.6 },
  { from: "files", to: "flash", tokens: 34_000, from0: 0.2, to0: 0.55 },
  { from: "agent", to: "sonnet", tokens: 11_000, from0: 0.1, to0: 0.95 },
  { from: "agent", to: "flash", tokens: 4000, from0: 0.3, to0: 0.7 },
  { from: "memory", to: "sonnet", tokens: 14_000, from0: 0.02, to0: 0.3 },
  { from: "memory", to: "gpt", tokens: 8000, from0: 0.12, to0: 0.35 },
  { from: "sonnet", to: "done", tokens: 159_000, from0: 0.3, to0: 1 },
  { from: "sonnet", to: "retry", tokens: 33_200, from0: 0.15, to0: 0.55 },
  { from: "sonnet", to: "waste", tokens: 12_000, from0: 0.6, to0: 0.8 },
  { from: "gpt", to: "done", tokens: 31_200, from0: 0.4, to0: 0.95 },
  { from: "gpt", to: "retry", tokens: 18_000, from0: 0.2, to0: 0.6 },
  { from: "gpt", to: "waste", tokens: 9000, from0: 0.65, to0: 0.85 },
  { from: "flash", to: "done", tokens: 56_600, from0: 0.35, to0: 0.9 },
  { from: "flash", to: "retry", tokens: 6000, from0: 0.3, to0: 0.5 },
  { from: "flash", to: "waste", tokens: 10_000, from0: 0.7, to0: 0.88 },
];

const STEPS = 22;

const interpolated = (progress: number): TokenLink[] =>
  LINKS.map((link) => {
    const ratio = Math.min(1, Math.max(0, (progress - link.from0) / (link.to0 - link.from0)));
    return {
      from: link.from,
      to: link.to,
      tokens: Math.round(link.tokens * (1 - (1 - ratio) ** 2)),
    };
  });

@Component({
  selector: "dz-example",
  imports: [TokenFlow],
  styles: [":host { display: contents; }"],
  template: `
    <dz-token-flow
      title="Answer a refund question"
      [streaming]="step() < steps"
      [height]="449"
      [sources]="sources()"
      [models]="models()"
      [outcomes]="outcomes"
      [links]="links()"
      [previous]="previous"
    />
    <ng-template #github>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8" fill="#24292f" />
      </svg>
    </ng-template>
    <ng-template #linear>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8" fill="#5E6AD2" />
      </svg>
    </ng-template>
    <ng-template #notion>
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="#111" /></svg>
    </ng-template>
    <ng-template #sonnet>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8" fill="#D97757" />
      </svg>
    </ng-template>
    <ng-template #gpt>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8" fill="#10A37F" />
      </svg>
    </ng-template>
    <ng-template #flash>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8" fill="#4285F4" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly github = viewChild.required<TemplateRef<unknown>>("github");
  private readonly linear = viewChild.required<TemplateRef<unknown>>("linear");
  private readonly notion = viewChild.required<TemplateRef<unknown>>("notion");
  private readonly sonnet = viewChild.required<TemplateRef<unknown>>("sonnet");
  private readonly gpt = viewChild.required<TemplateRef<unknown>>("gpt");
  private readonly flash = viewChild.required<TemplateRef<unknown>>("flash");

  protected readonly steps = STEPS;
  protected readonly step = signal(0);
  protected readonly outcomes = OUTCOMES;
  protected readonly previous = { tokens: 381_000, cost: 1.82 };
  protected readonly links = computed(() => interpolated(this.step() / STEPS));

  protected readonly sources = computed((): TokenSource[] =>
    SOURCES.map((source) =>
      source.id === "tools"
        ? {
            ...source,
            apps: TOOL_APPS.map((app) => ({
              name: app.name,
              icon: {
                github: this.github(),
                linear: this.linear(),
                notion: this.notion(),
              }[app.ref] as TemplateRef<void>,
            })),
          }
        : source,
    ),
  );

  protected readonly models = computed((): TokenModel[] =>
    MODELS.map((model) => ({
      ...model,
      logo: {
        sonnet: this.sonnet(),
        gpt: this.gpt(),
        flash: this.flash(),
      }[model.id] as TemplateRef<void>,
    })),
  );

  constructor() {
    effect((onCleanup) => {
      const value = this.step();
      const delay = value === 0 ? 700 : value >= STEPS ? 4200 : 700;
      const timer = window.setTimeout(
        () => this.step.update((current) => (current >= STEPS ? 0 : current + 1)),
        delay,
      );
      onCleanup(() => window.clearTimeout(timer));
    });
  }
}
