import { ChangeDetectionStrategy, Component } from "@angular/core";
import { TraceWaterfall } from "@danzatsu/agent-ui-blocks-angular/trace-waterfall";
import type { TraceSpan, TraceSpanKind } from "@danzatsu/agent-ui-blocks-angular/trace-waterfall";

interface Raw {
  id: string;
  parent?: string;
  name: string;
  kind: TraceSpanKind;
  at: number;
  end: number;
  detail?: string;
  model?: string;
  tokensIn?: number;
  tokensOut?: number;
  cost?: number;
  input: string;
  output: string;
  fails?: boolean;
  error?: string;
}

const RAW: Raw[] = [
  {
    id: "root",
    name: "Orchestrator",
    kind: "agent",
    at: 0,
    end: 13_600,
    model: "Claude Opus 5.5",
    input: "Launch the new pricing page by Friday",
    output: "Pricing page is live behind a flag – PR #482 open",
  },
  {
    id: "plan",
    parent: "root",
    name: "Plan the launch",
    kind: "llm",
    at: 150,
    end: 1_300,
    model: "Claude Opus 5.5",
    tokensIn: 3_240,
    tokensOut: 880,
    cost: 0.115,
    input: "Split the launch into research, copy and build",
    output: "3 sub-agents: Researcher, Writer, Coder",
  },
  {
    id: "sum",
    parent: "root",
    name: "Summarize findings",
    kind: "llm",
    at: 4_650,
    end: 6_200,
    model: "Gemini 3.8 Flash",
    tokensIn: 41_200,
    tokensOut: 1_350,
    cost: 0.018,
    input: "5 pricing pages and 120 reviews",
    output: "Per seat wins; keep a free tier",
  },
  {
    id: "draft",
    parent: "root",
    name: "Draft plan copy",
    kind: "llm",
    at: 3_000,
    end: 6_900,
    model: "DeepSeek V4",
    tokensIn: 9_800,
    tokensOut: 4_100,
    cost: 0.091,
    input: "Voice guide, research summary, 3 frames",
    output: "Free: Start for free · Pro: For growing teams",
  },
  {
    id: "tests",
    parent: "root",
    name: "Run checkout tests",
    kind: "tool",
    at: 7_100,
    end: 8_500,
    detail: "GitHub",
    fails: true,
    input: "pnpm test checkout",
    output: "12 passed, 2 failed",
    error: "2 of 14 checkout tests fail – coupons aren't applied",
  },
  {
    id: "crm",
    parent: "root",
    name: "Update plans",
    kind: "tool",
    at: 12_450,
    end: 13_000,
    detail: "HubSpot",
    input: "Products: Free, Pro, Team",
    output: "3 products updated",
  },
];

function finished(): TraceSpan {
  const make = (node: Raw): TraceSpan => {
    const children = RAW.filter((child) => child.parent === node.id);
    return {
      id: node.id,
      name: node.name,
      kind: node.kind,
      status: node.fails ? "failed" : "done",
      start: node.at,
      end: node.end,
      detail: node.detail,
      model: node.model,
      tokensIn: node.tokensIn,
      tokensOut: node.tokensOut,
      cost: node.cost,
      input: node.input,
      output: node.output,
      error: node.error,
      children: children.length > 0 ? children.map(make) : undefined,
    };
  };
  const root = RAW[0];
  if (root === undefined) throw new Error("trace example needs a root span");
  return make(root);
}

@Component({
  selector: "dz-example",
  imports: [TraceWaterfall],
  template: ` <dz-trace-waterfall [root]="trace" [renderCost]="credits" /> `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly trace = finished();
  protected readonly credits = (amount: number): string => `${Math.round(amount * 1000)} credits`;
}
