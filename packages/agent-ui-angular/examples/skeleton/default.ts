import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Skeleton } from "@danzatsu/agent-ui-angular/skeleton";

@Component({
  selector: "dz-example",
  imports: [Skeleton],
  template: `
    <div style="display: grid; gap: 8px; width: 240px">
      <dz-skeleton [style]="{ height: '16px' }" />
      <dz-skeleton [style]="{ height: '16px', width: '70%' }" />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
