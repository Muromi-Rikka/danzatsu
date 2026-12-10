import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  InjectionToken,
  input,
  output,
  signal,
} from "@angular/core";
import type { Signal, WritableSignal } from "@angular/core";
import {
  Drawer as UiDrawer,
  DrawerBackdrop as UiDrawerBackdrop,
  DrawerClose as UiDrawerClose,
  DrawerContent as UiDrawerContent,
  DrawerDescription as UiDrawerDescription,
  DrawerHandle as UiDrawerHandle,
  DrawerTitle as UiDrawerTitle,
  DrawerTrigger as UiDrawerTrigger,
} from "@ui-sdk/angular/drawer";
import type { DrawerContentProps as UiDrawerContentProps } from "@ui-sdk/angular/drawer";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/drawer/drawer.css";

const HOST = ":where(:host) { display: contents; }";

export type DrawerSide = "top" | "right" | "bottom" | "left";

export interface DrawerProps {
  side?: DrawerSide;
  open?: boolean;
  defaultOpen?: boolean;
  dismissible?: boolean;
  modal?: boolean;
  closeOnOutsidePress?: boolean;
  persistentElements?: (string | Element)[] | (() => Element[]);
  pendingAnnouncement?: string;
  snapPoints?: readonly (number | string)[];
  snapPoint?: number | string;
  defaultSnapPoint?: number | string;
  modalAbove?: number | string;
  driver?: "pointer" | "scroll-snap" | "auto";
  expandOnScroll?: boolean;
  physics?: unknown;
  themeColor?: boolean;
  preventEdgeSwipe?: boolean;
  controller?: unknown;
  debug?: boolean;
  container?: UiDrawerContentProps["container"];
}

@Component({
  selector: "dz-drawer",
  hostDirectives: [
    {
      directive: UiDrawer,
      inputs: [
        "debug",
        "open",
        "defaultOpen",
        "dismissible",
        "persistentElements",
        "pendingAnnouncement",
        "modal",
        "closeOnOutsidePress",
        "controller",
        "snapPoints",
        "snapPoint",
        "defaultSnapPoint",
        "side",
        "modalAbove",
        "driver",
        "expandOnScroll",
        "physics",
        "themeColor",
        "preventEdgeSwipe",
        "container",
      ],
      outputs: [
        "openChange: onOpenChange",
        "beforeOpenChange: onBeforeOpenChange",
        "openChangeComplete: onOpenChangeComplete",
        "dismissAttempt: onDismissAttempt",
        "payloadChange: onPayloadChange",
        "beforePayloadChange: onBeforePayloadChange",
        "snapPointChange: onSnapPointChange",
        "beforeSnapPointChange: onBeforeSnapPointChange",
      ],
    },
  ],
  styles: [HOST],
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Drawer {
  readonly side = input<DrawerSide>("bottom");
  readonly open = input<boolean>();
  readonly defaultOpen = input<boolean>();
  readonly dismissible = input<boolean>();
  readonly modal = input<boolean>();
  readonly closeOnOutsidePress = input<boolean>();
  readonly persistentElements = input<(string | Element)[] | (() => Element[])>();
  readonly pendingAnnouncement = input<string>();
  readonly snapPoints = input<readonly (number | string)[]>();
  readonly snapPoint = input<number | string>();
  readonly defaultSnapPoint = input<number | string>();
  readonly modalAbove = input<number | string>();
  readonly driver = input<"pointer" | "scroll-snap" | "auto">();
  readonly expandOnScroll = input<boolean>();
  readonly physics = input<any>();
  readonly themeColor = input<boolean>();
  readonly preventEdgeSwipe = input<boolean>();
  readonly controller = input<any>();
  readonly debug = input<boolean>();
  readonly container = input<UiDrawerContentProps["container"]>();
  readonly onOpenChange = output<boolean>();
  readonly onBeforeOpenChange = output<unknown>();
  readonly onOpenChangeComplete = output<boolean>();
  readonly onDismissAttempt = output<unknown>();
  readonly onPayloadChange = output<unknown>();
  readonly onBeforePayloadChange = output<unknown>();
  readonly onSnapPointChange = output<unknown>();
  readonly onBeforeSnapPointChange = output<unknown>();
}

type DrawerPortalDefaults = {
  container?: UiDrawerContentProps["container"];
};

const DRAWER_PORTAL = new InjectionToken<WritableSignal<DrawerPortalDefaults>>("dz-drawer-portal");

export interface DrawerPortalProps {
  container?: UiDrawerContentProps["container"];
}

@Component({
  selector: "dz-drawer-portal",
  styles: [HOST],
  template: "<ng-content />",
  providers: [{ provide: DRAWER_PORTAL, useFactory: () => signal<DrawerPortalDefaults>({}) }],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DrawerPortal {
  readonly container = input<UiDrawerContentProps["container"]>();

  constructor() {
    const defaults = inject(DRAWER_PORTAL);
    effect(() => {
      defaults.set({ container: this.container() });
    });
  }
}

export interface DrawerTriggerProps {
  disabled?: boolean;
  focusableWhenDisabled?: boolean;
  payload?: unknown;
  shortcut?: string;
  controller?: unknown;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-drawer-trigger",
  imports: [UiDrawerTrigger],
  styles: [HOST],
  template: `
    <button
      uiDrawerTrigger
      type="button"
      [attr.class]="rootClass()"
      [disabled]="disabled() && !focusableWhenDisabled()"
      [attr.aria-disabled]="disabled() && focusableWhenDisabled() ? true : null"
      [payload]="payload()"
      [shortcut]="shortcut()"
      [controller]="controller()"
    >
      <ng-content />
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DrawerTrigger {
  readonly disabled = input(false);
  readonly focusableWhenDisabled = input(false);
  readonly payload = input<any>();
  readonly shortcut = input<string>();
  readonly controller = input<any>();
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-drawer__trigger", this.className()),
  );
}

export interface DrawerOverlayProps {
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-drawer-overlay",
  imports: [UiDrawerBackdrop],
  styles: [HOST],
  template: `<div *uiDrawerBackdrop [attr.class]="rootClass()"></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DrawerOverlay {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-drawer__overlay", this.className()),
  );
}

export interface DrawerContentProps {
  side?: DrawerSide;
  initialFocus?: UiDrawerContentProps["initialFocus"];
  finalFocus?: UiDrawerContentProps["finalFocus"];
  keepMounted?: boolean;
  container?: UiDrawerContentProps["container"];
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-drawer-content",
  imports: [UiDrawerBackdrop, UiDrawerContent],
  styles: [HOST],
  template: `
    <div *uiDrawerBackdrop class="ui-drawer__overlay"></div>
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
export class DrawerContent {
  readonly side = input<DrawerSide>("bottom");
  readonly initialFocus = input<UiDrawerContentProps["initialFocus"]>();
  readonly finalFocus = input<UiDrawerContentProps["finalFocus"]>();
  readonly keepMounted = input<boolean>();
  readonly container = input<UiDrawerContentProps["container"]>();
  readonly className = input("");
  readonly unstyled = input(false);

  private readonly portal = inject(DRAWER_PORTAL, { optional: true });

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-drawer__content", this.className()),
  );

  protected readonly star = computed<Partial<UiDrawerContentProps>>(() => ({
    initialFocus: this.initialFocus(),
    finalFocus: this.finalFocus(),
    keepMounted: this.keepMounted(),
    container: this.container() ?? this.portal?.()?.container,
  }));
}

export interface DrawerCloseProps {
  value?: string;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-drawer-close",
  imports: [UiDrawerClose],
  styles: [HOST],
  template: `
    <button
      uiDrawerClose
      type="button"
      [value]="value()"
      [attr.class]="rootClass()"
      (action)="onAction.emit($event)"
    >
      <ng-content />
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DrawerClose {
  readonly value = input<string>();
  readonly className = input("");
  readonly unstyled = input(false);
  readonly onAction = output<unknown>();
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-drawer__close", this.className()),
  );
}

export interface DrawerHandleProps {
  ariaLabel?: string;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-drawer-handle",
  imports: [UiDrawerHandle],
  styles: [HOST],
  template: `
    <button
      uiDrawerHandle
      type="button"
      [attr.class]="rootClass()"
      [attr.aria-label]="ariaLabel() ?? null"
    >
      <ng-content />
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DrawerHandle {
  readonly ariaLabel = input<string>();
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-drawer__handle", this.className()),
  );
}

export interface DrawerHeaderProps {
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-drawer-header",
  styles: [HOST],
  template: `<div [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DrawerHeader {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-drawer__header", this.className()),
  );
}

export interface DrawerFooterProps {
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-drawer-footer",
  styles: [HOST],
  template: `<div [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DrawerFooter {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-drawer__footer", this.className()),
  );
}

export interface DrawerTitleProps {
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-drawer-title",
  imports: [UiDrawerTitle],
  styles: [HOST],
  template: `<h2 uiDrawerTitle [attr.class]="rootClass()"><ng-content /></h2>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DrawerTitle {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-drawer__title", this.className()),
  );
}

export interface DrawerDescriptionProps {
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-drawer-description",
  imports: [UiDrawerDescription],
  styles: [HOST],
  template: `<p uiDrawerDescription [attr.class]="rootClass()"><ng-content /></p>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DrawerDescription {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-drawer__description", this.className()),
  );
}
