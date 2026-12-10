import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import {
  Popover as UiPopover,
  PopoverContent as UiPopoverContent,
  PopoverDescription as UiPopoverDescription,
  PopoverTitle as UiPopoverTitle,
  PopoverTrigger as UiPopoverTrigger,
} from "@ui-sdk/angular/popover";
import type { PopoverOptions } from "@ui-sdk/angular/popover";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import type { CssStyle } from "../lib/css";
import "@danzatsu/agent-ui-core/css/popover/popover.css";

export interface PopoverProps {
  debug?: boolean;
  /** Whether the popover is open. Bind it with `[(open)]` to control the popover. */
  open?: boolean;
  defaultOpen?: boolean;
  modal?: PopoverOptions["modal"];
  openOnHover?: boolean;
  delay?: number;
  closeDelay?: number;
  presentation?: PopoverOptions["presentation"];
  controller?: PopoverOptions["controller"];
  dismissible?: boolean;
  container?: unknown;
}

@Component({
  selector: "dz-popover",
  hostDirectives: [
    {
      directive: UiPopover,
      inputs: [
        "debug",
        "open",
        "defaultOpen",
        "modal",
        "openOnHover",
        "delay",
        "closeDelay",
        "presentation",
        "controller",
        "dismissible",
        "container",
      ],
      outputs: [
        "openChange: onOpenChange",
        "beforeOpenChange: onBeforeOpenChange",
        "openChangeComplete: onOpenChangeComplete",
        "payloadChange: onPayloadChange",
        "beforePayloadChange: onBeforePayloadChange",
        "dismissAttempt: onDismissAttempt",
      ],
    },
  ],
  styles: [":where(:host) { display: contents; }"],
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Popover {
  readonly debug = input<boolean>();
  readonly open = input<boolean>();
  readonly defaultOpen = input<boolean>();
  readonly modal = input<PopoverOptions["modal"]>();
  readonly openOnHover = input<boolean>();
  readonly delay = input<number>();
  readonly closeDelay = input<number>();
  readonly presentation = input<PopoverOptions["presentation"]>();
  readonly controller = input<PopoverOptions["controller"]>();
  readonly dismissible = input<boolean>();
  readonly container = input<any>();
  readonly onOpenChange = output<boolean>();
  readonly onBeforeOpenChange = output<unknown>();
  readonly onOpenChangeComplete = output<boolean>();
  readonly onPayloadChange = output<unknown>();
  readonly onBeforePayloadChange = output<unknown>();
  readonly onDismissAttempt = output<unknown>();
}

export interface PopoverTriggerProps {
  disabled?: boolean;
  focusableWhenDisabled?: boolean;
  payload?: unknown;
  shortcut?: string;
  controller?: unknown;
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-popover-trigger",
  imports: [UiPopoverTrigger],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <button
      uiPopoverTrigger
      type="button"
      [disabled]="disabled()"
      [focusableWhenDisabled]="focusableWhenDisabled()"
      [payload]="payload()"
      [shortcut]="shortcut()"
      [controller]="controller()"
      [attr.class]="rootClass()"
      [attr.style]="styleText()"
    >
      <ng-content />
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PopoverTrigger {
  readonly disabled = input<boolean>();
  readonly focusableWhenDisabled = input<boolean>();
  readonly payload = input<any>();
  readonly shortcut = input<string>();
  readonly controller = input<PopoverOptions["controller"]>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-popover__trigger", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

export interface PopoverContentProps {
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  sideOffset?: number;
  alignOffset?: number;
  collisionPadding?: number;
  arrowPadding?: number;
  anchor?: unknown;
  initialFocus?: unknown;
  finalFocus?: unknown;
  keepMounted?: boolean;
  /** Renders the panel where it is in the page instead of above it. */
  inline?: boolean;
  container?: unknown;
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-popover-content",
  imports: [UiPopoverContent],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <ng-container
      *uiPopoverContent="
        let content;
        side: side();
        align: align();
        sideOffset: sideOffset();
        alignOffset: alignOffset();
        collisionPadding: collisionPadding();
        arrowPadding: arrowPadding();
        anchor: anchor();
        initialFocus: initialFocus();
        finalFocus: finalFocus();
        keepMounted: keepMounted();
        inline: inline();
        container: container()
      "
    >
      <div [attr.class]="rootClass()" [attr.style]="styleText()"><ng-content /></div>
    </ng-container>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PopoverContent {
  readonly side = input<"top" | "right" | "bottom" | "left">();
  readonly align = input<"start" | "center" | "end">();
  readonly sideOffset = input<number>();
  readonly alignOffset = input<number>();
  readonly collisionPadding = input<number>();
  readonly arrowPadding = input<number>();
  readonly anchor = input<any>();
  readonly initialFocus = input<any>();
  readonly finalFocus = input<any>();
  readonly keepMounted = input<boolean>();
  readonly inline = input(true);
  readonly container = input<any>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-popover__content", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

export interface PopoverAnchorProps {
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-popover-anchor",
  styles: [":where(:host) { display: contents; }"],
  template: `<div [attr.class]="rootClass()" [attr.style]="styleText()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PopoverAnchor {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-popover__anchor", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

export interface PopoverHeaderProps {
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-popover-header",
  styles: [":where(:host) { display: contents; }"],
  template: `<div [attr.class]="rootClass()" [attr.style]="styleText()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PopoverHeader {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-popover__header", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

@Component({
  selector: "dz-popover-title",
  imports: [UiPopoverTitle],
  styles: [":where(:host) { display: contents; }"],
  template: ` <h2 uiPopoverTitle [attr.class]="titleClass()"><ng-content /></h2> `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PopoverTitle {
  readonly unstyled = input(false);
  readonly className = input("");
  protected readonly titleClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-popover__title", this.className()),
  );
}

@Component({
  selector: "dz-popover-description",
  imports: [UiPopoverDescription],
  styles: [":where(:host) { display: contents; }"],
  template: ` <p uiPopoverDescription [attr.class]="descriptionClass()"><ng-content /></p> `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PopoverDescription {
  readonly unstyled = input(false);
  readonly className = input("");
  protected readonly descriptionClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-popover__description", this.className()),
  );
}
