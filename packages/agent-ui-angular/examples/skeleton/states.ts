import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Skeleton } from "@danzatsu/agent-ui-angular/skeleton";

@Component({
  selector: "dz-example",
  imports: [Skeleton],
  template: `
    <div style="display: flex; gap: 12px; width: 320px">
      <dz-skeleton
        [style]="{ width: '40px', height: '40px', 'border-radius': '9999px', 'flex-shrink': 0 }"
      />
      <div style="display: grid; gap: 8px; flex: 1">
        <dz-skeleton [style]="{ height: '16px', width: '60%' }" />
        <dz-skeleton [style]="{ height: '16px' }" />
        <dz-skeleton [style]="{ height: '64px', 'margin-top': '4px' }" />
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
