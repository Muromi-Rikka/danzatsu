import { ChangeDetectionStrategy, Component } from "@angular/core";
import { AspectRatio } from "@danzatsu/agent-ui-angular/aspect-ratio";

@Component({
  selector: "dz-example",
  imports: [AspectRatio],
  template: `
    <dz-aspect-ratio
      [ratio]="16 / 9"
      style="max-width: 360px; border-radius: 8px; background: #f4f4f5; display: grid; place-items: center"
    >
      <span style="font-size: 14px; color: rgba(0, 0, 0, 0.45)">16 : 9 preview</span>
    </dz-aspect-ratio>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
