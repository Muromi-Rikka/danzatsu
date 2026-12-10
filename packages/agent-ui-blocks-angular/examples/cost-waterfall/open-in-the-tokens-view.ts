import { ChangeDetectionStrategy, Component } from "@angular/core";
import { CostWaterfall } from "@danzatsu/agent-ui-blocks-angular/cost-waterfall";
import type { CostStep } from "@danzatsu/agent-ui-blocks-angular/cost-waterfall";

const STEPS: CostStep[] = [
  {
    id: "plan",
    name: "Plan the report",
    kind: "llm",
    status: "done",
    model: "Claude Opus 5.5",
    tokensIn: 4_120,
    tokensOut: 960,
    cost: 0.0447,
    duration: 1_200,
    input: "Compare what LLM APIs cost in 2026",
    output: "1. Research  2. Write  3. Review  4. Save",
  },
  {
    id: "research",
    name: "Researcher",
    kind: "agent",
    status: "done",
    model: "Gemini 3.8 Flash",
    cost: 0.035,
    duration: 3_400,
    input: "Find current API prices and discounts",
    output: "Prices for 14 models, batch and cache discounts",
    children: [
      {
        id: "s1",
        name: "web_search",
        kind: "tool",
        status: "done",
        detail: "API prices 2026",
        tokensIn: 1_200,
        tokensOut: 400,
        cost: 0.01,
        duration: 500,
        input: "LLM API pricing per million tokens 2026",
        output: "10 results – 5 official pricing pages",
      },
      {
        id: "sum",
        name: "Summarize sources",
        kind: "llm",
        status: "done",
        model: "Gemini 3.8 Flash",
        tokensIn: 38_400,
        tokensOut: 1_250,
        cost: 0.018,
        duration: 1_450,
        input: "Nine pricing pages and docs",
        output: "14 models in a table – cache reads cost 10%",
      },
    ],
  },
  {
    id: "write",
    name: "Write the report",
    kind: "llm",
    status: "done",
    model: "Claude Opus 5.5",
    tokensIn: 21_800,
    tokensOut: 5_600,
    cost: 0.251,
    duration: 3_000,
    input: "Write 1,500 words from this research table",
    output: "A typical agent run of 120k tokens costs $0.04–$0.90",
  },
  {
    id: "review",
    name: "Reviewer",
    kind: "agent",
    status: "failed",
    model: "Llama 5 8B",
    cost: 0.012,
    duration: 1_300,
    input: "Check every number and link in the report",
    output: "2 dead links – numbers match the sources",
    children: [
      {
        id: "links",
        name: "check_links",
        kind: "tool",
        status: "failed",
        detail: "31 links",
        tokensIn: 800,
        tokensOut: 200,
        error: "2 of 31 links return 404",
      },
    ],
  },
  {
    id: "fix",
    name: "Apply review",
    kind: "llm",
    status: "done",
    model: "DeepSeek V4",
    tokensIn: 24_500,
    tokensOut: 1_900,
    cost: 0.107,
    duration: 1_100,
    input: "Replace the two dead links",
    output: "2 links replaced – report ready",
  },
  {
    id: "save",
    name: "Save report",
    kind: "tool",
    status: "done",
    detail: "Notion",
    tokensIn: 600,
    tokensOut: 150,
    cost: 0,
    duration: 350,
    input: "Research / LLM pricing 2026",
    output: "Page created – 1,540 words",
  },
];

/** The waterfall opens on the tokens view; the switch still flips it to dollars. */

@Component({
  selector: "dz-example",
  imports: [CostWaterfall],
  template: `
    <dz-cost-waterfall [steps]="steps" task="Report on LLM API prices" defaultMode="tokens" />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly steps = STEPS;
}
