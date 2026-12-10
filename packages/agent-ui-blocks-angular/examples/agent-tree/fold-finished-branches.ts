import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { AgentTree } from "@danzatsu/agent-ui-blocks-angular/agent-tree";
import type { TreeAgent } from "@danzatsu/agent-ui-blocks-angular/agent-tree";

const NOW = Date.now();
const MINUTE = 60_000;

const RUN: TreeAgent = {
  id: "lead",
  name: "Orchestrator",
  model: "Claude Opus 5.5",
  task: "Launch the new pricing page by Friday",
  status: "done",
  cost: 0.12,
  started: NOW - 44 * MINUTE,
  ended: NOW - 31 * MINUTE,
  children: [
    {
      id: "research",
      name: "Researcher",
      model: "DeepSeek V4",
      task: "Compare the pricing of five competitors",
      status: "done",
      cost: 0.021,
      started: NOW - 43 * MINUTE,
      ended: NOW - 37 * MINUTE,
      children: [
        {
          id: "scrape",
          name: "Scraper",
          model: "Gemini 3.8 Flash",
          task: "Read the pricing pages of Linear, Notion and three more",
          status: "done",
          cost: 0.004,
          started: NOW - 42 * MINUTE,
          ended: NOW - 38 * MINUTE,
        },
        {
          id: "reviews",
          name: "Analyst",
          model: "DeepSeek V4",
          task: "Summarize 120 G2 reviews that mention price",
          status: "done",
          cost: 0.009,
          started: NOW - 41 * MINUTE,
          ended: NOW - 36 * MINUTE,
        },
      ],
    },
    {
      id: "build",
      name: "Coder",
      model: "GPT-6 Sol",
      task: "Build the page and wire up checkout",
      status: "done",
      cost: 0.058,
      started: NOW - 42 * MINUTE,
      ended: NOW - 31 * MINUTE,
      children: [
        {
          id: "tests",
          name: "Tester",
          model: "Qwen 4 Flash",
          task: "Write and run the checkout tests",
          status: "failed",
          cost: 0.012,
          started: NOW - 40 * MINUTE,
          ended: NOW - 35 * MINUTE,
          error: "2 of 14 checkout tests fail – coupon codes aren't applied",
        },
        {
          id: "retry",
          name: "Tester",
          model: "Qwen 4 Flash",
          task: "Fix the coupon test and run all again",
          status: "done",
          cost: 0.016,
          started: NOW - 34 * MINUTE,
          ended: NOW - 32 * MINUTE,
        },
      ],
    },
    {
      id: "copy",
      name: "Writer",
      model: "DeepSeek V4",
      task: "Write the copy for the three plans",
      status: "done",
      cost: 0.034,
      started: NOW - 43 * MINUTE,
      ended: NOW - 33 * MINUTE,
    },
  ],
};

@Component({
  selector: "dz-example",
  imports: [AgentTree],
  template: `
    <dz-agent-tree
      title="Pricing launch"
      [root]="run"
      [collapsed]="folded()"
      (onCollapsedChange)="folded.set($event)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly run = RUN;
  protected readonly folded = signal<string[]>(["research"]);
}
