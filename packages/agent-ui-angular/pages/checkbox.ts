import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Checkbox } from "@danzatsu/agent-ui-angular/checkbox";

@Component({
  selector: "dz-page",
  imports: [Checkbox],
  template: `
    <div style="display: grid; gap: 14px; width: 100%; max-width: 420px">
      <div>
        <div style="font-size: 15px; font-weight: 600">Run permissions</div>
        <div style="font-size: 13px; opacity: 0.6">Applies to every run in this workspace.</div>
      </div>
      <div style="display: flex; align-items: center; gap: 10px">
        <dz-checkbox [defaultChecked]="true" aria-label="Read repository files without asking" />
        <span>Read repository files without asking</span>
      </div>
      <div style="display: flex; align-items: center; gap: 10px">
        <dz-checkbox [defaultChecked]="true" aria-label="Open pull requests in draft mode" />
        <span>Open pull requests in draft mode</span>
      </div>
      <div style="display: flex; align-items: center; gap: 10px">
        <dz-checkbox aria-label="Deploy to staging after a green build" />
        <span>Deploy to staging after a green build</span>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
