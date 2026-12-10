import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { CodeBlock } from "@danzatsu/agent-ui-blocks-angular/code-block";

const REVIEWER = `import { defineAgent } from "@acme/agents";

export const reviewer = defineAgent({
  name: "Code reviewer",
  model: "claude-opus",
  tools: ["github", "linear"],
  // Ask before anything leaves the repo
  approval: { required: true, timeout: "2h" },
  maxSteps: 24,
});
`;

const LONG_LINE = `const trace = await runAgent({
  task: "Review the pricing page pull request and comment on every file that changes the checkout copy",
  tools: ["github", "linear", "slack"],
  approval: { required: true, timeout: "2h" },
  maxSteps: 24,
  onStep: (step) => console.log(step.id, step.label, step.status, step.startedAt, step.durationMs),
  onToolCall: (call) => {
    if (call.name === "github.pull_request_files") {
      const files = call.result.filter((file) => file.additions > 0);
      return files.map((file) => ({ path: file.filename, hunks: file.patch.length }));
    }
  },
  onFinish: (run) => {
    console.log(run.id, run.status, run.steps.length, run.approvals.length);
    console.log(run.tokens.input, run.tokens.output, run.cost.usd);
    return { reviewed: true, comments: run.steps.flatMap((step) => step.comments ?? []) };
  },
});
`;

@Component({
  selector: "dz-page",
  imports: [CodeBlock],
  template: `
    <div style="display: grid; gap: 24px; width: 100%; max-width: 720px">
      <dz-code-block
        [code]="reviewer"
        language="ts"
        filename="agents/reviewer.ts"
        [showLineNumbers]="true"
        [highlightLines]="[8, 9]"
      />
      <dz-code-block
        [code]="longLine"
        language="ts"
        filename="agents/trace.ts"
        [showLineNumbers]="true"
        [maxHeight]="220"
        (onCopy)="copied.set(true)"
      />
      <p style="margin: 0; font-size: 13px; opacity: 0.7">
        {{
          copied()
            ? "onCopy fired - this is where a toast would go."
            : "Scroll inside the second block, or copy it."
        }}
      </p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly reviewer = REVIEWER;
  protected readonly longLine = LONG_LINE;
  protected readonly copied = signal(false);
}
