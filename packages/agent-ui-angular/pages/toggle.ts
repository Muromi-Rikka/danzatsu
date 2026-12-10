import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Toggle } from "@danzatsu/agent-ui-angular/toggle";

@Component({
  selector: "dz-page",
  imports: [Toggle],
  template: `
    <div style="display: grid; gap: 14px; width: 100%; max-width: 420px">
      <div>
        <div style="font-size: 15px; font-weight: 600">Formatting</div>
        <div style="font-size: 13px; opacity: 0.6">Applies to the selected answer.</div>
      </div>
      <div style="display: flex; flex-wrap: wrap; gap: 8px">
        <dz-toggle [defaultPressed]="true">Bold</dz-toggle>
        <dz-toggle>Italic</dz-toggle>
        <dz-toggle>Underline</dz-toggle>
        <dz-toggle variant="outline">Quote</dz-toggle>
        <dz-toggle variant="outline" [disabled]="true">Code</dz-toggle>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
