import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { InlineDiff } from "@danzatsu/agent-ui-blocks-angular/inline-diff";
import type { DiffSegment } from "@danzatsu/agent-ui-blocks-angular/inline-diff";

const CHANGES: DiffSegment[] = [
  { type: "equal", text: "Our plan is " },
  { type: "change", remove: "very ", insert: "" },
  { type: "equal", text: "flexible and " },
  { type: "change", remove: "cheap", insert: "affordable" },
  { type: "equal", text: "." },
];

@Component({
  selector: "dz-example",
  imports: [InlineDiff],
  template: `
    <div style="display: grid; gap: 12px">
      <dz-inline-diff
        #diff="dzInlineDiff"
        [changes]="changes"
        label="Suggested by AI · Make it shorter"
        (onChange)="text.set($event)"
        (onDone)="text.set($event)"
      />
      <div style="display: grid; gap: 6px">
        <span>{{ text() }}</span>
        <button type="button" (click)="text.set(start); diff.reset()">Start over</button>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly changes = CHANGES;
  protected readonly start = "Two edits are waiting for your call.";
  protected readonly text = signal("Two edits are waiting for your call.");
}
