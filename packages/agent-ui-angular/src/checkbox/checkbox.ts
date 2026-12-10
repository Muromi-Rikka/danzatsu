import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import {
  Checkbox as UiCheckbox,
  CheckboxIndicator as UiCheckboxIndicator,
} from "@ui-sdk/angular/checkbox";
import type { CheckboxCheckedChange } from "@ui-sdk/angular/checkbox";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import type { CssStyle } from "../lib/css";
import "@danzatsu/agent-ui-core/css/checkbox/checkbox.css";

export interface CheckboxProps {
  checked?: boolean | "indeterminate";
  defaultChecked?: boolean | "indeterminate";
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  name?: string;
  value?: string;
  form?: string;
  controller?: unknown;
  parent?: boolean;
  debug?: boolean;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  /** Merged into the indicator's class. */
  indicatorClassName?: string;
  style?: CssStyle;
  "aria-label"?: string;
  onCheckedChange?: (checked: unknown) => void;
  onBeforeCheckedChange?: (change: CheckboxCheckedChange) => void;
}

/**
 * shadcn-shaped checkbox: the ui-sdk control handles the native input, Space
 * and the mixed state; the indicator is part of this component.
 */
@Component({
  selector: "dz-checkbox",
  imports: [UiCheckbox, UiCheckboxIndicator],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <button
      uiCheckbox
      [attr.class]="rootClass()"
      [attr.aria-label]="ariaLabel() ?? null"
      [attr.style]="styleText()"
      [checked]="checked()"
      [defaultChecked]="defaultChecked()"
      [disabled]="disabled()"
      [readOnly]="readOnly()"
      [required]="required()"
      [name]="name()"
      [value]="value()"
      [form]="form()"
      [controller]="controller()"
      [parent]="parent()"
      [debug]="debug()"
      (checkedChange)="onCheckedChange.emit($event)"
      (beforeCheckedChange)="onBeforeCheckedChange.emit($event)"
    >
      <span uiCheckboxIndicator [attr.class]="indicatorClass()">
        <ng-content />
      </span>
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Checkbox {
  readonly checked = input<boolean | "indeterminate">();
  readonly defaultChecked = input<boolean | "indeterminate">();
  readonly disabled = input<boolean>();
  readonly readOnly = input<boolean>();
  readonly required = input<boolean>();
  readonly name = input<string>();
  readonly value = input<string>();
  readonly form = input<string>();
  readonly controller = input<any>();
  readonly parent = input<boolean>();
  readonly debug = input<boolean>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly indicatorClassName = input("");
  readonly style = input<CssStyle>({});
  readonly ariaLabel = input<string>(undefined, { alias: "aria-label" });

  readonly onCheckedChange = output<unknown>();
  readonly onBeforeCheckedChange = output<CheckboxCheckedChange>();

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-checkbox", this.className()),
  );
  protected readonly indicatorClass = computed(() =>
    this.unstyled()
      ? this.indicatorClassName()
      : cn("ui-checkbox__indicator", this.indicatorClassName()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}
