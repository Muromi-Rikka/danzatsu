import { ChangeDetectionStrategy, Component } from "@angular/core";
import { RadioGroup, RadioGroupItem } from "@danzatsu/agent-ui-angular/radio-group";

@Component({
  selector: "dz-example",
  imports: [RadioGroup, RadioGroupItem],
  template: `
    <div style="display: grid; gap: 20px; width: 320px">
      <dz-radio-group defaultValue="weekly" ariaLabel="Report cadence">
        <div style="display: flex; align-items: center; gap: 10px">
          <dz-radio-group-item value="daily" ariaLabel="Daily digest" />
          <span>Daily digest</span>
        </div>
        <div style="display: flex; align-items: center; gap: 10px">
          <dz-radio-group-item value="weekly" ariaLabel="Weekly summary" />
          <span>Weekly summary</span>
        </div>
      </dz-radio-group>
      <dz-radio-group defaultValue="weekly" [disabled]="true" ariaLabel="Locked report cadence">
        <div style="display: flex; align-items: center; gap: 10px">
          <dz-radio-group-item value="daily" ariaLabel="Daily digest" />
          <span>Daily digest</span>
        </div>
        <div style="display: flex; align-items: center; gap: 10px">
          <dz-radio-group-item value="weekly" ariaLabel="Weekly summary" />
          <span>Weekly summary</span>
        </div>
      </dz-radio-group>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
