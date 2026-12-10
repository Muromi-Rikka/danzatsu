import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Slider, SliderThumb, SliderTrack } from "@danzatsu/agent-ui-angular/slider";

@Component({
  selector: "dz-example",
  imports: [Slider, SliderTrack, SliderThumb],
  template: `
    <div style="display: grid; gap: 24px; width: 340px">
      <div style="display: grid; gap: 8px">
        <span>Context window, in thousands of tokens</span>
        <dz-slider [defaultValue]="[20, 80]" [max]="100">
          <dz-slider-track>
            <dz-slider-thumb [index]="0" ariaLabel="Minimum context" />
            <dz-slider-thumb [index]="1" ariaLabel="Maximum context" />
          </dz-slider-track>
        </dz-slider>
      </div>
      <div style="display: grid; gap: 8px">
        <span>Retries, disabled</span>
        <dz-slider [defaultValue]="60" [max]="100" [disabled]="true">
          <dz-slider-track>
            <dz-slider-thumb [index]="0" ariaLabel="Retries" />
          </dz-slider-track>
        </dz-slider>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
