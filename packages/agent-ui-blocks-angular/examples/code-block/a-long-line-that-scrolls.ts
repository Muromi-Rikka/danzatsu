import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { CodeBlock } from "@danzatsu/agent-ui-blocks-angular/code-block";

const COMMAND =
  "bunx create-agent --name reviewer --model claude-opus --tools github,linear --approval timeout=2h --max-steps 24 --log-level debug --output ./agents/reviewer.ts";

@Component({
  selector: "dz-example",
  imports: [CodeBlock],
  template: `
    <div style="display: grid; gap: 10px; width: 100%">
      <dz-code-block [code]="command" language="bash" [maxHeight]="64" [wrap]="wrap()" />
      <button type="button" (click)="wrap.set(!wrap())">
        {{ wrap() ? "Scroll sideways" : "Wrap the line" }}
      </button>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly command = COMMAND;
  protected readonly wrap = signal(false);
}
