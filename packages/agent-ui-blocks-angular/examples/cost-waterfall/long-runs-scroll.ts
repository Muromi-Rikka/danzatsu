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
    id: "search",
    name: "web_search",
    kind: "tool",
    status: "done",
    detail: "API prices 2026",
    cost: 0.01,
    duration: 500,
  },
  {
    id: "fetch",
    name: "fetch_pages",
    kind: "tool",
    status: "done",
    detail: "9 pages",
    cost: 0.02,
    duration: 850,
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
    id: "images",
    name: "Generate charts",
    kind: "tool",
    status: "done",
    detail: "4 charts",
    cost: 0.08,
    duration: 1_900,
  },
  {
    id: "tables",
    name: "Format tables",
    kind: "llm",
    status: "done",
    model: "Llama 5 8B",
    tokensIn: 12_400,
    tokensOut: 3_200,
    cost: 0.029,
    duration: 900,
  },
  {
    id: "proof",
    name: "Proof the copy",
    kind: "llm",
    status: "done",
    model: "DeepSeek V4",
    tokensIn: 16_200,
    tokensOut: 2_100,
    cost: 0.08,
    duration: 700,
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

/** Past 480px the rows scroll while the totals, the switch and the heads stay. */

@Component({
  selector: "dz-example",
  imports: [CostWaterfall],
  template: `
    <dz-cost-waterfall [steps]="steps" task="Weekly research digest" [maxHeight]="480" />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly steps = STEPS;
}
