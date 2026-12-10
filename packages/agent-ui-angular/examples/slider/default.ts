import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Slider, SliderThumb, SliderTrack } from "@danzatsu/agent-ui-angular/slider";

@Component({
  selector: "dz-example",
  imports: [Slider, SliderTrack, SliderThumb],
  template: `
    <div style="width: 340px">
      <dz-slider [defaultValue]="32" [max]="100">
        <dz-slider-track>
          <dz-slider-thumb [index]="0" ariaLabel="Context budget" />
        </dz-slider-track>
      </dz-slider>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
