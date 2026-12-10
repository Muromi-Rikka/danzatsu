import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  output,
  viewChild,
} from "@angular/core";
import { Switch as UiSwitch, SwitchThumb as UiSwitchThumb } from "@ui-sdk/angular/switch";
import type { SwitchOptions } from "@ui-sdk/angular/switch";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/switch/switch.css";

export type SwitchSize = "default" | "sm";

export interface SwitchProps {
  /** Control height; rendered as `data-size`. */
  size?: SwitchSize;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  checked?: boolean;
  defaultChecked?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  name?: string;
  value?: string;
  form?: string;
  controller?: SwitchOptions["controller"];
  debug?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  onBeforeCheckedChange?: (change: unknown) => void;
}

/**
 * shadcn-shaped switch: the ui-sdk control owns the native input and Space
 * handling; the thumb slides from the control's state attributes.
 */
@Component({
  selector: "dz-switch",
  imports: [UiSwitch, UiSwitchThumb],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <button
      #control
      uiSwitch
      [attr.class]="rootClass()"
      [attr.data-size]="dataSize()"
      [attr.aria-label]="ariaLabel() ?? null"
      [checked]="checked()"
      [defaultChecked]="defaultChecked()"
      [disabled]="disabled()"
      [readOnly]="readOnly()"
      [required]="required()"
      [name]="name()"
      [value]="value()"
      [form]="form()"
      [controller]="controller()"
      [debug]="debug()"
      (checkedChange)="onCheckedChange.emit($event)"
      (beforeCheckedChange)="onBeforeCheckedChange.emit($event)"
    >
      <span uiSwitchThumb [attr.class]="thumbClass()"><ng-content /></span>
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Switch {
  readonly size = input<SwitchSize>("default");
  readonly unstyled = input(false);
  readonly className = input("");
  readonly checked = input<boolean>();
  readonly defaultChecked = input<boolean>();
  readonly disabled = input(false);
  readonly readOnly = input<boolean>();
  readonly required = input<boolean>();
  readonly name = input<string>();
  readonly value = input<string>();
  readonly form = input<string>();
  readonly controller = input<SwitchOptions["controller"]>();
  readonly debug = input<boolean>();
  readonly ariaLabel = input<string>(undefined, { alias: "aria-label" });
  readonly onCheckedChange = output<boolean>();
  readonly onBeforeCheckedChange = output<unknown>();

  private readonly control = viewChild<ElementRef<HTMLButtonElement>>("control");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-switch", this.className()),
  );

  constructor() {
    afterRenderEffect(() => {
      const label = this.ariaLabel();
      const button = this.control()?.nativeElement;
      if (!button) return;
      if (label) button.setAttribute("aria-label", label);
      else button.removeAttribute("aria-label");
    });
  }
  protected readonly dataSize = computed(() => (this.unstyled() ? null : this.size()));
  protected readonly thumbClass = computed(() => (this.unstyled() ? "" : "ui-switch__thumb"));
}
