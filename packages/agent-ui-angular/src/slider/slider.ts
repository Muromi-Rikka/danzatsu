import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import {
  Slider as UiSlider,
  SliderControl as UiSliderControl,
  SliderIndicator as UiSliderIndicator,
  SliderThumb as UiSliderThumb,
  SliderTrack as UiSliderTrack,
} from "@ui-sdk/angular/slider";
import type { SliderOptions, SliderValueChange, SliderValueCommit } from "@ui-sdk/angular/slider";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/slider/slider.css";

export interface SliderProps {
  value?: number | number[];
  defaultValue?: number | number[];
  onValueChange?: (value: number | number[]) => void;
  onValueCommit?: (details: SliderValueCommit) => void;
  min?: number;
  max?: number;
  step?: number;
  largeStep?: number;
  minStepsBetweenThumbs?: number;
  orientation?: SliderOptions["orientation"];
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  name?: string;
  form?: string;
  format?: SliderOptions["format"];
  locale?: SliderOptions["locale"];
  controller?: SliderOptions["controller"];
  debug?: boolean;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped slider on the ui-sdk primitive. The track part owns the press
 * area, the rail and the filled indicator; thumbs carry the native range
 * input that takes focus and the arrow keys.
 */
@Component({
  selector: "dz-slider",
  hostDirectives: [
    {
      directive: UiSlider,
      inputs: [
        "value",
        "defaultValue",
        "min",
        "max",
        "step",
        "largeStep",
        "minStepsBetweenThumbs",
        "orientation",
        "disabled",
        "readOnly",
        "required",
        "name",
        "form",
        "format",
        "locale",
        "controller",
        "debug",
      ],
      outputs: [
        "valueChange: onValueChange",
        "beforeValueChange: onBeforeValueChange",
        "valueCommit: onValueCommit",
      ],
    },
  ],
  styles: [":where(:host) { display: contents; }"],
  template: `<div
    [attr.class]="rootClass()"
    [attr.data-orientation]="orientationAttr()"
    [attr.data-disabled]="disabledAttr()"
  >
    <ng-content />
  </div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Slider {
  readonly value = input<number | number[]>();
  readonly defaultValue = input<number | number[]>();
  readonly onValueChange = output<number | number[]>();
  readonly onBeforeValueChange = output<SliderValueChange>();
  readonly onValueCommit = output<SliderValueCommit>();
  readonly min = input<number>();
  readonly max = input<number>();
  readonly step = input<number>();
  readonly largeStep = input<number>();
  readonly minStepsBetweenThumbs = input<number>();
  readonly orientation = input<SliderOptions["orientation"]>();
  readonly disabled = input<boolean>();
  readonly readOnly = input<boolean>();
  readonly required = input<boolean>();
  readonly name = input<string>();
  readonly form = input<string>();
  readonly format = input<SliderOptions["format"]>();
  readonly locale = input<SliderOptions["locale"]>();
  readonly controller = input<SliderOptions["controller"]>();
  readonly debug = input<boolean>();
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-slider", this.className()),
  );
  // The SDK paints these on its own host, which is `display: contents` here,
  // so the class-bearing inner element carries them for the CSS to match.
  protected readonly orientationAttr = computed(() => this.orientation() ?? "horizontal");
  protected readonly disabledAttr = computed(() => (this.disabled() ? "" : null));
}

export interface SliderTrackProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-slider-track",
  imports: [UiSliderControl, UiSliderTrack, UiSliderIndicator],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div uiSliderControl [attr.class]="unstyled() ? null : 'ui-slider__control'">
      <div uiSliderTrack [attr.class]="rootClass()">
        <div uiSliderIndicator [attr.class]="unstyled() ? null : 'ui-slider__indicator'"></div>
        <ng-content />
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SliderTrack {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-slider__track", this.className()),
  );
}

export interface SliderThumbProps {
  index?: number;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-slider-thumb",
  imports: [UiSliderThumb],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      uiSliderThumb
      [attr.class]="rootClass()"
      [index]="index()"
      [aria-label]="ariaLabel()"
      [aria-labelledby]="ariaLabelledby()"
      [aria-describedby]="ariaDescribedby()"
    >
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SliderThumb {
  readonly index = input(0);
  readonly ariaLabel = input<string>();
  readonly ariaLabelledby = input<string>();
  readonly ariaDescribedby = input<string>();
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-slider__thumb", this.className()),
  );
}
