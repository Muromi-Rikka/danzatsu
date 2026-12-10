import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Label } from "@danzatsu/agent-ui-angular/label";

@Component({
  selector: "dz-page",
  imports: [Label],
  template: `
    <div style="display: grid; gap: 14px; width: 100%; max-width: 420px">
      <dz-label for="run-name">Run name</dz-label>
      <dz-label for="run-agent">Agent</dz-label>
      <dz-label for="run-scope">Scope (required)</dz-label>
      <dz-label aria-disabled="true">Archived project</dz-label>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
