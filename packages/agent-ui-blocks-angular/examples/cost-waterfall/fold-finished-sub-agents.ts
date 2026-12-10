import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { CostWaterfall } from "@danzatsu/agent-ui-blocks-angular/cost-waterfall";
import type { CostStep } from "@danzatsu/agent-ui-blocks-angular/cost-waterfall";

const STEPS: CostStep[] = [
  {
    id: "research",
    name: "Researcher",
    kind: "agent",
    status: "done",
    model: "Gemini 3.8 Flash",
    cost: 0.035,
    duration: 3_400,
    input: "Find current API prices and discounts",
    output: "Prices for 14 models",
    children: [
      {
        id: "s1",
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
    id: "review",
    name: "Reviewer",
    kind: "agent",
    status: "done",
    model: "Llama 5 8B",
    cost: 0.012,
    duration: 1_300,
    children: [
      {
        id: "facts",
        name: "Check facts",
        kind: "llm",
        status: "done",
        model: "Llama 5 8B",
        tokensIn: 26_000,
        tokensOut: 700,
        cost: 0.018,
        duration: 800,
      },
      {
        id: "links",
        name: "check_links",
        kind: "tool",
        status: "done",
        detail: "31 links",
        cost: 0.005,
        duration: 450,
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

/** Folded sub-agents close up and their spend rolls into the parent bar. */

@Component({
  selector: "dz-example",
  imports: [CostWaterfall],
  template: `
    <dz-cost-waterfall
      [steps]="steps"
      task="Report on LLM API prices"
      [collapsed]="folded()"
      (onCollapsedChange)="folded.set($event)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly steps = STEPS;
  protected readonly folded = signal<string[]>(["research"]);
}
