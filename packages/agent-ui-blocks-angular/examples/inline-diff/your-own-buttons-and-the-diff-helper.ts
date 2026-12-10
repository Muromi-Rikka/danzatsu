import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { InlineDiff, diffWords } from "@danzatsu/agent-ui-blocks-angular/inline-diff";

const ORIGINAL =
  "Hi everyone, we are very excited to announce that the new dashboard is now available for all users. It loads a lot faster than before.";
const SUGGESTED =
  "Hi everyone, the new dashboard is now live for all users. It loads twice as fast.";

const EDITS = diffWords(ORIGINAL, SUGGESTED).filter((segment) => segment.type === "change").length;

@Component({
  selector: "dz-example",
  imports: [InlineDiff],
  template: `
    <div style="display: grid; gap: 12px">
      <dz-inline-diff
        #diff="dzInlineDiff"
        [original]="original"
        [suggested]="suggested"
        label="Suggested by AI · Make it shorter"
        (onChange)="text.set($event)"
      />
      <div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center">
        <button type="button" (click)="diff.acceptAll()">Apply all {{ edits }} edits</button>
        <button type="button" (click)="diff.undo()">Undo</button>
      </div>
      <span>{{ text() }}</span>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly original = ORIGINAL;
  protected readonly suggested = SUGGESTED;
  protected readonly edits = EDITS;
  protected readonly text = signal(`${EDITS} edits suggested – accept them or undo.`);
}
