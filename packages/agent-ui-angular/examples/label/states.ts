import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Label } from "@danzatsu/agent-ui-angular/label";

@Component({
  selector: "dz-example",
  imports: [Label],
  template: `
    <div style="display: grid; gap: 8px; max-width: 320px">
      <dz-label for="work-email">Work email (required)</dz-label>
      <dz-label for="team-name">Team</dz-label>
      <dz-label aria-disabled="true">Archived project</dz-label>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
