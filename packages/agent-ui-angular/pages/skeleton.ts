import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Skeleton } from "@danzatsu/agent-ui-angular/skeleton";

@Component({
  selector: "dz-page",
  imports: [Skeleton],
  template: `
    <div
      style="display: grid; gap: 12px; width: 100%; max-width: 420px; padding: 16px; border: 1px solid var(--dz-border, #e5e5e5); border-radius: 10px"
    >
      <div style="display: flex; gap: 12px">
        <dz-skeleton
          [style]="{ width: '44px', height: '44px', 'border-radius': '9999px', 'flex-shrink': 0 }"
        />
        <div style="display: grid; gap: 8px; flex: 1">
          <dz-skeleton [style]="{ height: '18px', width: '55%' }" />
          <dz-skeleton [style]="{ height: '18px', width: '80%' }" />
        </div>
      </div>
      <dz-skeleton [style]="{ height: '72px', 'margin-top': '4px' }" />
      <div style="display: flex; gap: 8px">
        <dz-skeleton [style]="{ height: '32px', width: '96px' }" />
        <dz-skeleton [style]="{ height: '32px', width: '96px' }" />
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
