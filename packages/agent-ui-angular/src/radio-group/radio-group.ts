import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import {
  Radio as UiRadio,
  RadioGroup as UiRadioGroup,
  RadioIndicator as UiRadioIndicator,
} from "@ui-sdk/angular/radio";
import type { RadioGroupOptions } from "@ui-sdk/angular/radio";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import type { CssStyle } from "../lib/css";
import "@danzatsu/agent-ui-core/css/radio-group/radio-group.css";

export interface RadioGroupProps {
  debug?: boolean;
  value?: string | null;
  defaultValue?: string | null;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  name?: string;
  form?: string;
  loop?: boolean;
  controller?: RadioGroupOptions["controller"];
  ariaLabel?: string;
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-radio-group",
  hostDirectives: [
    {
      directive: UiRadioGroup,
      inputs: [
        "debug",
        "value",
        "defaultValue",
        "disabled",
        "readOnly",
        "required",
        "name",
        "form",
        "loop",
        "controller",
      ],
      outputs: ["valueChange: onValueChange", "beforeValueChange: onBeforeValueChange"],
    },
  ],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      role="radiogroup"
      [attr.class]="rootClass()"
      [attr.data-disabled]="disabled() ? 'true' : null"
      [attr.style]="styleText()"
      [attr.aria-label]="ariaLabel() ?? null"
    >
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RadioGroup {
  readonly debug = input<boolean>();
  readonly value = input<string | null>();
  readonly defaultValue = input<string | null>();
  readonly disabled = input<boolean>();
  readonly readOnly = input<boolean>();
  readonly required = input<boolean>();
  readonly name = input<string>();
  readonly form = input<string>();
  readonly loop = input<boolean>();
  readonly controller = input<RadioGroupOptions["controller"]>();
  readonly ariaLabel = input<string>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});
  readonly onValueChange = output<string | null>();
  readonly onBeforeValueChange = output<unknown>();

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-radio-group", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

export interface RadioGroupItemProps {
  value: string;
  disabled?: boolean;
  keepMounted?: boolean;
  ariaLabel?: string;
  unstyled?: boolean;
  className?: string;
  /** Merged into the indicator's class. */
  indicatorClassName?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-radio-group-item",
  imports: [UiRadio, UiRadioIndicator],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <button
      uiRadio
      [value]="value()"
      [disabled]="disabled()"
      [attr.aria-label]="ariaLabel() ?? null"
      [attr.class]="rootClass()"
      [attr.style]="styleText()"
    >
      <ng-container *uiRadioIndicator="let indicator; keepMounted: keepMounted()">
        <span [attr.class]="indicatorClass()"><ng-content /></span>
      </ng-container>
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RadioGroupItem {
  readonly value = input.required<string>();
  readonly disabled = input<boolean>();
  readonly keepMounted = input<boolean>();
  readonly ariaLabel = input<string>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly indicatorClassName = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-radio-group__item", this.className()),
  );
  protected readonly indicatorClass = computed(() =>
    this.unstyled()
      ? this.indicatorClassName()
      : cn("ui-radio-group__indicator", this.indicatorClassName()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}
