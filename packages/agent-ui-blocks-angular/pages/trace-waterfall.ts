import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  TemplateRef,
  computed,
  inject,
  signal,
  viewChild,
} from "@angular/core";
import { ModelMark } from "@danzatsu/agent-ui-blocks-angular/marks";
import { TraceWaterfall } from "@danzatsu/agent-ui-blocks-angular/trace-waterfall";
import type { TraceSpan, TraceSpanKind } from "@danzatsu/agent-ui-blocks-angular/trace-waterfall";

const SPEED = 6;
const LOOP_SECONDS = 17;
const RUN_SECONDS = 13.6;
const SEED_NOW = 1269;
const SEED_SECONDS = SEED_NOW / (1000 * SPEED);
const FRAME_MS = 32;

const at = (seconds: number): number => Math.round(seconds * 1000 * SPEED);

type MarkKey =
  | "claude"
  | "deepseek"
  | "gemini"
  | "openai"
  | "search"
  | "postgres"
  | "globe"
  | "notion"
  | "figma"
  | "github"
  | "stripe"
  | "hubspot"
  | "slack";

interface DemoSpan {
  id: string;
  parent?: string;
  name: string;
  kind: TraceSpanKind;
  detail?: string;
  model?: string;
  icon?: MarkKey;
  at: number;
  end: number;
  tin?: number;
  tout?: number;
  cost?: number;
  input: string;
  output?: string;
  error?: string;
  fails?: boolean;
}

const SPANS: DemoSpan[] = [
  {
    id: "root",
    icon: "claude",
    name: "Orchestrator",
    kind: "agent",
    detail: "Claude Opus 5.5",
    model: "Claude Opus 5.5",
    at: 0,
    end: 13.6,
    input: "Launch the new pricing page by Friday",
    output:
      "Pricing page is live behind a flag – PR #482 open, copy in Notion, plans in HubSpot, #launch told",
  },
  {
    id: "plan",
    icon: "claude",
    parent: "root",
    name: "Plan the launch",
    kind: "llm",
    detail: "Claude Opus 5.5",
    model: "Claude Opus 5.5",
    at: 0.15,
    end: 1.3,
    tin: 3240,
    tout: 880,
    cost: 0.115,
    input: "Split “launch the new pricing page” into research, copy and build",
    output: "3 sub-agents: Researcher, Writer, Coder – Slack and HubSpot at the end",
  },
  {
    id: "research",
    icon: "deepseek",
    parent: "root",
    name: "Researcher",
    kind: "subagent",
    detail: "DeepSeek V4",
    model: "DeepSeek V4",
    at: 1.35,
    end: 6.3,
    input: "Compare the pricing of five competitors",
    output: "Most charge per seat; two have a free tier – summary in Notion",
  },
  {
    id: "s1",
    icon: "search",
    parent: "research",
    name: "web_search",
    kind: "tool",
    detail: "Linear pricing",
    at: 1.5,
    end: 2.4,
    cost: 0.005,
    input: "linear.app pricing per seat 2026",
    output: "8 results – linear.app/pricing first",
  },
  {
    id: "s2",
    icon: "search",
    parent: "research",
    name: "web_search",
    kind: "tool",
    detail: "Notion pricing",
    at: 1.55,
    end: 2.75,
    cost: 0.005,
    input: "notion pricing plans business",
    output: "10 results – notion.com/pricing first",
  },
  {
    id: "db",
    icon: "postgres",
    parent: "research",
    name: "Query plan usage",
    kind: "tool",
    detail: "Postgres",
    at: 1.62,
    end: 2.2,
    input: "select plan, count(*) from workspaces group by plan",
    output: "Free 8,412 · Pro 1,906 · Team 311",
  },
  {
    id: "g2",
    icon: "globe",
    parent: "research",
    name: "Read G2 reviews",
    kind: "tool",
    detail: "120 pages",
    at: 2.5,
    end: 4.6,
    cost: 0.02,
    input: "g2.com reviews that mention price, last 12 months",
    output: "120 reviews read – 38 mention per-seat pricing",
  },
  {
    id: "sum",
    icon: "gemini",
    parent: "research",
    name: "Summarize findings",
    kind: "llm",
    detail: "Gemini 3.8 Flash",
    model: "Gemini 3.8 Flash",
    at: 4.65,
    end: 6.2,
    tin: 41200,
    tout: 1350,
    cost: 0.018,
    input: "5 pricing pages, 120 reviews, our plan usage",
    output: "Per seat wins; keep a free tier; Team at $12 undercuts Linear",
  },
  {
    id: "writer",
    icon: "deepseek",
    parent: "root",
    name: "Writer",
    kind: "subagent",
    detail: "DeepSeek V4",
    model: "DeepSeek V4",
    at: 1.9,
    end: 8.1,
    input: "Write the copy for the three plans",
    output: "Copy for Free, Pro and Team – saved in Notion",
  },
  {
    id: "voice",
    icon: "notion",
    parent: "writer",
    name: "Read brand voice",
    kind: "tool",
    detail: "Notion",
    at: 2,
    end: 2.6,
    input: "Brand / Voice and tone",
    output: "2 pages, 1,840 words",
  },
  {
    id: "frames",
    icon: "figma",
    parent: "writer",
    name: "Read pricing frames",
    kind: "tool",
    detail: "Figma",
    at: 2.05,
    end: 2.9,
    input: "Pricing / Desktop, Pricing / Mobile",
    output: "3 frames – 6 text slots per plan",
  },
  {
    id: "draft",
    icon: "deepseek",
    parent: "writer",
    name: "Draft plan copy",
    kind: "llm",
    detail: "DeepSeek V4",
    model: "DeepSeek V4",
    at: 3,
    end: 6.9,
    tin: 9800,
    tout: 4100,
    cost: 0.091,
    input: "Voice guide, research summary, 3 frames with 6 slots each",
    output: "Free: “Start for free” · Pro: “For growing teams” · Team: “Everything, together”",
  },
  {
    id: "save",
    icon: "notion",
    parent: "writer",
    name: "Save draft",
    kind: "tool",
    detail: "Notion",
    at: 7,
    end: 7.6,
    input: "Launch / Pricing copy v1",
    output: "Page updated – 3 sections",
  },
  {
    id: "coder",
    icon: "openai",
    parent: "root",
    name: "Coder",
    kind: "subagent",
    detail: "GPT-6 Sol",
    model: "GPT-6 Sol",
    at: 2.6,
    end: 12.4,
    input: "Build the page and wire up checkout",
    output: "PR #482 – pricing page, Stripe prices, checkout tests green",
  },
  {
    id: "branch",
    icon: "github",
    parent: "coder",
    name: "Create branch",
    kind: "tool",
    detail: "GitHub",
    at: 2.7,
    end: 3.05,
    input: "feat/pricing-page from main",
    output: "Branch created",
  },
  {
    id: "code",
    icon: "openai",
    parent: "coder",
    name: "Write pricing page",
    kind: "llm",
    detail: "GPT-6 Sol",
    model: "GPT-6 Sol",
    at: 3.1,
    end: 6.4,
    tin: 18400,
    tout: 6200,
    cost: 0.162,
    input: "Figma frames, plan copy, the existing /pricing route",
    output: "pricing/page.tsx, PlanCard.tsx, 3 more files – 412 lines",
  },
  {
    id: "prices",
    icon: "stripe",
    parent: "coder",
    name: "Create prices",
    kind: "tool",
    detail: "Stripe",
    at: 6.5,
    end: 7,
    input: "Pro $8 / seat / month, Team $12 / seat / month",
    output: "2 prices created in test mode",
  },
  {
    id: "tests",
    icon: "github",
    parent: "coder",
    name: "Run checkout tests",
    kind: "tool",
    detail: "GitHub",
    at: 7.1,
    end: 8.5,
    fails: true,
    input: "pnpm test checkout",
    error: "2 of 14 checkout tests fail – coupon codes aren't applied to seat prices",
  },
  {
    id: "fix",
    icon: "openai",
    parent: "coder",
    name: "Fix coupon handling",
    kind: "llm",
    detail: "GPT-6 Sol",
    model: "GPT-6 Sol",
    at: 8.6,
    end: 9.9,
    tin: 12600,
    tout: 1900,
    cost: 0.072,
    input: "The two failing tests and checkout/coupon.ts",
    output: "Apply the coupon per seat, not to the total – 1 file changed",
  },
  {
    id: "retest",
    icon: "github",
    parent: "coder",
    name: "Run checkout tests",
    kind: "tool",
    detail: "retry",
    at: 10,
    end: 11.2,
    input: "pnpm test checkout",
    output: "14 of 14 passed",
  },
  {
    id: "pr",
    icon: "github",
    parent: "coder",
    name: "Open pull request",
    kind: "tool",
    detail: "#482",
    at: 11.3,
    end: 12.2,
    input: "feat/pricing-page → main",
    output: "PR #482 opened, 2 reviewers asked",
  },
  {
    id: "crm",
    icon: "hubspot",
    parent: "root",
    name: "Update plans",
    kind: "tool",
    detail: "HubSpot",
    at: 12.45,
    end: 13,
    input: "Products: Free, Pro, Team",
    output: "3 products updated",
  },
  {
    id: "notify",
    icon: "slack",
    parent: "root",
    name: "Post to #launch",
    kind: "tool",
    detail: "Slack",
    at: 12.5,
    end: 13.3,
    input: "Pricing page is ready for review – PR #482",
    output: "Posted, 3 reactions",
  },
];

function rootSpan(): DemoSpan {
  const root = SPANS[0];
  if (!root) throw new Error("trace-waterfall demo needs a root span");
  return root;
}

const ROOT = rootSpan();

function build(
  seconds: number,
  run: number,
  markFor: (key: MarkKey) => TemplateRef<unknown> | undefined,
): TraceSpan {
  const make = (node: DemoSpan): TraceSpan => {
    const finished = seconds >= node.end;
    const progress = finished ? 1 : Math.max(0, (seconds - node.at) / (node.end - node.at));
    return {
      id: node.id === "root" ? `run-${run}` : node.id,
      name: node.name,
      kind: node.kind,
      detail: node.detail,
      model: node.model,
      icon: node.icon ? markFor(node.icon) : undefined,
      status: finished ? (node.fails ? "failed" : "done") : "running",
      start: at(node.at),
      end: finished ? at(node.end) : undefined,
      tokensIn: node.tin,
      tokensOut: node.tout === undefined ? undefined : Math.round(node.tout * progress),
      cost:
        node.cost === undefined
          ? undefined
          : node.kind === "llm"
            ? node.cost * (0.25 + 0.75 * progress)
            : finished
              ? node.cost
              : undefined,
      input: node.input,
      output: finished ? node.output : undefined,
      error: finished ? node.error : undefined,
      children: SPANS.filter((child) => child.parent === node.id && seconds >= child.at).map(make),
    };
  };
  return make(ROOT);
}

@Component({
  selector: "dz-page",
  imports: [TraceWaterfall, ModelMark],
  template: `
    <div (pointerdown)="stop($event)" (keydown)="stop($event)">
      <dz-trace-waterfall
        [root]="trace()"
        [now]="nowValue()"
        [collapsed]="collapsed()"
        (onCollapsedChange)="onCollapse($event)"
        [openId]="openId()"
        (onOpenChange)="onOpen($event.id)"
      />
    </div>

    <ng-template #claudeMark><dz-model-mark vendor="claude" /></ng-template>
    <ng-template #deepseekMark><dz-model-mark vendor="deepseek" /></ng-template>
    <ng-template #geminiMark><dz-model-mark vendor="gemini" /></ng-template>
    <ng-template #openaiMark><dz-model-mark vendor="openai" /></ng-template>
    <ng-template #notionMark>
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        style="color: var(--ui-trwc-strong, var(--ui-trw-ink, #000))"
      >
        <path
          d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z"
        ></path>
      </svg>
    </ng-template>
    <ng-template #githubMark>
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        style="color: var(--ui-trwc-strong, var(--ui-trw-ink, #181717))"
      >
        <path
          d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"
        ></path>
      </svg>
    </ng-template>
    <ng-template #slackMark>
      <svg viewBox="0 0 49.883 49.877" fill="none" aria-hidden="true">
        <g transform="translate(0 0)">
          <path
            d="M18.3549 10.4784C15.4713 10.4784 13.1157 8.12279 13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V10.4784H18.3549Z"
            fill="#36C5F0"
          ></path>
          <path
            d="M18.3575 13.12C21.2411 13.12 23.5967 15.4756 23.5967 18.3592C23.5967 21.2428 21.2411 23.5984 18.3575 23.5984H5.2392C2.35561 23.5984 0 21.2428 0 18.3592C0 15.4756 2.35561 13.12 5.2392 13.12H18.3575Z"
            fill="#36C5F0"
          ></path>
        </g>
        <g transform="translate(26.28 0)">
          <path
            d="M13.1244 18.3592C13.1244 15.4756 15.48 13.12 18.3636 13.12C21.2472 13.12 23.6028 15.4756 23.6028 18.3592C23.6028 21.2428 21.2472 23.5984 18.3636 23.5984H13.1244V18.3592Z"
            fill="#2EB67D"
          ></path>
          <path
            d="M10.4785 18.3575C10.4785 21.2411 8.12286 23.5967 5.23927 23.5967C2.35568 23.5967 7.4362e-05 21.2411 7.4362e-05 18.3575V5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0C8.12286 0 10.4785 2.35561 10.4785 5.2392V18.3575Z"
            fill="#2EB67D"
          ></path>
        </g>
        <g transform="translate(0 26.28)">
          <path
            d="M10.4784 5.2392C10.4784 8.12279 8.12279 10.4784 5.2392 10.4784C2.35561 10.4784 0 8.12279 0 5.2392C0 2.35561 2.35561 0 5.2392 0H10.4784V5.2392Z"
            fill="#E01E5A"
          ></path>
          <path
            d="M13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V18.3575C23.5941 21.2411 21.2385 23.5967 18.3549 23.5967C15.4713 23.5967 13.1157 21.2411 13.1157 18.3575V5.2392Z"
            fill="#E01E5A"
          ></path>
        </g>
        <g transform="translate(26.28 26.28)">
          <path
            d="M5.23927 13.1157C8.12286 13.1157 10.4785 15.4713 10.4785 18.3549C10.4785 21.2385 8.12286 23.5941 5.23927 23.5941C2.35568 23.5941 7.4362e-05 21.2385 7.4362e-05 18.3549V13.1157H5.23927Z"
            fill="#ECB22E"
          ></path>
          <path
            d="M5.23927 10.4784C2.35568 10.4784 7.4362e-05 8.12279 7.4362e-05 5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0H18.3576C21.2412 0 23.5968 2.35561 23.5968 5.2392C23.5968 8.12279 21.2412 10.4784 18.3576 10.4784H5.23927Z"
            fill="#ECB22E"
          ></path>
        </g>
      </svg>
    </ng-template>
    <ng-template #figmaMark>
      <svg viewBox="0 0 38 57" aria-hidden="true">
        <path d="M19 28.5a9.5 9.5 0 1 1 19 0 9.5 9.5 0 0 1-19 0Z" fill="#1ABCFE"></path>
        <path d="M0 47.5A9.5 9.5 0 0 1 9.5 38H19v9.5a9.5 9.5 0 1 1-19 0Z" fill="#0ACF83"></path>
        <path d="M19 0v19h9.5a9.5 9.5 0 1 0 0-19H19Z" fill="#FF7262"></path>
        <path d="M0 9.5A9.5 9.5 0 0 0 9.5 19H19V0H9.5A9.5 9.5 0 0 0 0 9.5Z" fill="#F24E1E"></path>
        <path
          d="M0 28.5A9.5 9.5 0 0 0 9.5 38H19V19H9.5A9.5 9.5 0 0 0 0 28.5Z"
          fill="#A259FF"
        ></path>
      </svg>
    </ng-template>
    <ng-template #hubspotMark>
      <svg viewBox="0 0 24 24" fill="#FF7A59" aria-hidden="true">
        <path
          d="M18.164 7.93V5.084a2.198 2.198 0 001.267-1.978v-.067A2.2 2.2 0 0017.238.845h-.067a2.2 2.2 0 00-2.193 2.193v.067a2.196 2.196 0 001.252 1.973l.013.006v2.852a6.22 6.22 0 00-2.969 1.31l.012-.01-7.828-6.095A2.497 2.497 0 104.3 4.656l-.012.006 7.697 5.991a6.176 6.176 0 00-1.038 3.446c0 1.343.425 2.588 1.147 3.607l-.013-.02-2.342 2.343a1.968 1.968 0 00-.58-.095h-.002a2.033 2.033 0 102.033 2.033 1.978 1.978 0 00-.1-.595l.005.014 2.317-2.317a6.247 6.247 0 104.782-11.134l-.036-.005zm-.964 9.378a3.206 3.206 0 113.215-3.207v.002a3.206 3.206 0 01-3.207 3.207z"
        ></path>
      </svg>
    </ng-template>
    <ng-template #stripeMark>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect width="24" height="24" rx="6" fill="#635BFF"></rect>
        <path
          fill="#fff"
          transform="translate(5 5) scale(0.5833)"
          d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z"
        ></path>
      </svg>
    </ng-template>
    <ng-template #searchMark>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" style="color: #13b3a0">
        <circle cx="11" cy="11" r="6.5" stroke="currentColor" stroke-width="2.2"></circle>
        <path
          d="M16 16L20 20"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-width="2.2"
        ></path>
      </svg>
    </ng-template>
    <ng-template #postgresMark>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" style="color: #0070d6">
        <ellipse cx="12" cy="6" rx="7.5" ry="3" stroke="currentColor" stroke-width="2"></ellipse>
        <path
          d="M4.5 6V18C4.5 19.66 7.86 21 12 21C16.14 21 19.5 19.66 19.5 18V6"
          stroke="currentColor"
          stroke-width="2"
        ></path>
        <path
          d="M4.5 12C4.5 13.66 7.86 15 12 15C16.14 15 19.5 13.66 19.5 12"
          stroke="currentColor"
          stroke-width="2"
        ></path>
      </svg>
    </ng-template>
    <ng-template #globeMark>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" style="color: #4fb0fe">
        <circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="2"></circle>
        <path
          d="M3.5 12H20.5M12 3.5C14.2 6 15.3 8.9 15.3 12C15.3 15.1 14.2 18 12 20.5C9.8 18 8.7 15.1 8.7 12C8.7 8.9 9.8 6 12 3.5Z"
          stroke="currentColor"
          stroke-linejoin="round"
          stroke-width="2"
        ></path>
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly bare =
    typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";

  protected readonly seconds = signal(this.bare ? SEED_SECONDS : 0);
  protected readonly run = signal(0);
  protected readonly collapsed = signal<readonly string[]>([]);
  protected readonly openId = signal<string | null>(null);

  private readonly destroyRef = inject(DestroyRef);
  private interacted = this.bare;

  private readonly claudeMark = viewChild<TemplateRef<unknown>>("claudeMark");
  private readonly deepseekMark = viewChild<TemplateRef<unknown>>("deepseekMark");
  private readonly geminiMark = viewChild<TemplateRef<unknown>>("geminiMark");
  private readonly openaiMark = viewChild<TemplateRef<unknown>>("openaiMark");
  private readonly searchMark = viewChild<TemplateRef<unknown>>("searchMark");
  private readonly postgresMark = viewChild<TemplateRef<unknown>>("postgresMark");
  private readonly globeMark = viewChild<TemplateRef<unknown>>("globeMark");
  private readonly notionMark = viewChild<TemplateRef<unknown>>("notionMark");
  private readonly figmaMark = viewChild<TemplateRef<unknown>>("figmaMark");
  private readonly githubMark = viewChild<TemplateRef<unknown>>("githubMark");
  private readonly stripeMark = viewChild<TemplateRef<unknown>>("stripeMark");
  private readonly hubspotMark = viewChild<TemplateRef<unknown>>("hubspotMark");
  private readonly slackMark = viewChild<TemplateRef<unknown>>("slackMark");

  private markFor(key: MarkKey): TemplateRef<unknown> | undefined {
    switch (key) {
      case "claude":
        return this.claudeMark();
      case "deepseek":
        return this.deepseekMark();
      case "gemini":
        return this.geminiMark();
      case "openai":
        return this.openaiMark();
      case "search":
        return this.searchMark();
      case "postgres":
        return this.postgresMark();
      case "globe":
        return this.globeMark();
      case "notion":
        return this.notionMark();
      case "figma":
        return this.figmaMark();
      case "github":
        return this.githubMark();
      case "stripe":
        return this.stripeMark();
      case "hubspot":
        return this.hubspotMark();
      case "slack":
        return this.slackMark();
    }
  }

  protected readonly secondsOfRun = computed(() => Math.min(this.seconds(), RUN_SECONDS));
  protected readonly nowValue = computed(() => at(this.secondsOfRun()));
  protected readonly trace = computed(() =>
    build(this.secondsOfRun(), this.run(), (key) => this.markFor(key)),
  );

  constructor() {
    if (this.bare) return;
    const start = performance.now();
    let latest = 0;
    let previous = 0;
    let auto = "";
    let frame = 0;
    const step = (now: number) => {
      frame = requestAnimationFrame(step);
      if (now - latest < FRAME_MS) return;
      latest = now;
      const elapsed = ((now - start) / 1000) % LOOP_SECONDS;
      if (elapsed < previous) this.run.update((value) => value + 1);
      previous = elapsed;
      this.seconds.set(elapsed);
      if (this.interacted) return;
      const next = [...(elapsed >= 6.9 ? ["research"] : []), ...(elapsed >= 8.3 ? ["writer"] : [])];
      if (next.join() !== auto) {
        auto = next.join();
        this.collapsed.set(next);
      }
      this.openId.set(elapsed >= 8.9 && elapsed < 10.9 ? "tests" : null);
    };
    frame = requestAnimationFrame(step);
    this.destroyRef.onDestroy(() => cancelAnimationFrame(frame));
  }

  protected onCollapse(next: readonly string[]): void {
    this.interacted = true;
    this.collapsed.set(next);
  }

  protected onOpen(next: string | null): void {
    this.interacted = true;
    this.openId.set(next);
  }

  protected stop(event: Event): void {
    if (event.isTrusted) this.interacted = true;
  }
}
