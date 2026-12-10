import { ChangeDetectionStrategy, Component } from "@angular/core";
import { ThinkingState } from "@danzatsu/agent-ui-blocks-angular/thinking-state";
import type { ThinkingEntry } from "@danzatsu/agent-ui-blocks-angular/thinking-state";

const STEPS: ThinkingEntry[] = [
  { label: "Reading the release notes" },
  { label: "Checking the changelog" },
  { label: "Summarizing the changes" },
  { label: "Writing the answer" },
];

@Component({
  selector: "dz-example",
  imports: [ThinkingState],
  template: `
    <div style="display: grid; width: 100%; max-width: 480px">
      <dz-thinking-state [steps]="steps" [stepMs]="800" [loop]="true" />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly steps = STEPS;
}
