import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/aspect-ratio/aspect-ratio.css";

export interface AspectRatioProps {
  /** Width-to-height ratio; defaults to `16 / 9` and is set inline. */
  ratio?: number;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped aspect ratio box: keeps its content at a fixed proportion.
 */
@Component({
  selector: "dz-aspect-ratio",
  host: {
    "[class]": "rootClass()",
    "[style.aspect-ratio]": "ratio()",
  },
  styles: [":where(:host) { display: block; }"],
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AspectRatio {
  readonly ratio = input(16 / 9);
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-aspect-ratio", this.className()),
  );
}
