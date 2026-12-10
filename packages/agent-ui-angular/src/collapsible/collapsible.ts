import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import {
  Collapsible as UiCollapsible,
  CollapsiblePanel as UiCollapsiblePanel,
  CollapsibleTrigger as UiCollapsibleTrigger,
} from "@ui-sdk/angular/collapsible";
import type { CollapsibleOpenChange } from "@ui-sdk/angular/collapsible";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import type { CssStyle } from "../lib/css";
import "@danzatsu/agent-ui-core/css/collapsible/collapsible.css";

export interface CollapsibleProps {
  open?: boolean;
  defaultOpen?: boolean;
  disabled?: boolean;
  controller?: unknown;
  unstyled?: boolean;
  className?: string;
  onOpenChange?: (open: boolean) => void;
  onBeforeOpenChange?: (change: CollapsibleOpenChange) => void;
  onOpenChangeComplete?: (open: boolean) => void;
}

/** shadcn-shaped collapsible on the ui-sdk collapsible behavior. */
@Component({
  selector: "dz-collapsible",
  hostDirectives: [
    {
      directive: UiCollapsible,
      inputs: ["open", "defaultOpen", "disabled", "controller"],
      outputs: [
        "openChange: onOpenChange",
        "beforeOpenChange: onBeforeOpenChange",
        "openChangeComplete: onOpenChangeComplete",
      ],
    },
  ],
  styles: [":where(:host) { display: contents; }"],
  template: `<div [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Collapsible {
  readonly open = input<boolean>();
  readonly defaultOpen = input<boolean>();
  readonly disabled = input<boolean>();
  readonly controller = input<any>();
  readonly unstyled = input(false);
  readonly className = input("");

  readonly onOpenChange = output<boolean>();
  readonly onBeforeOpenChange = output<CollapsibleOpenChange>();
  readonly onOpenChangeComplete = output<boolean>();

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-collapsible", this.className()),
  );
}

export interface CollapsibleTriggerProps {
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-collapsible-trigger",
  imports: [UiCollapsibleTrigger],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <button uiCollapsibleTrigger [attr.class]="rootClass()" [attr.style]="styleText()">
      <ng-content />
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CollapsibleTrigger {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-collapsible__trigger", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

export interface CollapsibleContentProps {
  keepMounted?: boolean;
  hiddenUntilFound?: boolean;
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-collapsible-content",
  imports: [UiCollapsiblePanel],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <ng-container
      *uiCollapsiblePanel="
        let state;
        keepMounted: keepMounted();
        hiddenUntilFound: hiddenUntilFound()
      "
    >
      <div [attr.class]="rootClass()" [attr.style]="styleText()">
        <ng-content />
      </div>
    </ng-container>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CollapsibleContent {
  readonly keepMounted = input<boolean>();
  readonly hiddenUntilFound = input<boolean>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-collapsible__content", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}
