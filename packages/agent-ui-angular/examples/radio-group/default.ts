import { ChangeDetectionStrategy, Component } from "@angular/core";
import { RadioGroup, RadioGroupItem } from "@danzatsu/agent-ui-angular/radio-group";

@Component({
  selector: "dz-example",
  imports: [RadioGroup, RadioGroupItem],
  template: `
    <dz-radio-group
      defaultValue="ask"
      ariaLabel="Tool approvals"
      [style]="{ display: 'grid', gap: '12px', width: '320px' }"
    >
      <div style="display: flex; align-items: center; gap: 10px">
        <dz-radio-group-item value="auto" ariaLabel="Auto-approve reads" />
        <span>Auto-approve reads</span>
      </div>
      <div style="display: flex; align-items: center; gap: 10px">
        <dz-radio-group-item value="ask" ariaLabel="Ask before every write" />
        <span>Ask before every write</span>
      </div>
      <div style="display: flex; align-items: center; gap: 10px">
        <dz-radio-group-item value="deny" ariaLabel="Deny writes" />
        <span>Deny writes</span>
      </div>
    </dz-radio-group>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
