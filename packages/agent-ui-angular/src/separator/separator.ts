import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import { Separator as UiSeparator } from "@ui-sdk/angular/separator";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/separator/separator.css";

export type SeparatorOrientation = "horizontal" | "vertical";

export interface SeparatorProps {
  /** Which way the line runs; passed to the ui-sdk separator. */
  orientation?: SeparatorOrientation;
  /** Hides the separator from assistive technology when it is only visual. */
  decorative?: boolean;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped separator on the ui-sdk separator behavior, which announces
 * the orientation and leaves the line out of the tab order.
 */
@Component({
  selector: "dz-separator",
  imports: [UiSeparator],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      uiSeparator
      [attr.class]="rootClass()"
      [orientation]="orientation()"
      [decorative]="decorative()"
    ></div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Separator {
  readonly orientation = input<SeparatorOrientation>();
  readonly decorative = input(true);
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-separator", this.className()),
  );
}
