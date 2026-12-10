import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  signal,
  viewChild,
} from "@angular/core";
import { TokenFlow } from "@danzatsu/agent-ui-blocks-angular/token-flow";
import type {
  TokenModel,
  TokenOutcome,
  TokenSource,
  TokenUnit,
} from "@danzatsu/agent-ui-blocks-angular/token-flow";

const SOURCES: TokenSource[] = [
  { id: "system", label: "System prompt", kind: "system" },
  { id: "tools", label: "Tool results", kind: "tool" },
  { id: "files", label: "Files", kind: "file", file: "pdf" },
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

const LINKS = [
  { from: "system", to: "sonnet", tokens: 9000 },
  { from: "system", to: "gpt", tokens: 3000 },
  { from: "tools", to: "sonnet", tokens: 104_000 },
  { from: "tools", to: "gpt", tokens: 31_200, cost: 0.19 },
  { from: "files", to: "flash", tokens: 34_000 },
  { from: "sonnet", to: "done", tokens: 159_000 },
  { from: "gpt", to: "done", tokens: 31_200, cost: 0.19 },
  { from: "gpt", to: "waste", tokens: 9000 },
  { from: "flash", to: "done", tokens: 56_600 },
];

@Component({
  selector: "dz-example",
  imports: [TokenFlow],
  styles: [":host { display: contents; }"],
  template: `
    <dz-token-flow
      title="Your own costs"
      [height]="449"
      [unit]="unit()"
      (onUnitChange)="unit.set($event)"
      [sources]="sources"
      [models]="models()"
      [outcomes]="outcomes"
      [links]="links"
      [previous]="previous"
    />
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
  private readonly sonnet = viewChild.required<TemplateRef<unknown>>("sonnet");
  private readonly gpt = viewChild.required<TemplateRef<unknown>>("gpt");
  private readonly flash = viewChild.required<TemplateRef<unknown>>("flash");

  protected readonly unit = signal<TokenUnit>("tokens");
  protected readonly sources = SOURCES;
  protected readonly outcomes = OUTCOMES;
  protected readonly links = LINKS;
  protected readonly previous = { tokens: 212_000, cost: 1.04 };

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
}
