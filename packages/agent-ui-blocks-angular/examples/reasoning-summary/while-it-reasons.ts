import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  effect,
  input,
  signal,
  viewChild,
} from "@angular/core";
import { ReasoningSummary } from "@danzatsu/agent-ui-blocks-angular/reasoning-summary";
import type { ReasonModel, ReasonStep } from "@danzatsu/agent-ui-blocks-angular/reasoning-summary";

@Component({
  selector: "dz-example-mark",
  styles: [":host { display: contents; }"],
  template: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="8" [attr.fill]="color()" />
  </svg>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Mark {
  readonly color = input.required<string>();
}

const STEPS: ReasonStep[] = [
  { id: "s1", kind: "search", label: "Searched the docs for rate limits", model: "opus", ms: 1800 },
  {
    id: "s2",
    kind: "search",
    label: "Searched GitHub issues for 429 errors",
    model: "qwen",
    ms: 1500,
  },
  {
    id: "s3",
    kind: "analyze",
    label: "Compared the limits across three plans",
    model: "kimi",
    ms: 2200,
  },
  { id: "s4", kind: "code", label: "Wrote a retry with backoff", model: "gpt", ms: 1600 },
  { id: "s5", kind: "test", label: "Ran it against the sandbox", model: "gpt", ms: 2600 },
  { id: "s6", kind: "test", label: "Checked it stays under the limit", model: "gpt", ms: 1100 },
];

@Component({
  selector: "dz-example",
  imports: [ReasoningSummary, Mark],
  styles: [":host { display: contents; }"],
  template: `
    <dz-reasoning-summary
      [steps]="shown()"
      [models]="models()"
      [running]="true"
      [estimate]="11_000"
    />
    <ng-template #opus><dz-example-mark color="#D97757" /></ng-template>
    <ng-template #qwen><dz-example-mark color="#623AE7" /></ng-template>
    <ng-template #kimi><dz-example-mark color="#16161A" /></ng-template>
    <ng-template #gpt><dz-example-mark color="#10A37F" /></ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly opus = viewChild.required<TemplateRef<unknown>>("opus");
  private readonly qwen = viewChild.required<TemplateRef<unknown>>("qwen");
  private readonly kimi = viewChild.required<TemplateRef<unknown>>("kimi");
  private readonly gpt = viewChild.required<TemplateRef<unknown>>("gpt");
  private readonly visible = signal(2);

  protected readonly models = computed<ReasonModel[]>(() => [
    {
      id: "opus",
      name: "Claude Opus 5.5",
      logo: this.opus(),
      effort: "medium",
      role: "Researching",
      provider: "Anthropic",
      tokens: { input: 18_400, output: 2100 },
      cost: 0.06,
      note: "Picked for long docs and issue threads",
    },
    {
      id: "qwen",
      name: "Qwen 4 Max",
      logo: this.qwen(),
      effort: "medium",
      role: "Researching",
      provider: "Alibaba Cloud",
      tokens: { input: 12_800, output: 1_600 },
      cost: 0.04,
      note: "Reads the issue threads in Chinese and English",
    },
    {
      id: "kimi",
      name: "Kimi K3",
      logo: this.kimi(),
      effort: "high",
      role: "Analyzing",
      provider: "Moonshot",
      tokens: { input: 9_600, output: 1_200 },
      cost: 0.03,
      note: "Picked for comparing numbers across sources",
    },
    {
      id: "gpt",
      name: "GPT-5.5",
      logo: this.gpt(),
      effort: "max",
      role: "Solving",
      provider: "OpenAI",
      tokens: { input: 24_100, output: 3900 },
      cost: 0.09,
      note: "Picked for writing and running code",
    },
  ]);

  protected readonly shown = computed<ReasonStep[]>(() => {
    const count = this.visible();
    return STEPS.slice(0, count).map((step, index) => {
      const next: ReasonStep = { id: step.id, kind: step.kind, label: step.label };
      if (step.model !== undefined) next.model = step.model;
      if (index === count - 1) next.running = true;
      else if (step.ms !== undefined) next.ms = step.ms;
      return next;
    });
  });

  constructor() {
    effect((onCleanup) => {
      const timer = window.setInterval(
        () => this.visible.update((value) => (value >= STEPS.length ? 2 : value + 1)),
        2400,
      );
      onCleanup(() => window.clearInterval(timer));
    });
  }
}
