import {
  ChangeDetectionStrategy,
  Component,
  InjectionToken,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from "@angular/core";
import { Menubar as UiMenubar } from "@ui-sdk/angular/menubar";
import {
  Menu as UiMenu,
  MenuCheckboxItem as UiMenuCheckboxItem,
  MenuContent as UiMenuContent,
  MenuGroup as UiMenuGroup,
  MenuItem as UiMenuItem,
  MenuItemIndicator as UiMenuItemIndicator,
  MenuRadioGroup as UiMenuRadioGroup,
  MenuRadioItem as UiMenuRadioItem,
  MenuSeparator as UiMenuSeparator,
  MenuShortcut as UiMenuShortcut,
  MenuSub as UiMenuSub,
  MenuSubTrigger as UiMenuSubTrigger,
  MenuTrigger as UiMenuTrigger,
} from "@ui-sdk/angular/menu";
import type { MenuContentProps, MenuOptions } from "@ui-sdk/angular/menu";
import type { WritableSignal } from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/menubar/menubar.css";

export type MenubarVariant = "default" | "destructive";

type PopupContainer = Element | DocumentFragment | null | undefined;

export interface MenubarProps {
  orientation?: "horizontal" | "vertical";
  loop?: boolean;
  disabled?: boolean;
  modal?: MenuOptions["modal"];
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-menubar",
  hostDirectives: [
    {
      directive: UiMenubar,
      inputs: ["orientation", "loop", "disabled", "modal", "controller", "debug"],
    },
  ],
  styles: [":where(:host) { display: contents; }"],
  template: `<div role="menubar" [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Menubar {
  readonly orientation = input<"horizontal" | "vertical">();
  readonly loop = input<boolean>();
  readonly disabled = input<boolean>();
  readonly modal = input<MenuOptions["modal"]>();
  readonly controller = input<MenuOptions["controller"]>();
  readonly debug = input<boolean>();
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-menubar", this.className()),
  );
}

const MENUBAR_PORTAL = new InjectionToken<WritableSignal<PopupContainer>>("DZ_MENUBAR_PORTAL");

export interface MenubarPortalProps {
  container?: PopupContainer;
}

@Component({
  selector: "dz-menubar-portal",
  providers: [{ provide: MENUBAR_PORTAL, useFactory: () => signal<PopupContainer>(undefined) }],
  styles: [":where(:host) { display: contents; }"],
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenubarPortal {
  readonly container = input<PopupContainer>();
  private readonly target = inject(MENUBAR_PORTAL);

  constructor() {
    effect(() => this.target.set(this.container()));
  }
}

export interface MenubarMenuProps {
  open?: boolean;
  defaultOpen?: boolean;
  modal?: MenuOptions["modal"];
  container?: PopupContainer;
  loop?: boolean;
  delay?: number;
  dismissible?: boolean;
  items?: MenuOptions["items"];
  itemShortcuts?: boolean;
  presentation?: MenuOptions["presentation"];
  controller?: MenuOptions["controller"];
  pendingAnnouncement?: MenuOptions["pendingAnnouncement"];
}

@Component({
  selector: "dz-menubar-menu",
  hostDirectives: [
    {
      directive: UiMenu,
      inputs: [
        "open",
        "defaultOpen",
        "pendingAnnouncement",
        "items",
        "itemShortcuts",
        "loop",
        "delay",
        "presentation",
        "controller",
        "modal",
        "dismissible",
        "container",
        "debug",
      ],
      outputs: [
        "openChange: onOpenChange",
        "beforeOpenChange: onBeforeOpenChange",
        "openChangeComplete: onOpenChangeComplete",
        "payloadChange: onPayloadChange",
        "beforePayloadChange: onBeforePayloadChange",
        "action: onAction",
        "checkedChange: onCheckedChange",
        "valueChange: onValueChange",
        "dismissAttempt: onDismissAttempt",
      ],
    },
  ],
  styles: [":where(:host) { display: contents; }"],
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenubarMenu {
  readonly open = input<boolean>();
  readonly defaultOpen = input<boolean>();
  readonly pendingAnnouncement = input<MenuOptions["pendingAnnouncement"]>();
  readonly items = input<MenuOptions["items"]>();
  readonly itemShortcuts = input<boolean>();
  readonly loop = input<boolean>();
  readonly delay = input<number>();
  readonly presentation = input<MenuOptions["presentation"]>();
  readonly controller = input<MenuOptions["controller"]>();
  readonly modal = input<MenuOptions["modal"]>();
  readonly dismissible = input<boolean>();
  readonly container = input<PopupContainer>();
  readonly debug = input<boolean>();
}

export interface MenubarTriggerProps {
  disabled?: boolean;
  focusableWhenDisabled?: boolean;
  shortcut?: string;
  payload?: unknown;
  controller?: unknown;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-menubar-trigger",
  imports: [UiMenuTrigger],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <button
      uiMenuTrigger
      type="button"
      [attr.class]="rootClass()"
      [disabled]="disabled()"
      [focusableWhenDisabled]="focusableWhenDisabled()"
      [shortcut]="shortcut()"
      [payload]="payload()"
      [controller]="controller()"
    >
      <ng-content />
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenubarTrigger {
  readonly disabled = input<boolean>();
  readonly focusableWhenDisabled = input<boolean>();
  readonly shortcut = input<string>();
  readonly payload = input<any>();
  readonly controller = input<any>();
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-menubar__trigger", this.className()),
  );
}

export interface MenubarContentProps {
  side?: MenuContentProps["side"];
  align?: MenuContentProps["align"];
  sideOffset?: number;
  alignOffset?: number;
  collisionPadding?: number;
  arrowPadding?: number;
  anchor?: MenuContentProps["anchor"];
  finalFocus?: MenuContentProps["finalFocus"];
  keepMounted?: boolean;
  container?: PopupContainer;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-menubar-content",
  imports: [UiMenuContent],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      uiMenuContent
      [attr.class]="rootClass()"
      [side]="side()"
      [align]="align()"
      [sideOffset]="sideOffset()"
      [alignOffset]="alignOffset()"
      [collisionPadding]="collisionPadding()"
      [arrowPadding]="arrowPadding()"
      [anchor]="anchor()"
      [finalFocus]="finalFocus()"
      [keepMounted]="keepMounted()"
      [container]="containerValue()"
    >
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenubarContent {
  readonly side = input<MenuContentProps["side"]>();
  readonly align = input<MenuContentProps["align"]>();
  readonly sideOffset = input<number>();
  readonly alignOffset = input<number>();
  readonly collisionPadding = input<number>();
  readonly arrowPadding = input<number>();
  readonly anchor = input<MenuContentProps["anchor"]>();
  readonly finalFocus = input<MenuContentProps["finalFocus"]>();
  readonly keepMounted = input<boolean>();
  readonly container = input<PopupContainer>();
  readonly className = input("");
  readonly unstyled = input(false);
  private readonly portal = inject(MENUBAR_PORTAL, { optional: true });
  protected readonly containerValue = computed(() => this.container() ?? this.portal?.());
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-menubar__content", this.className()),
  );
}

export interface MenubarGroupProps {
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-menubar-group",
  imports: [UiMenuGroup],
  styles: [":where(:host) { display: contents; }"],
  template: `<div uiMenuGroup [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenubarGroup {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-menubar__group", this.className()),
  );
}

export interface MenubarLabelProps {
  inset?: boolean;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-menubar-label",
  styles: [":where(:host) { display: contents; }"],
  template: `<div [attr.class]="rootClass()" [attr.data-inset]="inset() ? 'true' : null">
    <ng-content />
  </div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenubarLabel {
  readonly inset = input<boolean>();
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-menubar__label", this.className()),
  );
}

export interface MenubarItemProps {
  value?: string;
  variant?: MenubarVariant;
  inset?: boolean;
  disabled?: boolean;
  closeOnSelect?: boolean;
  shortcut?: string;
  label?: string;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-menubar-item",
  imports: [UiMenuItem],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      uiMenuItem
      [attr.class]="rootClass()"
      [value]="value()"
      [label]="label()"
      [disabled]="disabled()"
      [destructive]="variant() === 'destructive'"
      [closeOnSelect]="closeOnSelect()"
      [shortcut]="shortcut()"
      [attr.data-variant]="unstyled() ? null : variant()"
      [attr.data-inset]="inset() ? 'true' : null"
      (select)="onSelect.emit($event)"
    >
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenubarItem {
  readonly value = input<string>();
  readonly variant = input<MenubarVariant>("default");
  readonly inset = input<boolean>();
  readonly disabled = input<boolean>();
  readonly closeOnSelect = input<boolean>();
  readonly shortcut = input<string>();
  readonly label = input<string>();
  readonly className = input("");
  readonly unstyled = input(false);
  readonly onSelect = output<unknown>();
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-menubar__item", this.className()),
  );
}

export interface MenubarCheckboxItemProps {
  value: string;
  label?: string;
  disabled?: boolean;
  checked?: boolean;
  defaultChecked?: boolean;
  closeOnSelect?: boolean;
  inset?: boolean;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-menubar-checkbox-item",
  imports: [UiMenuCheckboxItem, UiMenuItemIndicator],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      uiMenuCheckboxItem
      [attr.class]="rootClass()"
      [value]="value()"
      [label]="label()"
      [disabled]="disabled()"
      [checked]="checked()"
      [defaultChecked]="defaultChecked()"
      [closeOnSelect]="closeOnSelect()"
      [attr.data-inset]="inset() ? 'true' : null"
      (checkedChange)="onCheckedChange.emit($event)"
      (beforeCheckedChange)="onBeforeCheckedChange.emit($event)"
    >
      <span uiMenuItemIndicator class="ui-menubar__indicator"></span>
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenubarCheckboxItem {
  readonly value = input.required<string>();
  readonly label = input<string>();
  readonly disabled = input<boolean>();
  readonly checked = input<boolean>();
  readonly defaultChecked = input<boolean>();
  readonly closeOnSelect = input<boolean>();
  readonly inset = input<boolean>();
  readonly className = input("");
  readonly unstyled = input(false);
  readonly onCheckedChange = output<{ checked: boolean }>();
  readonly onBeforeCheckedChange = output<unknown>();
  protected readonly rootClass = computed(() =>
    this.unstyled()
      ? this.className()
      : cn("ui-menubar__item ui-menubar__checkbox-item", this.className()),
  );
}

export interface MenubarRadioGroupProps {
  name?: string;
  value?: string | null;
  defaultValue?: string | null;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-menubar-radio-group",
  hostDirectives: [
    {
      directive: UiMenuRadioGroup,
      inputs: ["name", "value", "defaultValue"],
      outputs: ["valueChange: onValueChange", "beforeValueChange: onBeforeValueChange"],
    },
  ],
  host: { "[class]": "rootClass()" },
  styles: [":where(:host) { display: block; }"],
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenubarRadioGroup {
  readonly name = input<string>();
  readonly value = input<string | null>();
  readonly defaultValue = input<string | null>();
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-menubar__radio-group", this.className()),
  );
}

export interface MenubarRadioItemProps {
  value: string;
  label?: string;
  disabled?: boolean;
  inset?: boolean;
  closeOnSelect?: boolean;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-menubar-radio-item",
  imports: [UiMenuRadioItem, UiMenuItemIndicator],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      uiMenuRadioItem
      [attr.class]="rootClass()"
      [value]="value()"
      [label]="label()"
      [disabled]="disabled()"
      [closeOnSelect]="closeOnSelect()"
      [attr.data-inset]="inset() ? 'true' : null"
    >
      <span uiMenuItemIndicator class="ui-menubar__indicator"></span>
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenubarRadioItem {
  readonly value = input.required<string>();
  readonly label = input<string>();
  readonly disabled = input<boolean>();
  readonly inset = input<boolean>();
  readonly closeOnSelect = input<boolean>(true);
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled()
      ? this.className()
      : cn("ui-menubar__item ui-menubar__radio-item", this.className()),
  );
}

export interface MenubarSeparatorProps {
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-menubar-separator",
  imports: [UiMenuSeparator],
  styles: [":where(:host) { display: contents; }"],
  template: `<div uiMenuSeparator [attr.class]="rootClass()"></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenubarSeparator {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-menubar__separator", this.className()),
  );
}

export interface MenubarShortcutProps {
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-menubar-shortcut",
  imports: [UiMenuShortcut],
  styles: [":where(:host) { display: contents; }"],
  template: `<span uiMenuShortcut [attr.class]="rootClass()"><ng-content /></span>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenubarShortcut {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-menubar__shortcut", this.className()),
  );
}

export interface MenubarSubProps {
  open?: boolean;
  defaultOpen?: boolean;
  delay?: number;
  loop?: boolean;
  controller?: MenuOptions["controller"];
}

@Component({
  selector: "dz-menubar-sub",
  hostDirectives: [
    {
      directive: UiMenuSub,
      inputs: ["open", "defaultOpen", "delay", "loop", "controller", "debug"],
      outputs: [
        "openChange: onOpenChange",
        "beforeOpenChange: onBeforeOpenChange",
        "openChangeComplete: onOpenChangeComplete",
      ],
    },
  ],
  styles: [":where(:host) { display: contents; }"],
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenubarSub {
  readonly open = input<boolean>();
  readonly defaultOpen = input<boolean>();
  readonly delay = input<number>();
  readonly loop = input<boolean>();
  readonly controller = input<MenuOptions["controller"]>();
  readonly debug = input<boolean>();
}

export interface MenubarSubTriggerProps {
  disabled?: boolean;
  inset?: boolean;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-menubar-sub-trigger",
  imports: [UiMenuSubTrigger],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      uiMenuSubTrigger
      [attr.class]="rootClass()"
      [disabled]="disabled()"
      [attr.data-inset]="inset() ? 'true' : null"
    >
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenubarSubTrigger {
  readonly disabled = input<boolean>();
  readonly inset = input<boolean>();
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-menubar__sub-trigger", this.className()),
  );
}

export interface MenubarSubContentProps {
  side?: MenuContentProps["side"];
  align?: MenuContentProps["align"];
  sideOffset?: number;
  alignOffset?: number;
  collisionPadding?: number;
  arrowPadding?: number;
  anchor?: MenuContentProps["anchor"];
  finalFocus?: MenuContentProps["finalFocus"];
  keepMounted?: boolean;
  container?: PopupContainer;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-menubar-sub-content",
  imports: [UiMenuContent],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      uiMenuSubContent
      [attr.class]="rootClass()"
      [side]="side()"
      [align]="align()"
      [sideOffset]="sideOffset()"
      [alignOffset]="alignOffset()"
      [collisionPadding]="collisionPadding()"
      [arrowPadding]="arrowPadding()"
      [anchor]="anchor()"
      [finalFocus]="finalFocus()"
      [keepMounted]="keepMounted()"
      [container]="container()"
    >
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenubarSubContent {
  readonly side = input<MenuContentProps["side"]>();
  readonly align = input<MenuContentProps["align"]>();
  readonly sideOffset = input<number>();
  readonly alignOffset = input<number>();
  readonly collisionPadding = input<number>();
  readonly arrowPadding = input<number>();
  readonly anchor = input<MenuContentProps["anchor"]>();
  readonly finalFocus = input<MenuContentProps["finalFocus"]>();
  readonly keepMounted = input<boolean>();
  readonly container = input<PopupContainer>();
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-menubar__sub-content", this.className()),
  );
}
