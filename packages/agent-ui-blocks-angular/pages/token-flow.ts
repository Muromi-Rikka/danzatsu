import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  effect,
  signal,
  viewChild,
} from "@angular/core";
import { ModelMark } from "@danzatsu/agent-ui-blocks-angular/marks";
import { TokenFlow } from "@danzatsu/agent-ui-blocks-angular/token-flow";
import type {
  TokenLink,
  TokenModel,
  TokenOutcome,
  TokenSource,
} from "@danzatsu/agent-ui-blocks-angular/token-flow";

const githubPath =
  "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12";

const linearPath =
  "M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z";

const notionPath =
  "M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z";

const avatar =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 30'%3E%3Crect width='30' height='30' fill='%23c98f6b'/%3E%3Ccircle cx='15' cy='11.5' r='5.2' fill='%236b5b4d'/%3E%3Cpath d='M4.5 30c0-6.6 4.7-10.4 10.5-10.4S25.5 23.4 25.5 30z' fill='%236b5b4d'/%3E%3C/svg%3E";

const DEMO_SOURCES: TokenSource[] = [
  { id: "system", label: "System prompt", kind: "system" },
  { id: "user", label: "You", kind: "user", avatar },
  { id: "agent", label: "Agent turns", kind: "agent" },
  {
    id: "tools",
    label: "Tool results",
    kind: "tool",
    apps: [
      { name: "GitHub", path: githubPath },
      { name: "Linear", path: linearPath, color: "#5E6AD2" },
      { name: "Notion", path: notionPath },
      { name: "Postgres" },
      { name: "Slack" },
      { name: "Stripe" },
    ],
    total: 9,
  },
  { id: "files", label: "Files", kind: "file", file: "pdf" },
  { id: "memory", label: "Memory", kind: "memory" },
];

const DEMO_MODELS: TokenModel[] = [
  { id: "sonnet", label: "Mistral Large 3", price: 6 },
  { id: "gpt", label: "Kimi K3", price: 5 },
  { id: "flash", label: "Gemini 3.8 Flash", price: 0.6 },
];

const DEMO_OUTCOMES: TokenOutcome[] = [
  { id: "done", label: "Answer delivered", tone: "delivered" },
  { id: "retry", label: "Retried", tone: "retried" },
  { id: "waste", label: "Cancelled", tone: "wasted" },
];

interface DemoLink extends TokenLink {
  from0: number;
  to0: number;
}

const DEMO_LINKS: DemoLink[] = [
  { from: "system", to: "sonnet", tokens: 9_000, from0: 0, to0: 0.08 },
  { from: "system", to: "gpt", tokens: 3_000, from0: 0.1, to0: 0.16 },
  { from: "system", to: "flash", tokens: 2_000, from0: 0.18, to0: 0.22 },
  { from: "user", to: "sonnet", tokens: 4_200, from0: 0, to0: 0.06 },
  { from: "user", to: "gpt", tokens: 1_200, from0: 0.1, to0: 0.14 },
  { from: "user", to: "flash", tokens: 600, from0: 0.18, to0: 0.2 },
  { from: "tools", to: "sonnet", tokens: 104_000, from0: 0.08, to0: 0.9 },
  { from: "tools", to: "gpt", tokens: 46_000, from0: 0.16, to0: 0.75 },
  { from: "tools", to: "flash", tokens: 32_000, from0: 0.22, to0: 0.7 },
  { from: "files", to: "sonnet", tokens: 62_000, from0: 0.05, to0: 0.6 },
  { from: "files", to: "flash", tokens: 34_000, from0: 0.2, to0: 0.55 },
  { from: "agent", to: "sonnet", tokens: 11_000, from0: 0.1, to0: 0.95 },
  { from: "agent", to: "flash", tokens: 4_000, from0: 0.3, to0: 0.7 },
  { from: "memory", to: "sonnet", tokens: 14_000, from0: 0.02, to0: 0.3 },
  { from: "memory", to: "gpt", tokens: 8_000, from0: 0.12, to0: 0.35 },
  { from: "sonnet", to: "done", tokens: 159_000, from0: 0.3, to0: 1 },
  { from: "sonnet", to: "retry", tokens: 33_200, from0: 0.15, to0: 0.55 },
  { from: "sonnet", to: "waste", tokens: 12_000, from0: 0.6, to0: 0.8 },
  { from: "gpt", to: "done", tokens: 31_200, from0: 0.4, to0: 0.95 },
  { from: "gpt", to: "retry", tokens: 18_000, from0: 0.2, to0: 0.6 },
  { from: "gpt", to: "waste", tokens: 9_000, from0: 0.65, to0: 0.85 },
  { from: "flash", to: "done", tokens: 56_600, from0: 0.35, to0: 0.9 },
  { from: "flash", to: "retry", tokens: 6_000, from0: 0.3, to0: 0.5 },
  { from: "flash", to: "waste", tokens: 10_000, from0: 0.7, to0: 0.88 },
];

const STEPS = 22;
const FIRST_DELAY = 700;
const STEP_DELAY = 1_050;
const END_DELAY = 9_000;
const FADE_DELAY = 420;

const interpolated = (progress: number): TokenLink[] =>
  DEMO_LINKS.map((link) => {
    const ratio = Math.min(1, Math.max(0, (progress - link.from0) / (link.to0 - link.from0)));
    const next: TokenLink = {
      from: link.from,
      to: link.to,
      tokens: Math.round(link.tokens * (1 - (1 - ratio) ** 2)),
    };
    if (link.cost !== undefined) next.cost = link.cost;
    return next;
  });

const reducedMotion = (): boolean =>
  typeof window !== "undefined" &&
  (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);

/** The capture is the first storyboard step after the clock has eased in: three grown bands. */
const BARE_LINKS = interpolated(1 / STEPS);

@Component({
  selector: "dz-page",
  imports: [TokenFlow, ModelMark],
  styles: [":host { display: contents; }"],
  template: `
    <ng-template #mistral><dz-model-mark vendor="mistral" /></ng-template>
    <ng-template #kimi><dz-model-mark vendor="kimi" /></ng-template>
    <ng-template #gemini><dz-model-mark vendor="gemini" /></ng-template>
    @if (bare) {
      <dz-token-flow
        title="Answer a refund question"
        [streaming]="true"
        [height]="449"
        [sources]="sources"
        [models]="models()"
        [outcomes]="outcomes"
        [links]="bareLinks"
        [previous]="previous"
      />
    } @else {
      <div
        [attr.data-fading]="fading() ? '' : null"
        (pointerdown)="stop($event)"
        (keydown)="stop($event)"
        (focusin)="onFocusIn($event)"
        (focusout)="onFocusOut($event)"
      >
        <dz-token-flow
          title="Answer a refund question"
          [streaming]="step() < steps"
          [height]="449"
          [sources]="sources"
          [models]="models()"
          [outcomes]="outcomes"
          [links]="links()"
          [previous]="previous"
        />
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  private readonly mistral = viewChild.required<TemplateRef<unknown>>("mistral");
  private readonly kimi = viewChild.required<TemplateRef<unknown>>("kimi");
  private readonly gemini = viewChild.required<TemplateRef<unknown>>("gemini");

  protected readonly bare =
    typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
  protected readonly steps = STEPS;
  protected readonly step = signal(reducedMotion() ? STEPS : 0);
  protected readonly fading = signal(false);
  protected readonly paused = signal(false);
  protected readonly sources = DEMO_SOURCES;
  protected readonly outcomes = DEMO_OUTCOMES;
  protected readonly bareLinks = BARE_LINKS;
  protected readonly previous = { tokens: 381_000, cost: 1.82 };
  private stopped = false;

  protected readonly links = computed(() => interpolated(this.step() / STEPS));

  protected readonly models = computed((): TokenModel[] =>
    DEMO_MODELS.map((model) => ({
      ...model,
      logo: {
        sonnet: this.mistral(),
        gpt: this.kimi(),
        flash: this.gemini(),
      }[model.id] as TemplateRef<void>,
    })),
  );

  constructor() {
    effect((onCleanup) => {
      const value = this.step();
      const isPaused = this.paused();
      if (this.bare || this.stopped || isPaused || reducedMotion()) return;
      let pending = 0;
      const delay = value === 0 ? FIRST_DELAY : value === STEPS ? END_DELAY : STEP_DELAY;
      pending = window.setTimeout(() => {
        if (this.stopped) return;
        if (value < STEPS) {
          this.step.set(value + 1);
          return;
        }
        this.fading.set(true);
        pending = window.setTimeout(() => {
          if (this.stopped) return;
          this.step.set(0);
          this.fading.set(false);
        }, FADE_DELAY);
      }, delay);
      onCleanup(() => window.clearTimeout(pending));
    });
  }

  protected stop(event: Event): void {
    if (event.isTrusted) this.stopped = true;
  }

  protected onFocusIn(event: FocusEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.matches(":focus-visible")) this.paused.set(true);
  }

  protected onFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget;
    const current = event.currentTarget;
    if (!(current instanceof HTMLElement) || !(next instanceof Node) || !current.contains(next)) {
      this.paused.set(false);
    }
  }
}
