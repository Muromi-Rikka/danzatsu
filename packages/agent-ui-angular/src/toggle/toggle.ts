import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import { Toggle as UiToggle } from "@ui-sdk/angular/toggle";
import type { ToggleOptions } from "@ui-sdk/angular/toggle";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/toggle/toggle.css";

export type ToggleVariant = "default" | "outline";
export type ToggleSize = "default" | "sm" | "lg";

export interface ToggleProps {
  /** Visual treatment; rendered as `data-variant`. */
  variant?: ToggleVariant;
  /** Control height; rendered as `data-size`. */
  size?: ToggleSize;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  pressed?: boolean;
  defaultPressed?: boolean;
  value?: string;
  disabled?: boolean;
  focusableWhenDisabled?: boolean;
  controller?: ToggleOptions["controller"];
  debug?: boolean;
  onPressedChange?: (pressed: boolean) => void;
  onBeforePressedChange?: (change: unknown) => void;
}

/**
 * shadcn-shaped toggle. The pressed state, Space/Enter and the button role
 * come from the ui-sdk toggle.
 */
@Component({
  selector: "dz-toggle",
  imports: [UiToggle],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <button
      uiToggle
      type="button"
      [attr.class]="rootClass()"
      [attr.data-variant]="variantAttr()"
      [attr.data-size]="sizeAttr()"
      [pressed]="pressed()"
      [defaultPressed]="defaultPressed()"
      [value]="value()"
      [disabled]="disabled()"
      [focusableWhenDisabled]="focusableWhenDisabled()"
      [controller]="controller()"
      [debug]="debug()"
      (pressedChange)="onPressedChange.emit($event)"
      (beforePressedChange)="onBeforePressedChange.emit($event)"
    >
      <ng-content />
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Toggle {
  readonly variant = input<ToggleVariant>("default");
  readonly size = input<ToggleSize>("default");
  readonly unstyled = input(false);
  readonly className = input("");
  readonly pressed = input<boolean>();
  readonly defaultPressed = input<boolean>();
  readonly value = input<string>();
  readonly disabled = input<boolean>();
  readonly focusableWhenDisabled = input<boolean>();
  readonly controller = input<ToggleOptions["controller"]>();
  readonly debug = input<boolean>();
  readonly onPressedChange = output<boolean>();
  readonly onBeforePressedChange = output<unknown>();

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-toggle", this.className()),
  );
  protected readonly variantAttr = computed(() => (this.unstyled() ? null : this.variant()));
  protected readonly sizeAttr = computed(() => (this.unstyled() ? null : this.size()));
}
