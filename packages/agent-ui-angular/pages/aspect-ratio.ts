import { ChangeDetectionStrategy, Component } from "@angular/core";
import { AspectRatio } from "@danzatsu/agent-ui-angular/aspect-ratio";

@Component({
  selector: "dz-page",
  imports: [AspectRatio],
  template: `
    <dz-aspect-ratio
      [ratio]="16 / 9"
      style="width: 100%; max-width: 480px; border-radius: 10px; background: #f4f4f5; display: grid; place-items: center"
    >
      <div style="display: grid; gap: 6px; justify-items: center">
        <span style="font-size: 16px; font-weight: 600">Run preview</span>
        <span style="font-size: 14px; color: rgba(0, 0, 0, 0.45)">16 : 9</span>
      </div>
    </dz-aspect-ratio>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
