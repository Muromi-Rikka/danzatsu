import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/skeleton/skeleton.css";
import { cssText, type CssStyle } from "../lib/css";

export interface SkeletonProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
  "aria-hidden"?: string | boolean | null;
}

/**
 * shadcn-shaped loading placeholder: a pulsing block, hidden from assistive
 * technology while it has no content of its own.
 */
@Component({
  selector: "dz-skeleton",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      #root
      [attr.class]="rootClass()"
      [attr.aria-hidden]="effectiveAriaHidden()"
      [attr.style]="styleText()"
    >
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Skeleton {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly ariaHidden = input<string | boolean | null>(null, { alias: "aria-hidden" });
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-skeleton", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
  protected readonly effectiveAriaHidden = computed(() => {
    const value = this.ariaHidden();
    return value === false ? null : (value ?? "true");
  });
}
