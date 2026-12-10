import { Component, signal } from "@angular/core";
import { AgentFleet } from "@danzatsu/agent-ui-blocks-angular/agent-fleet";
import type { PoolAgent } from "@danzatsu/agent-ui-blocks-angular/agent-fleet";

const NOW = Date.now();
const MINUTE = 60_000;

const POOL: PoolAgent[] = [
  {
    id: "launch",
    name: "Launch lead",
    model: "Claude Opus 5.5",
    avatar: "claude",
    tools: ["slack", "notion", "github"],
    task: "Launch the new pricing page by Friday",
    status: "running",
    cost: 0.42,
    started: NOW - 14 * MINUTE,
    steps: [
      { title: "Read the brief from Notion", tool: "notion", status: "done", took: 8_000 },
      { title: "Split the work across four agents", tool: "slack", status: "done", took: 5_000 },
      { title: "Watch the build and the copy", tool: "github", status: "running" },
    ],
    children: [
      {
        id: "copy",
        name: "Writer",
        model: "DeepSeek V4",
        avatar: "deepseek",
        tools: ["notion", "figma"],
        task: "Write the copy for the three plans",
        status: "waiting",
        cost: 0.18,
        started: NOW - 12 * MINUTE,
        ask: "Formal or friendly plan names? The friendly drafts are in Notion – approve to go with those.",
        steps: [
          {
            title: "Draft names and taglines for the plans",
            tool: "notion",
            status: "done",
            took: 142_000,
          },
          {
            title: "Fit the copy into the Figma layout",
            tool: "figma",
            status: "done",
            took: 205_000,
          },
          { title: "Ask: formal or friendly plan names?", tool: "slack", status: "waiting" },
        ],
      },
      {
        id: "build",
        name: "Coder",
        model: "GPT-6 Sol",
        avatar: "openai",
        tools: ["github", "stripe", "figma"],
        task: "Build the page and wire up checkout",
        status: "running",
        cost: 0.64,
        started: NOW - 11 * MINUTE,
        steps: [
          {
            title: "Build the page from the Figma frames",
            tool: "figma",
            status: "done",
            took: 248_000,
          },
          {
            title: "Create the three prices in Stripe",
            tool: "stripe",
            status: "done",
            took: 61_000,
          },
          { title: "Wire the checkout buttons", tool: "github", status: "running" },
        ],
        children: [
          {
            id: "tests",
            name: "Tester",
            model: "Qwen 4 Flash",
            avatar: "qwen",
            tools: ["github", "stripe"],
            task: "Run the checkout tests",
            status: "running",
            cost: 0.07,
            started: NOW - 3 * MINUTE,
            steps: [
              { title: "Write 14 checkout tests", tool: "github", status: "done", took: 92_000 },
              { title: "Run them against Stripe test mode", tool: "stripe", status: "running" },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "support",
    name: "Support lead",
    model: "DeepSeek V4",
    avatar: "deepseek",
    tools: ["zapier", "slack"],
    task: "Answer the 48 open tickets in the queue",
    status: "running",
    cost: 0.12,
    started: NOW - 26 * MINUTE,
    steps: [
      { title: "Read the 48 new tickets", tool: "zapier", status: "done", took: 64_000 },
      { title: "Route 19 to billing, 11 to bugs", tool: "slack", status: "done", took: 37_000 },
      { title: "Watch the billing replies", tool: "stripe", status: "running" },
    ],
    children: [
      {
        id: "billing",
        name: "Billing",
        model: "DeepSeek V4",
        avatar: "deepseek",
        tools: ["stripe", "zapier"],
        task: "Reply to 19 questions about invoices",
        status: "running",
        cost: 0.38,
        started: NOW - 20 * MINUTE,
        steps: [
          { title: "Look up 19 invoices in Stripe", tool: "stripe", status: "done", took: 142_000 },
          { title: "Refund 3 double charges", tool: "stripe", status: "done", took: 58_000 },
          { title: "Reply to the last 7 tickets", tool: "zapier", status: "running" },
        ],
      },
    ],
  },
  {
    id: "release",
    name: "Release manager",
    model: "GPT-6 Sol",
    avatar: "openai",
    tools: ["github", "slack"],
    task: "Ship version 2.4 to the App Store",
    status: "running",
    cost: 0.27,
    started: NOW - 38 * MINUTE,
    steps: [
      {
        title: "Write the release notes from 42 commits",
        tool: "github",
        status: "done",
        took: 71_000,
      },
      { title: "Sign and upload the iOS build", tool: "github", status: "failed", took: 4_000 },
    ],
    children: [
      {
        id: "ios",
        name: "iOS build",
        model: "Qwen 4 Flash",
        avatar: "qwen",
        tools: ["github"],
        task: "Sign and upload the iOS build",
        status: "failed",
        cost: 0.06,
        started: NOW - 32 * MINUTE,
        ended: NOW - 29 * MINUTE,
        error:
          "The signing certificate expired yesterday. A new one is in the keychain – retry to sign with it.",
        steps: [
          { title: "Build the release archive", tool: "github", status: "done", took: 132_000 },
          {
            title: "Sign it – the certificate expired",
            tool: "github",
            status: "failed",
            took: 4_000,
          },
        ],
      },
    ],
  },
];

const attention = (agent: PoolAgent): boolean =>
  agent.status === "waiting" || (agent.children ?? []).some(attention);

@Component({
  selector: "dz-example",
  imports: [AgentFleet],
  template: `<dz-agent-fleet
    title="Fleet"
    [agents]="pool"
    [open]="open()"
    (onOpenChange)="setOpen($event)"
    [renderCost]="dollars"
  />`,
})
export default class Example {
  protected readonly pool: readonly PoolAgent[] = POOL;
  protected readonly open = signal<string | null>(POOL.find(attention)?.id ?? null);
  protected readonly dollars = (amount: number) =>
    `$${amount < 10 ? amount.toFixed(2) : Math.round(amount)}`;

  protected setOpen(id: string | null): void {
    this.open.set(id);
  }
}
