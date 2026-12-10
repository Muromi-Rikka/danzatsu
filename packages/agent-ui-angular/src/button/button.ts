import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import { Button as UiButton } from "@ui-sdk/angular/button";
import type { ButtonAction } from "@ui-sdk/angular/button";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/button/button.css";

export type ButtonVariant = "default" | "secondary" | "destructive" | "outline" | "ghost" | "link";
export type ButtonSize =
  | "default"
  | "xs"
  | "sm"
  | "lg"
  | "icon"
  | "icon-xs"
  | "icon-sm"
  | "icon-lg";

export interface ButtonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  unstyled?: boolean;
  className?: string;
  disabled?: boolean;
  focusableWhenDisabled?: boolean;
  type?: "button" | "submit" | "reset";
  pendingAnnouncement?: string;
  debug?: boolean;
  onAction?: (action: ButtonAction) => void;
}

@Component({
  selector: "dz-button",
  imports: [UiButton],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <button
      uiButton
      [attr.class]="rootClass()"
      [attr.data-variant]="!unstyled() ? variant() : null"
      [attr.data-size]="!unstyled() ? size() : null"
      [disabled]="disabled()"
      [focusableWhenDisabled]="focusableWhenDisabled()"
      [type]="type()"
      [pendingAnnouncement]="pendingAnnouncement()"
      [debug]="debug()"
      [attr.aria-label]="ariaLabel() ?? null"
      [attr.title]="title() ?? null"
      [attr.data-copied]="dataCopied() ?? null"
      (action)="onAction.emit($event)"
    >
      <ng-content />
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Button {
  readonly variant = input<ButtonVariant>("default");
  readonly size = input<ButtonSize>("default");
  readonly unstyled = input(false);
  readonly className = input("");
  readonly disabled = input(false);
  readonly focusableWhenDisabled = input(false);
  readonly type = input<"button" | "submit" | "reset">("button");
  readonly pendingAnnouncement = input<string>();
  readonly debug = input(false);
  readonly ariaLabel = input<string>();
  readonly title = input<string>();
  readonly dataCopied = input<string>();
  readonly onAction = output<ButtonAction>();

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-button", this.className()),
  );
}
