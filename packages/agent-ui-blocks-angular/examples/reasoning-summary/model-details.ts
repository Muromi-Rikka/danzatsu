import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  input,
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
  {
    id: "s1",
    kind: "analyze",
    label: "Compared the limits across three plans",
    model: "gpt",
    ms: 2200,
  },
  { id: "s2", kind: "code", label: "Wrote a retry with backoff", model: "gpt", ms: 1600 },
  { id: "s3", kind: "test", label: "Ran it against the sandbox", model: "gpt", ms: 2600 },
  { id: "s4", kind: "check", label: "Checked it stays under the limit", model: "gpt", ms: 1100 },
];

@Component({
  selector: "dz-example",
  imports: [ReasoningSummary, Mark],
  styles: [":host { display: contents; }"],
  template: `
    <dz-reasoning-summary [steps]="steps" [models]="models()" />
    <ng-template #gpt><dz-example-mark color="#10A37F" /></ng-template>
    <ng-template #opus><dz-example-mark color="#D97757" /></ng-template>
    <ng-template #kimi><dz-example-mark color="#16161A" /></ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly gpt = viewChild.required<TemplateRef<unknown>>("gpt");
  private readonly opus = viewChild.required<TemplateRef<unknown>>("opus");
  private readonly kimi = viewChild.required<TemplateRef<unknown>>("kimi");
  protected readonly steps = STEPS;
  protected readonly models = computed<ReasonModel[]>(() => [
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
  ]);
}
