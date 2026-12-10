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
import { FallbackChain } from "@danzatsu/agent-ui-blocks-angular/fallback-chain";
import type { FallbackAttempt } from "@danzatsu/agent-ui-blocks-angular/fallback-chain";
import {
  AnthropicLogo,
  GoogleLogo,
  HubspotLogo,
  MicrosoftLogo,
  SlackLogo,
  XaiLogo,
} from "../src/fallback-chain/icons";

interface Control {
  id: string;
  model: string;
  provider: string;
  region: string;
  price: string;
  after: { label: string; value: string }[];
  end?: number;
  ends?: "failed" | "answered";
  spend: number;
  reason?: string;
  note?: string;
}

const CHAIN: Control[] = [
  {
    id: "opus",
    model: "Claude Opus 5.5",
    provider: "AWS Bedrock",
    region: "us-east-1",
    price: "$5 / $25 per 1M",
    after: [{ label: "Code", value: "429 · Too many requests" }],
    end: 1.6,
    ends: "failed",
    spend: 0,
    reason: "Rate limited · 429",
  },
  {
    id: "gpt",
    model: "GPT-6 Sol",
    provider: "Azure OpenAI",
    region: "Sweden Central",
    price: "$1.25 / $10 per 1M",
    after: [{ label: "Tokens", value: "1,284 in · 0 out" }],
    end: 6.6,
    ends: "failed",
    spend: 0.0006,
    reason: "Timed out",
  },
  {
    id: "gemini",
    model: "Gemini 3.8 Pro",
    provider: "Google Vertex",
    region: "europe-west4",
    price: "$1.25 / $5 per 1M",
    after: [{ label: "Tokens", value: "1,284 in · 412 out" }],
    end: 8.5,
    ends: "answered",
    spend: 0.0021,
    note: "412 tokens",
  },
  {
    id: "grok",
    model: "Grok 4",
    provider: "xAI",
    region: "us-west",
    price: "$3 / $15 per 1M",
    after: [],
    spend: 0,
  },
  {
    id: "deepseek",
    model: "DeepSeek V4",
    provider: "DeepSeek Cloud",
    region: "us-east-2",
    price: "$0.7 / $2.2 per 1M",
    after: [],
    spend: 0,
  },
  {
    id: "qwen",
    model: "Qwen 4 Max",
    provider: "Alibaba Cloud",
    region: "cn-hangzhou",
    price: "$0.6 / $2 per 1M",
    after: [],
    spend: 0,
  },
  {
    id: "kimi",
    model: "Kimi K3",
    provider: "Moonshot Cloud",
    region: "ap-southeast",
    price: "$0.9 / $3 per 1M",
    after: [],
    spend: 0,
  },
];

const LEAD = 800;
const LOOP = 13_000;
const TIMEOUT = 5000;

function attemptsAt(
  elapsed: number,
  logo: (id: string) => TemplateRef<unknown> | undefined,
  providerLogo: (id: string) => TemplateRef<unknown> | undefined,
): FallbackAttempt[] {
  const o = (elapsed - LEAD) / 1000;
  let at = 0;
  let mode: "go" | "wait" | "skip" = o < 0 ? "wait" : "go";
  return CHAIN.map((item) => {
    const mark = logo(item.id);
    const base: FallbackAttempt = {
      id: item.id,
      model: item.model,
      provider: item.provider,
      providerLogo: providerLogo(item.id),
      region: item.region,
      logo: mark,
      status: "waiting",
      timeout: TIMEOUT,
      details: [{ label: "Price", value: item.price }],
    };
    if (mode === "skip") return { ...base, status: "skipped" };
    if (mode === "wait") return base;
    const from = at;
    const end = item.end;
    if (end === undefined || o < end) {
      mode = "wait";
      const progress = end === undefined ? 0 : Math.max(0, (o - from) / (end - from));
      return {
        ...base,
        status: "trying",
        startedAt: LEAD + from * 1000,
        cost: item.spend * progress,
      };
    }
    at = end;
    if (item.ends === "answered") mode = "skip";
    return {
      ...base,
      status: item.ends ?? "failed",
      duration: (end - from) * 1000,
      cost: item.spend,
      details: [...item.after, ...(base.details ?? [])],
      note: item.note,
      reason: item.reason,
    };
  });
}

@Component({
  selector: "dz-page",
  imports: [
    AnthropicLogo,
    FallbackChain,
    GoogleLogo,
    HubspotLogo,
    MicrosoftLogo,
    ModelMark,
    SlackLogo,
    XaiLogo,
  ],
  template: `
    <div (pointerdown)="stopped.set(true)" (keydown)="stopped.set(true)">
      <dz-fallback-chain
        [attempts]="attempts()"
        title="Summarize support ticket"
        route="openrouter/auto"
        [request]="request()"
        [response]="response()"
        [now]="elapsed()"
      />
    </div>
    <ng-template #claude><dz-model-mark vendor="claude" [size]="14" /></ng-template>
    <ng-template #openai><dz-model-mark vendor="openai" [size]="14" /></ng-template>
    <ng-template #gemini><dz-model-mark vendor="gemini" [size]="14" /></ng-template>
    <ng-template #grok><dz-model-mark vendor="grok" [size]="14" /></ng-template>
    <ng-template #deepseek><dz-model-mark vendor="deepseek" [size]="14" /></ng-template>
    <ng-template #qwen><dz-model-mark vendor="qwen" [size]="14" /></ng-template>
    <ng-template #kimi><dz-model-mark vendor="kimi" [size]="14" /></ng-template>
    <ng-template #deepseekProvider><dz-model-mark vendor="deepseek" [size]="16" /></ng-template>
    <ng-template #qwenProvider><dz-model-mark vendor="qwen" [size]="16" /></ng-template>
    <ng-template #kimiProvider><dz-model-mark vendor="kimi" [size]="16" /></ng-template>
    <ng-template #anthropic><dz-fbkc-anthropic-logo /></ng-template>
    <ng-template #microsoft><dz-fbkc-microsoft-logo /></ng-template>
    <ng-template #google><dz-fbkc-google-logo /></ng-template>
    <ng-template #xai><dz-fbkc-xai-logo /></ng-template>
    <ng-template #hubspot><dz-fbkc-hubspot-logo /></ng-template>
    <ng-template #slack><dz-fbkc-slack-logo /></ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly elapsed = signal(0);
  protected readonly stopped = signal(false);
  private readonly claude = viewChild<TemplateRef<unknown>>("claude");
  private readonly openai = viewChild<TemplateRef<unknown>>("openai");
  private readonly gemini = viewChild<TemplateRef<unknown>>("gemini");
  private readonly grok = viewChild<TemplateRef<unknown>>("grok");
  private readonly deepseek = viewChild<TemplateRef<unknown>>("deepseek");
  private readonly qwen = viewChild<TemplateRef<unknown>>("qwen");
  private readonly kimi = viewChild<TemplateRef<unknown>>("kimi");
  private readonly deepseekProvider = viewChild<TemplateRef<unknown>>("deepseekProvider");
  private readonly qwenProvider = viewChild<TemplateRef<unknown>>("qwenProvider");
  private readonly kimiProvider = viewChild<TemplateRef<unknown>>("kimiProvider");
  private readonly anthropic = viewChild<TemplateRef<unknown>>("anthropic");
  private readonly microsoft = viewChild<TemplateRef<unknown>>("microsoft");
  private readonly google = viewChild<TemplateRef<unknown>>("google");
  private readonly xai = viewChild<TemplateRef<unknown>>("xai");
  private readonly hubspot = viewChild<TemplateRef<unknown>>("hubspot");
  private readonly slack = viewChild<TemplateRef<unknown>>("slack");

  private markFor(id: string): TemplateRef<unknown> | undefined {
    const marks: Record<string, TemplateRef<unknown> | undefined> = {
      opus: this.claude(),
      gpt: this.openai(),
      gemini: this.gemini(),
      grok: this.grok(),
      deepseek: this.deepseek(),
      qwen: this.qwen(),
      kimi: this.kimi(),
    };
    return marks[id];
  }

  private providerFor(id: string): TemplateRef<unknown> | undefined {
    const providers: Record<string, TemplateRef<unknown> | undefined> = {
      opus: this.anthropic(),
      gpt: this.microsoft(),
      gemini: this.google(),
      grok: this.xai(),
      deepseek: this.deepseekProvider(),
      qwen: this.qwenProvider(),
      kimi: this.kimiProvider(),
    };
    return providers[id];
  }

  protected readonly attempts = computed<FallbackAttempt[]>(() =>
    attemptsAt(
      this.elapsed(),
      (id) => this.markFor(id),
      (id) => this.providerFor(id),
    ),
  );

  protected readonly request = computed(() => ({
    name: "HubSpot · Ticket #4821",
    logo: this.hubspot(),
    text: "Summarize this ticket for the on-call engineer: what broke, who’s affected and what the customer already tried.",
    details: [
      { label: "Input", value: "1,284 tokens" },
      { label: "Order", value: "Cheapest first, 5s each" },
    ],
  }));

  protected readonly response = computed(() => ({
    name: "Slack · #support-escalations",
    logo: this.slack(),
    text: "Checkout fails for EU cards since 14:02 – about 40 merchants affected. The customer cleared caches and retried; the logs point to the new 3-D Secure step.",
    details: [{ label: "Output", value: "412 tokens" }],
  }));

  constructor() {
    effect((onCleanup) => {
      if (this.stopped() || new URLSearchParams(location.search).get("bare") === "1") return;
      const id = window.setInterval(() => {
        this.elapsed.update((value) => (value >= LOOP ? 0 : value + 100));
      }, 100);
      onCleanup(() => window.clearInterval(id));
    });
  }
}
