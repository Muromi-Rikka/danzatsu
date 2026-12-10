import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import {
  Drawer as UiDrawer,
  DrawerBackdrop as UiDrawerBackdrop,
  DrawerClose as UiDrawerClose,
  DrawerContent as UiDrawerContent,
  DrawerDescription as UiDrawerDescription,
  DrawerTitle as UiDrawerTitle,
  DrawerTrigger as UiDrawerTrigger,
} from "@ui-sdk/angular/drawer";
import type {
  DrawerOptions,
  DrawerContentProps as UiDrawerContentProps,
} from "@ui-sdk/angular/drawer";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/sheet/sheet.css";

export type SheetSide = "top" | "right" | "bottom" | "left";

export interface SheetProps {
  /** The edge the sheet slides from; the drawer's side is a root option. */
  side?: SheetSide;
  /** Whether the sheet is open. */
  open?: boolean;
  /** Whether the sheet starts open, when uncontrolled. */
  defaultOpen?: boolean;
  /** Runs when the sheet wants to open or close. */
  onOpenChange?: (open: boolean) => void;
  /** `true` makes the rest of the page inert; `false` leaves it usable. */
  modal?: DrawerOptions["modal"];
  /** Whether Escape, an outside press, a swipe and back can close it. */
  dismissible?: boolean;
  /** Whether pressing outside the sheet closes it. */
  closeOnOutsidePress?: boolean;
  /** Renders the popup into this element. */
  container?: Element | DocumentFragment | null;
}

/**
 * shadcn-shaped sheet on the ui-sdk drawer: a dialog that slides in from an edge.
 * Focus trapping, Escape, outside presses and dragging come from `@ui-sdk/angular`.
 */
@Component({
  selector: "dz-sheet",
  hostDirectives: [
    {
      directive: UiDrawer,
      inputs: [
        "open",
        "defaultOpen",
        "side",
        "modal",
        "dismissible",
        "closeOnOutsidePress",
        "container",
      ],
      outputs: ["openChange: onOpenChange", "beforeOpenChange: onBeforeOpenChange"],
    },
  ],
  styles: [":where(:host) { display: contents; }"],
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Sheet {
  readonly side = input<SheetSide>("right");
  readonly open = input<boolean>();
  readonly defaultOpen = input<boolean>();
  readonly onOpenChange = output<boolean>();
  readonly onBeforeOpenChange = output<unknown>();
  readonly modal = input<DrawerOptions["modal"]>();
  readonly dismissible = input<boolean>();
  readonly closeOnOutsidePress = input<boolean>();
  readonly container = input<Element | DocumentFragment | null>();
}

export interface SheetTriggerProps {
  disabled?: boolean;
  focusableWhenDisabled?: boolean;
  shortcut?: string;
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sheet-trigger",
  imports: [UiDrawerTrigger],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <button
      uiDrawerTrigger
      type="button"
      [attr.class]="rootClass()"
      [disabled]="disabled()"
      [focusableWhenDisabled]="focusableWhenDisabled()"
      [shortcut]="shortcut()"
    >
      <ng-content />
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SheetTrigger {
  readonly disabled = input(false);
  readonly focusableWhenDisabled = input(false);
  readonly shortcut = input<string>();
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sheet__trigger", this.className()),
  );
}

export interface SheetCloseProps {
  value?: string;
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sheet-close",
  imports: [UiDrawerClose],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <button
      uiDrawerClose
      type="button"
      [attr.class]="rootClass()"
      [value]="value()"
      (action)="onAction.emit($event)"
    >
      <ng-content />
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SheetClose {
  readonly value = input<string>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly onAction = output<unknown>();

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sheet__close", this.className()),
  );
}

export interface SheetOverlayProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sheet-overlay",
  imports: [UiDrawerBackdrop],
  styles: [":where(:host) { display: contents; }"],
  template: `<div uiDrawerBackdrop [attr.class]="rootClass()"></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SheetOverlay {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sheet__overlay", this.className()),
  );
}

export interface SheetContentProps {
  /** The edge the sheet slides from; rendered as `data-side`. Set it on `Sheet` too. */
  side?: SheetSide;
  initialFocus?: unknown;
  finalFocus?: unknown;
  keepMounted?: boolean;
  container?: Element | DocumentFragment | null;
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sheet-content",
  imports: [UiDrawerBackdrop, UiDrawerContent],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div uiDrawerBackdrop [attr.class]="unstyled() ? null : 'ui-sheet__overlay'"></div>
    <div
      *uiDrawerContent="star()"
      [attr.class]="rootClass()"
      [attr.data-side]="unstyled() ? null : side()"
    >
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SheetContent {
  readonly side = input<SheetSide>("right");
  readonly initialFocus = input<any>();
  readonly finalFocus = input<any>();
  readonly keepMounted = input<boolean>();
  readonly container = input<Element | DocumentFragment | null>();
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sheet__content", this.className()),
  );

  protected readonly star = computed<Partial<UiDrawerContentProps>>(() => ({
    initialFocus: this.initialFocus(),
    finalFocus: this.finalFocus(),
    keepMounted: this.keepMounted(),
    container: this.container(),
  }));
}

export interface SheetHeaderProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sheet-header",
  styles: [":where(:host) { display: contents; }"],
  template: `<div [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SheetHeader {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sheet__header", this.className()),
  );
}

export interface SheetFooterProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sheet-footer",
  styles: [":where(:host) { display: contents; }"],
  template: `<div [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SheetFooter {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sheet__footer", this.className()),
  );
}

export interface SheetTitleProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sheet-title",
  imports: [UiDrawerTitle],
  styles: [":where(:host) { display: contents; }"],
  template: `<h2 uiDrawerTitle [attr.class]="rootClass()"><ng-content /></h2>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SheetTitle {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sheet__title", this.className()),
  );
}

export interface SheetDescriptionProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-sheet-description",
  imports: [UiDrawerDescription],
  styles: [":where(:host) { display: contents; }"],
  template: `<p uiDrawerDescription [attr.class]="rootClass()"><ng-content /></p>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SheetDescription {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-sheet__description", this.className()),
  );
}
