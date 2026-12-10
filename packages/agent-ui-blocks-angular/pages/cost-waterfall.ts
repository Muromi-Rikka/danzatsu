import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  TemplateRef,
  ViewChild,
  afterNextRender,
  computed,
  inject,
  signal,
} from "@angular/core";
import { CostWaterfall } from "@danzatsu/agent-ui-blocks-angular/cost-waterfall";
import type { CostMode, CostStep } from "@danzatsu/agent-ui-blocks-angular/cost-waterfall";
import { ModelMark } from "@danzatsu/agent-ui-blocks-angular/marks";

type Comment = CostStep["kind"];

type IconKey = "claude" | "gemini" | "llama" | "deepseek" | "search" | "globe" | "notion";

interface DemoEntry {
  id: string;
  parent?: string;
  name: string;
  kind: Comment;
  model?: string;
  detail?: string;
  icon: IconKey;
  at: number;
  end: number;
  tin?: number;
  tout?: number;
  price?: number;
  fails?: true;
  input?: string;
  output?: string;
  error?: string;
}

const RATES: Record<string, [number, number]> = {
  "Claude Opus 5.5": [5, 25],
  "DeepSeek V4": [3, 15],
  "Llama 5 8B": [1, 5],
  "GPT-6 Sol": [2.5, 15],
  "Gemini 3.8 Flash": [0.3, 2.5],
};

const DEMO: DemoEntry[] = [
  {
    id: "plan",
    name: "Plan the report",
    kind: "llm",
    model: "Claude Opus 5.5",
    icon: "claude",
    at: 0.2,
    end: 1.4,
    tin: 4_120,
    tout: 960,
    input:
      "Write a report on what LLM APIs cost in 2026 – compare the five big providers, with batch and cache discounts.",
    output:
      "1. Research prices and discounts\n2. Write the report\n3. Review facts and links\n4. Save to Notion",
  },
  {
    id: "research",
    name: "Researcher",
    kind: "agent",
    model: "Gemini 3.8 Flash",
    icon: "gemini",
    at: 1.5,
    end: 4.9,
    input: "Find current API prices and discounts for the five big providers",
    output: "Prices for 14 models, batch and cache discounts – sources attached",
  },
  {
    id: "s1",
    parent: "research",
    name: "web_search",
    kind: "tool",
    detail: "API prices 2026",
    icon: "search",
    at: 1.5,
    end: 2,
    price: 0.01,
    input: '{ "query": "LLM API pricing per million tokens 2026" }',
    output: "10 results – 5 official pricing pages",
  },
  {
    id: "s2",
    parent: "research",
    name: "web_search",
    kind: "tool",
    detail: "cache discounts",
    icon: "search",
    at: 2.05,
    end: 2.5,
    price: 0.01,
    input: '{ "query": "prompt caching batch API discount" }',
    output: "8 results – 4 provider docs",
  },
  {
    id: "read",
    parent: "research",
    name: "fetch_pages",
    kind: "tool",
    detail: "9 pages",
    icon: "globe",
    at: 2.55,
    end: 3.4,
    input: '{ "urls": 9, "max_chars": 20000 }',
    output: "9 pages read – 61,400 characters",
  },
  {
    id: "sum",
    parent: "research",
    name: "Summarize sources",
    kind: "llm",
    model: "Gemini 3.8 Flash",
    icon: "gemini",
    at: 3.45,
    end: 4.9,
    tin: 38_400,
    tout: 1_250,
    input:
      "Nine pricing pages and docs. Pull out price per million input and output tokens, batch and cache discounts.",
    output: "14 models in a table – batch saves 50% everywhere, cache reads cost 10% of input",
  },
  {
    id: "write",
    name: "Write the report",
    kind: "llm",
    model: "Claude Opus 5.5",
    icon: "claude",
    at: 5,
    end: 8,
    tin: 21_800,
    tout: 5_600,
    input:
      "Write a 1,500-word report from this research table. Lead with what a typical agent run costs, then compare providers.",
    output:
      "“A typical agent run of 120k tokens costs between $0.04 and $0.90 – the model you pick matters ten times more than the provider…”",
  },
  {
    id: "review",
    name: "Reviewer",
    kind: "agent",
    model: "Llama 5 8B",
    icon: "llama",
    at: 8.1,
    end: 9.4,
    input: "Check every number and link in the report",
    output: "2 dead links – numbers match the sources",
  },
  {
    id: "facts",
    parent: "review",
    name: "Check facts",
    kind: "llm",
    model: "Llama 5 8B",
    icon: "llama",
    at: 8.1,
    end: 8.9,
    tin: 26_000,
    tout: 700,
    input: "Compare every price in the report against the research table.",
    output: "All 28 numbers match the sources.",
  },
  {
    id: "links",
    parent: "review",
    name: "check_links",
    kind: "tool",
    detail: "31 links",
    icon: "globe",
    at: 8.95,
    end: 9.4,
    fails: true,
    input: '{ "links": 31, "timeout_ms": 5000 }',
    error: "2 of 31 links return 404 – the Gemini and Mistral pricing pages moved",
  },
  {
    id: "fix",
    name: "Apply review",
    kind: "llm",
    model: "DeepSeek V4",
    icon: "deepseek",
    at: 9.5,
    end: 10.6,
    tin: 24_500,
    tout: 1_900,
    input: "Replace the two dead links with the new pricing pages and keep everything else.",
    output: "2 links replaced – report ready",
  },
  {
    id: "save",
    name: "Save report",
    kind: "tool",
    detail: "Notion",
    icon: "notion",
    at: 10.65,
    end: 11,
    input: '{ "page": "Research / LLM pricing 2026" }',
    output: "Page created – 1,540 words",
  },
];

const END = 11.1;
const PERIOD = 17.5;
const SPEED = 2.5;
const SEED = 0.2776;

function stepAt(
  entry: DemoEntry,
  time: number,
  iconFor: (key: IconKey) => TemplateRef<unknown>,
): CostStep {
  const children = DEMO.filter((item) => item.parent === entry.id && time >= item.at);
  const done = time >= entry.end;
  const progress = done ? 1 : Math.max(0, (time - entry.at) / (entry.end - entry.at));
  const out = entry.tout === undefined ? undefined : Math.round(entry.tout * progress);
  const [inRate, outRate] = entry.model ? (RATES[entry.model] ?? [0, 0]) : [0, 0];
  const cost =
    entry.kind === "llm"
      ? ((entry.tin ?? 0) * inRate + (out ?? 0) * outRate) / 1_000_000
      : entry.price !== undefined && done
        ? entry.price
        : undefined;
  return {
    id: entry.id,
    name: entry.name,
    kind: entry.kind,
    status: done ? (entry.fails ? "failed" : "done") : "running",
    model: entry.model,
    detail: entry.detail,
    icon: iconFor(entry.icon),
    tokensIn: entry.tin,
    tokensOut: out,
    cost,
    duration: Math.round((Math.min(time, entry.end) - entry.at) * SPEED * 1_000),
    input: entry.input,
    output: done ? entry.output : undefined,
    error: done ? entry.error : undefined,
    children: children.length ? children.map((child) => stepAt(child, time, iconFor)) : undefined,
  };
}

@Component({
  selector: "dz-page",
  imports: [CostWaterfall, ModelMark],
  template: `
    <div class="cwf-demo" (pointerdown)="stop($event)" (keydown)="stop($event)">
      <dz-cost-waterfall
        [steps]="steps()"
        task="Report on LLM API prices in 2026"
        [status]="time() < END ? 'running' : undefined"
        [mode]="mode()"
        (onModeChange)="mode.set($event)"
        [collapsed]="collapsed()"
        (onCollapsedChange)="collapsed.set($event)"
        [openId]="open()"
        (onOpenChange)="open.set($event.id)"
      />
    </div>

    <ng-template #claude><dz-model-mark vendor="claude" /></ng-template>
    <ng-template #gemini><dz-model-mark vendor="gemini" /></ng-template>
    <ng-template #llama><dz-model-mark vendor="llama" /></ng-template>
    <ng-template #deepseek><dz-model-mark vendor="deepseek" /></ng-template>
    <ng-template #search>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" style="color: #13b3a0">
        <circle cx="11" cy="11" r="6.5" stroke="currentColor" stroke-width="2.2" />
        <path d="M16 16L20 20" stroke="currentColor" stroke-linecap="round" stroke-width="2.2" />
      </svg>
    </ng-template>
    <ng-template #globe>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" style="color: #4fb0fe">
        <circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="2" />
        <path
          d="M3.5 12H20.5M12 3.5C14.2 6 15.3 8.9 15.3 12C15.3 15.1 14.2 18 12 20.5C9.8 18 8.7 15.1 8.7 12C8.7 8.9 9.8 6 12 3.5Z"
          stroke="currentColor"
          stroke-linejoin="round"
          stroke-width="2"
        />
      </svg>
    </ng-template>
    <ng-template #notion>
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        style="color: var(--ui-cwfc-strong, var(--ui-cwf-ink, #000))"
      >
        <path
          d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z"
        />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly END = END;

  @ViewChild("claude", { read: TemplateRef }) protected claude!: TemplateRef<unknown>;
  @ViewChild("gemini", { read: TemplateRef }) protected gemini!: TemplateRef<unknown>;
  @ViewChild("llama", { read: TemplateRef }) protected llama!: TemplateRef<unknown>;
  @ViewChild("deepseek", { read: TemplateRef }) protected deepseek!: TemplateRef<unknown>;
  @ViewChild("search", { read: TemplateRef }) protected search!: TemplateRef<unknown>;
  @ViewChild("globe", { read: TemplateRef }) protected globe!: TemplateRef<unknown>;
  @ViewChild("notion", { read: TemplateRef }) protected notion!: TemplateRef<unknown>;

  protected readonly time = signal(0);
  protected readonly mode = signal<CostMode>("cost");
  protected readonly collapsed = signal<string[]>([]);
  protected readonly open = signal<string | null>(null);

  private readonly destroyRef = inject(DestroyRef);
  private readonly bare =
    typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
  private stopped = false;
  private frame = 0;

  protected readonly steps = computed<CostStep[]>(() => this.stepsAt(this.time()));

  constructor() {
    // Mount empty, then seed the demo frame: the first row is a late arrival and takes delay 0,
    // like the live demo, whose plan step appears after the component has mounted.
    if (this.bare) afterNextRender(() => this.time.set(SEED));
    if (this.bare || typeof requestAnimationFrame !== "function") return;
    const started = performance.now();
    let last = 0;
    let signature = "";
    const loop = (now: number) => {
      this.frame = requestAnimationFrame(loop);
      if (now - last < 32) return;
      last = now;
      const t = ((now - started) / 1_000) % PERIOD;
      this.time.set(t);
      if (this.stopped) return;
      const after = t - END;
      const key = `${t >= 5.4 ? "research" : ""}|${
        after > 0.6 && after < 2.8 ? "write" : ""
      }|${after > 3.2 && after < 5.6 ? "tokens" : "cost"}`;
      if (key === signature) return;
      signature = key;
      this.collapsed.set(t >= 5.4 ? ["research"] : []);
      this.open.set(after > 0.6 && after < 2.8 ? "write" : null);
      this.mode.set(after > 3.2 && after < 5.6 ? "tokens" : "cost");
    };
    this.frame = requestAnimationFrame(loop);
    this.destroyRef.onDestroy(() => cancelAnimationFrame(this.frame));
  }

  protected stop(event: Event): void {
    if (event.isTrusted) this.stopped = true;
  }

  private stepsAt(time: number): CostStep[] {
    return DEMO.filter((entry) => !entry.parent && time >= entry.at).map((entry) =>
      stepAt(entry, time, (key) => this.iconFor(key)),
    );
  }

  private iconFor(key: IconKey): TemplateRef<unknown> {
    const icons: Record<IconKey, TemplateRef<unknown>> = {
      claude: this.claude,
      gemini: this.gemini,
      llama: this.llama,
      deepseek: this.deepseek,
      search: this.search,
      globe: this.globe,
      notion: this.notion,
    };
    return icons[key];
  }
}
