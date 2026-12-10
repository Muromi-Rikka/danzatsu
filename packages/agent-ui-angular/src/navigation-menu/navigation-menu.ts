import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import {
  NavigationMenu as UiNavigationMenu,
  NavigationMenuContent as UiNavigationMenuContent,
  NavigationMenuIndicator as UiNavigationMenuIndicator,
  NavigationMenuItem as UiNavigationMenuItem,
  NavigationMenuLink as UiNavigationMenuLink,
  NavigationMenuList as UiNavigationMenuList,
  NavigationMenuTrigger as UiNavigationMenuTrigger,
  NavigationMenuViewport as UiNavigationMenuViewport,
} from "@ui-sdk/angular/navigation-menu";
import type {
  NavigationMenuContentProps as SdkNavigationMenuContentProps,
  NavigationMenuOptions,
  NavigationMenuViewportProps as SdkNavigationMenuViewportProps,
} from "@ui-sdk/angular/navigation-menu";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import type { CssStyle } from "../lib/css";
import "@danzatsu/agent-ui-core/css/navigation-menu/navigation-menu.css";

export interface NavigationMenuProps {
  debug?: boolean;
  /** The open item's value. Bind it with `[(value)]` to control the menu. */
  value?: string | null;
  defaultValue?: string | null;
  delay?: number;
  closeDelay?: number;
  openOnHover?: boolean;
  closeOnSelect?: boolean;
  orientation?: NavigationMenuOptions["orientation"];
  controller?: NavigationMenuOptions["controller"];
  container?: unknown;
  ariaLabel?: string;
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-navigation-menu",
  hostDirectives: [
    {
      directive: UiNavigationMenu,
      inputs: [
        "debug",
        "value",
        "defaultValue",
        "delay",
        "closeDelay",
        "openOnHover",
        "closeOnSelect",
        "orientation",
        "controller",
        "container",
      ],
      outputs: [
        "valueChange: onValueChange",
        "beforeValueChange: onBeforeValueChange",
        "openChangeComplete: onOpenChangeComplete",
      ],
    },
  ],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <nav
      role="navigation"
      [attr.class]="rootClass()"
      [attr.style]="styleText()"
      [attr.aria-label]="ariaLabel() ?? null"
    >
      <ng-content />
    </nav>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavigationMenu {
  readonly debug = input<boolean>();
  readonly value = input<string | null>();
  readonly defaultValue = input<string | null>();
  readonly delay = input<number>();
  readonly closeDelay = input<number>();
  readonly openOnHover = input<boolean>();
  readonly closeOnSelect = input<boolean>();
  readonly orientation = input<NavigationMenuOptions["orientation"]>();
  readonly controller = input<NavigationMenuOptions["controller"]>();
  readonly container = input<NavigationMenuOptions["container"]>();
  readonly ariaLabel = input<string>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});
  readonly onValueChange = output<string | null>();
  readonly onBeforeValueChange = output<unknown>();
  readonly onOpenChangeComplete = output<boolean>();

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-navigation-menu", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

export interface NavigationMenuListProps {
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-navigation-menu-list",
  imports: [UiNavigationMenuList],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <ul uiNavigationMenuList [attr.class]="rootClass()" [attr.style]="styleText()">
      <ng-content />
    </ul>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavigationMenuList {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-navigation-menu__list", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

export interface NavigationMenuItemProps {
  value?: string;
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-navigation-menu-item",
  hostDirectives: [{ directive: UiNavigationMenuItem, inputs: ["value"] }],
  styles: [":where(:host) { display: contents; }"],
  template: ` <li [attr.class]="rootClass()" [attr.style]="styleText()"><ng-content /></li> `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavigationMenuItem {
  readonly value = input<string>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-navigation-menu__item", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

export interface NavigationMenuTriggerProps {
  disabled?: boolean;
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-navigation-menu-trigger",
  imports: [UiNavigationMenuTrigger],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <button
      uiNavigationMenuTrigger
      type="button"
      [disabled]="disabled()"
      [attr.class]="rootClass()"
      [attr.style]="styleText()"
    >
      <ng-content />
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavigationMenuTrigger {
  readonly disabled = input<boolean>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-navigation-menu__trigger", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

export interface NavigationMenuContentProps {
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  sideOffset?: number;
  alignOffset?: number;
  collisionPadding?: number;
  arrowPadding?: number;
  anchor?: unknown;
  keepMounted?: boolean;
  hiddenUntilFound?: boolean;
  container?: unknown;
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-navigation-menu-content",
  imports: [UiNavigationMenuContent],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <ng-container
      *uiNavigationMenuContent="
        let content;
        side: side();
        align: align();
        sideOffset: sideOffset();
        alignOffset: alignOffset();
        collisionPadding: collisionPadding();
        arrowPadding: arrowPadding();
        anchor: anchor();
        keepMounted: keepMounted();
        hiddenUntilFound: hiddenUntilFound();
        container: container()
      "
    >
      <div [attr.class]="rootClass()" [attr.style]="styleText()"><ng-content /></div>
    </ng-container>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavigationMenuContent {
  readonly side = input<"top" | "right" | "bottom" | "left">();
  readonly align = input<"start" | "center" | "end">();
  readonly sideOffset = input<number>();
  readonly alignOffset = input<number>();
  readonly collisionPadding = input<number>();
  readonly arrowPadding = input<number>();
  readonly anchor = input<SdkNavigationMenuContentProps["anchor"]>();
  readonly keepMounted = input<boolean>();
  readonly hiddenUntilFound = input<boolean>();
  readonly container = input<SdkNavigationMenuContentProps["container"]>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-navigation-menu__content", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

export interface NavigationMenuLinkProps {
  href?: string;
  /** Sets `aria-current="page"` and `data-current`. */
  current?: boolean;
  closeOnSelect?: boolean;
  target?: string;
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-navigation-menu-link",
  imports: [UiNavigationMenuLink],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <a
      uiNavigationMenuLink
      [href]="href() ?? null"
      [target]="target() ?? null"
      [current]="current()"
      [closeOnSelect]="closeOnSelect()"
      [attr.class]="rootClass()"
      [attr.style]="styleText()"
    >
      <ng-content />
    </a>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavigationMenuLink {
  readonly href = input<string>();
  readonly current = input<boolean>();
  readonly closeOnSelect = input<boolean>();
  readonly target = input<string>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-navigation-menu__link", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

export interface NavigationMenuIndicatorProps {
  followHover?: boolean;
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-navigation-menu-indicator",
  imports: [UiNavigationMenuIndicator],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      uiNavigationMenuIndicator
      [followHover]="followHover()"
      [attr.class]="rootClass()"
      [attr.style]="styleText()"
    ></div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavigationMenuIndicator {
  readonly followHover = input<boolean>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-navigation-menu__indicator", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

export interface NavigationMenuViewportProps {
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  sideOffset?: number;
  alignOffset?: number;
  collisionPadding?: number;
  arrowPadding?: number;
  anchor?: unknown;
  container?: unknown;
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-navigation-menu-viewport",
  imports: [UiNavigationMenuViewport],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      uiNavigationMenuViewport
      [side]="side()"
      [align]="align()"
      [sideOffset]="sideOffset()"
      [alignOffset]="alignOffset()"
      [collisionPadding]="collisionPadding()"
      [arrowPadding]="arrowPadding()"
      [anchor]="anchor()"
      [container]="container()"
      [attr.class]="rootClass()"
      [attr.style]="styleText()"
    ></div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavigationMenuViewport {
  readonly side = input<"top" | "right" | "bottom" | "left">();
  readonly align = input<"start" | "center" | "end">();
  readonly sideOffset = input<number>();
  readonly alignOffset = input<number>();
  readonly collisionPadding = input<number>();
  readonly arrowPadding = input<number>();
  readonly anchor = input<SdkNavigationMenuViewportProps["anchor"]>();
  readonly container = input<SdkNavigationMenuViewportProps["container"]>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-navigation-menu__viewport", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}
