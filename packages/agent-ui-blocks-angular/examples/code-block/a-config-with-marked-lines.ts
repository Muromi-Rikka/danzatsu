import { ChangeDetectionStrategy, Component } from "@angular/core";
import { CodeBlock } from "@danzatsu/agent-ui-blocks-angular/code-block";

const CONFIG = `export default {
  model: "claude-opus",
  tools: ["github", "linear"],
  // Review only, never push
  approval: { required: true, timeout: "2h" },
  maxSteps: 24,
};
`;

@Component({
  selector: "dz-example",
  imports: [CodeBlock],
  template: `
    <dz-code-block
      language="ts"
      filename="agents/reviewer.ts"
      [showLineNumbers]="true"
      [highlightLines]="[5, 6]"
      [code]="config"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly config = CONFIG;
}
