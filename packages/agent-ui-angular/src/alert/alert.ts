import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/alert/alert.css";

export type AlertVariant = "default" | "destructive";

const HOST = ":where(:host) { display: contents; }";

export interface AlertProps {
  /** Visual treatment; rendered as `data-variant` for the stylesheet. */
  variant?: AlertVariant;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped alert: a static callout that stays visible until dismissed
 * by the surrounding content.
 */
@Component({
  selector: "dz-alert",
  styles: [HOST],
  template: `
    <div role="alert" [attr.class]="rootClass()" [attr.data-variant]="variantAttr()">
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Alert {
  readonly variant = input<AlertVariant>("default");
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly variantAttr = computed(() => (this.unstyled() ? null : this.variant()));
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-alert", this.className()),
  );
}

export interface AlertTitleProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-alert-title",
  styles: [HOST],
  template: `<div [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AlertTitle {
  readonly unstyled = input(false);
  readonly className = input("");
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-alert__title", this.className()),
  );
}

export interface AlertDescriptionProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-alert-description",
  styles: [HOST],
  template: `<div [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AlertDescription {
  readonly unstyled = input(false);
  readonly className = input("");
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-alert__description", this.className()),
  );
}
