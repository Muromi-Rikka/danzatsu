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
  },
  {
    id: "research",
    name: "Researcher",
    kind: "agent",
    status: "done",
    model: "Gemini 3.8 Flash",
    cost: 0.035,
    duration: 3_400,
    children: [
      {
        id: "search",
        name: "web_search",
        kind: "tool",
        status: "done",
        detail: "API prices 2026",
        cost: 0.01,
        duration: 500,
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
  },
  {
    id: "links",
    name: "check_links",
    kind: "tool",
    status: "failed",
    detail: "31 links",
    cost: 0.005,
    duration: 450,
    error: "2 of 31 links return 404",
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
  },
  {
    id: "save",
    name: "Save report",
    kind: "tool",
    status: "done",
    detail: "Notion",
    cost: 0,
    duration: 350,
  },
];

/** Costs can read in any unit – here a thousandth of a dollar becomes one credit. */

@Component({
  selector: "dz-example",
  imports: [CostWaterfall],
  template: `
    <dz-cost-waterfall [steps]="steps" task="Report on LLM API prices" [renderCost]="credits" />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly steps = STEPS;
  protected readonly credits = (amount: number): string => `${Math.round(amount * 1000)} credits`;
}
