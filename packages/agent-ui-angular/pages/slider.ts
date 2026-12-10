import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Slider, SliderThumb, SliderTrack } from "@danzatsu/agent-ui-angular/slider";

@Component({
  selector: "dz-page",
  imports: [Slider, SliderTrack, SliderThumb],
  template: `
    <div style="display: grid; gap: 26px; width: 100%; max-width: 420px">
      <div style="display: grid; gap: 8px">
        <div style="display: flex; justify-content: space-between">
          <span style="font-size: 14px; font-weight: 600">Context budget</span>
          <span style="font-size: 13px; opacity: 0.6">32 of 100</span>
        </div>
        <dz-slider [defaultValue]="32" [max]="100">
          <dz-slider-track>
            <dz-slider-thumb [index]="0" aria-label="Context budget" />
          </dz-slider-track>
        </dz-slider>
      </div>
      <div style="display: grid; gap: 8px">
        <div style="display: flex; justify-content: space-between">
          <span style="font-size: 14px; font-weight: 600">Window range</span>
          <span style="font-size: 13px; opacity: 0.6">20 to 80</span>
        </div>
        <dz-slider [defaultValue]="[20, 80]" [max]="100">
          <dz-slider-track>
            <dz-slider-thumb [index]="0" aria-label="Minimum context" />
            <dz-slider-thumb [index]="1" aria-label="Maximum context" />
          </dz-slider-track>
        </dz-slider>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
