import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/badge/badge.css";

export type BadgeVariant = "default" | "secondary" | "destructive" | "outline" | "ghost" | "link";

export interface BadgeProps {
  /** Visual treatment; rendered as `data-variant` for the stylesheet. */
  variant?: BadgeVariant;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped badge: a compact label for status, counts and categories.
 */
@Component({
  selector: "dz-badge",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <span [attr.id]="id() ?? null" [attr.class]="rootClass()" [attr.data-variant]="variantAttr()">
      <ng-content />
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Badge {
  readonly variant = input<BadgeVariant>("default");
  readonly unstyled = input(false);
  readonly className = input("");

  readonly id = input<string>();

  protected readonly variantAttr = computed(() => (this.unstyled() ? null : this.variant()));
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-badge", this.className()),
  );
}
