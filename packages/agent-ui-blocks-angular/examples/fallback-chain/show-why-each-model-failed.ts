import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  viewChild,
} from "@angular/core";
import { FallbackChain } from "@danzatsu/agent-ui-blocks-angular/fallback-chain";
import type { FallbackAttempt } from "@danzatsu/agent-ui-blocks-angular/fallback-chain";

const ATTEMPTS: FallbackAttempt[] = [
  {
    id: "opus",
    model: "Claude Opus 5.5",
    provider: "AWS Bedrock",
    region: "us-east-1",
    status: "failed",
    duration: 1600,
    timeout: 5000,
    cost: 0,
    reason: "Rate limited · 429",
    details: [
      { label: "Code", value: "429 · Too many requests" },
      { label: "Price", value: "$5 / $25 per 1M" },
    ],
  },
  {
    id: "gpt",
    model: "GPT-6 Sol",
    provider: "Azure OpenAI",
    region: "Sweden Central",
    status: "failed",
    duration: 5000,
    timeout: 5000,
    cost: 0.0006,
    reason: "Timed out",
    details: [
      { label: "Tokens", value: "1,284 in · 0 out" },
      { label: "Price", value: "$1.25 / $10 per 1M" },
    ],
  },
  {
    id: "gemini",
    model: "Gemini 3.8 Pro",
    provider: "Google Vertex",
    region: "europe-west4",
    status: "answered",
    duration: 1900,
    timeout: 5000,
    cost: 0.0021,
    note: "412 tokens",
    details: [
      { label: "Tokens", value: "1,284 in · 412 out" },
      { label: "Price", value: "$1.25 / $5 per 1M" },
    ],
  },
  {
    id: "grok",
    model: "Grok 4",
    provider: "xAI",
    region: "us-west",
    status: "skipped",
    timeout: 5000,
    details: [{ label: "Price", value: "$3 / $15 per 1M" }],
  },
  {
    id: "deepseek",
    model: "DeepSeek V4",
    provider: "DeepSeek Cloud",
    region: "us-east-2",
    status: "skipped",
    timeout: 5000,
    details: [{ label: "Price", value: "$0.7 / $2.2 per 1M" }],
  },
  {
    id: "qwen",
    model: "Qwen 4 Max",
    provider: "Alibaba Cloud",
    region: "cn-hangzhou",
    status: "skipped",
    timeout: 5000,
    details: [{ label: "Price", value: "$0.6 / $2 per 1M" }],
  },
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
      />
    </div>
    <ng-template #claude>
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.4" />
        <path d="M7 15c2-4 4-6 5-6s3 2 5 6" fill="none" stroke="currentColor" stroke-width="1.4" />
      </svg>
    </ng-template>
    <ng-template #openai>
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.4" />
        <circle cx="12" cy="12" r="3.5" fill="none" stroke="currentColor" stroke-width="1.4" />
      </svg>
    </ng-template>
    <ng-template #gemini>
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z" fill="currentColor" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly claude = viewChild<TemplateRef<unknown>>("claude");
  private readonly openai = viewChild<TemplateRef<unknown>>("openai");
  private readonly gemini = viewChild<TemplateRef<unknown>>("gemini");

  protected readonly attempts = computed<FallbackAttempt[]>(() =>
    ATTEMPTS.map((attempt) => ({
      ...attempt,
      logo:
        attempt.id === "opus"
          ? this.claude()
          : attempt.id === "gpt"
            ? this.openai()
            : attempt.id === "gemini" || attempt.id === "grok"
              ? this.gemini()
              : undefined,
    })),
  );

  protected readonly request = {
    name: "HubSpot · Ticket #4821",
    text: "Summarize this ticket for the on-call engineer: what broke, who’s affected and what the customer already tried.",
    details: [
      { label: "Input", value: "1,284 tokens" },
      { label: "Order", value: "Cheapest first, 5s each" },
    ],
  };

  protected readonly response = {
    name: "Slack · #support-escalations",
    text: "Checkout fails for EU cards since 14:02 – about 40 merchants affected. Logs point to the new 3-D Secure step.",
    details: [{ label: "Output", value: "412 tokens" }],
  };
}
