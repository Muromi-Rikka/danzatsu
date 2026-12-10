import { ChangeDetectionStrategy, Component } from "@angular/core";
import { AspectRatio } from "@danzatsu/agent-ui-angular/aspect-ratio";

@Component({
  selector: "dz-example",
  imports: [AspectRatio],
  template: `
    <div style="display: flex; align-items: flex-start; gap: 12px">
      <dz-aspect-ratio
        [ratio]="1"
        style="width: 140px; border-radius: 8px; background: #f4f4f5; display: grid; place-items: center"
      >
        <span style="font-size: 14px; color: rgba(0, 0, 0, 0.45)">1 : 1</span>
      </dz-aspect-ratio>
      <dz-aspect-ratio
        [ratio]="4 / 3"
        style="width: 200px; border-radius: 8px; background: #f4f4f5; display: grid; place-items: center"
      >
        <span style="font-size: 14px; color: rgba(0, 0, 0, 0.45)">4 : 3</span>
      </dz-aspect-ratio>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
