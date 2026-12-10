import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  ViewChild,
  computed,
  effect,
  signal,
} from "@angular/core";
import { FallbackChain } from "@danzatsu/agent-ui-blocks-angular/fallback-chain";
import type { FallbackAttempt } from "@danzatsu/agent-ui-blocks-angular/fallback-chain";

const ENDS = [
  {
    id: "opus",
    model: "Claude Opus 5.5",
    provider: "AWS Bedrock",
    cost: 0,
    reason: "Rate limited · 429",
  },
  { id: "gpt", model: "GPT-6 Sol", provider: "Azure OpenAI", cost: 0.0006, reason: "Timed out" },
  {
    id: "gemini",
    model: "Gemini 3.8 Pro",
    provider: "Google Vertex",
    cost: 0.0021,
    reason: undefined,
  },
  { id: "grok", model: "Grok 4", provider: "xAI", cost: 0, reason: undefined },
];

@Component({
  selector: "dz-example",
  imports: [FallbackChain],
  template: `
    <div style="width: 620px; max-width: 100%">
      <dz-fallback-chain
        title="Summarize support ticket"
        route="openrouter/auto"
        [attempts]="attempts()"
        [request]="request"
        [response]="response"
        [retryable]="true"
        (onRetry)="phase.set(0)"
      />
    </div>
    <ng-template #glyph>
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.4" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly phase = signal(3);
  @ViewChild("glyph", { read: TemplateRef, static: true })
  protected glyph!: TemplateRef<unknown>;

  protected readonly request = {
    name: "HubSpot · Ticket #4821",
    text: "Summarize this ticket for the on-call engineer.",
  };
  protected readonly response = {
    name: "Slack · #support-escalations",
    text: "Checkout fails for EU cards since 14:02 – about 40 merchants affected.",
  };

  protected readonly attempts = computed<FallbackAttempt[]>(() =>
    ENDS.map((entry, index) => {
      const base: FallbackAttempt = {
        id: entry.id,
        model: entry.model,
        provider: entry.provider,
        logo: this.glyph,
        status: "waiting",
        timeout: 5000,
        details: [{ label: "Price", value: "$1.25 – $5 per 1M" }],
      };
      if (index < this.phase()) {
        const answered = index === 2;
        return {
          ...base,
          status: answered ? "answered" : "failed",
          duration: 1200,
          cost: entry.cost,
          reason: entry.reason,
          note: answered ? "412 tokens" : undefined,
        };
      }
      if (index === this.phase() && this.phase() < 3) {
        return { ...base, status: "trying", startedAt: Date.now(), cost: 0 };
      }
      if (this.phase() === 3 && index === 3) return { ...base, status: "skipped" };
      return base;
    }),
  );

  constructor() {
    effect((onCleanup) => {
      if (this.phase() >= 3) return;
      const timer = window.setTimeout(() => this.phase.update((value) => value + 1), 1200);
      onCleanup(() => window.clearTimeout(timer));
    });
  }
}
