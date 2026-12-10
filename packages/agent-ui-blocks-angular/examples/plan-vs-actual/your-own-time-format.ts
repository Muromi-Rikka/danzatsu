import { ChangeDetectionStrategy, Component } from "@angular/core";
import { PlanVsActual } from "@danzatsu/agent-ui-blocks-angular/plan-vs-actual";
import type { PlanStep } from "@danzatsu/agent-ui-blocks-angular/plan-vs-actual";

const STEPS: PlanStep[] = [
  {
    id: "brief",
    title: "Read the brief",
    plan: 20_000,
    planCost: 0.04,
    start: 0,
    end: 16_000,
    cost: 0.03,
  },
  {
    id: "copy",
    title: "Draft the copy",
    plan: 40_000,
    planCost: 0.18,
    deps: ["brief"],
    start: 17_000,
    end: 69_000,
    cost: 0.23,
  },
  {
    id: "layout",
    title: "Build the layout",
    plan: 60_000,
    planCost: 0.32,
    deps: ["brief"],
    start: 17_000,
    end: 102_000,
    cost: 0.47,
  },
  {
    id: "tests",
    title: "Write the tests",
    plan: 30_000,
    planCost: 0.1,
    deps: ["copy"],
    start: 70_000,
    end: 98_000,
    cost: 0.09,
  },
  {
    id: "stripe",
    title: "Wire up Stripe",
    plan: 45_000,
    planCost: 0.16,
    deps: ["layout"],
    start: 103_000,
    end: 141_000,
  },
  {
    id: "run",
    title: "Run tests and fix",
    plan: 35_000,
    planCost: 0.2,
    deps: ["stripe", "tests"],
    start: 142_000,
  },
  {
    id: "pr",
    title: "Open the pull request",
    plan: 15_000,
    planCost: 0.03,
    deps: ["run"],
  },
];

/** Every axis label and span reads in whole minutes instead of seconds. */

@Component({
  selector: "dz-example",
  imports: [PlanVsActual],
  template: `
    <dz-plan-vs-actual
      [steps]="steps"
      [now]="125000"
      task="Ship the pricing page"
      [renderTime]="minutes"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly steps = STEPS;
  protected readonly minutes = (ms: number) => `${Math.round(ms / 60_000)} min`;
}
