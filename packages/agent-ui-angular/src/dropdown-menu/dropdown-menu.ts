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
  MenuSubContent as UiMenuSubContent,
  MenuSubTrigger as UiMenuSubTrigger,
  MenuTrigger as UiMenuTrigger,
} from "@ui-sdk/angular/menu";
import type { MenuContentProps as UiMenuContentProps } from "@ui-sdk/angular/menu";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/dropdown-menu/dropdown-menu.css";

const HOST = ":where(:host) { display: contents; }";

export type DropdownMenuVariant = "default" | "destructive";

export interface DropdownMenuProps {
  open?: boolean;
  defaultOpen?: boolean;
  modal?: boolean;
  dismissible?: boolean;
  items?: unknown;
  itemShortcuts?: boolean;
  loop?: boolean;
  delay?: number;
  presentation?: "popover" | "sheet" | "auto";
  pendingAnnouncement?: string;
  controller?: unknown;
  debug?: boolean;
  container?: UiMenuContentProps["container"];
}

@Component({
  selector: "dz-dropdown-menu",
  hostDirectives: [
    {
      directive: UiMenu,
      inputs: [
        "debug",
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
  styles: [HOST],
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DropdownMenu {
  readonly open = input<boolean>();
  readonly defaultOpen = input<boolean>();
  readonly modal = input<boolean>();
  readonly dismissible = input<boolean>();
  readonly items = input<any>();
  readonly itemShortcuts = input<boolean>();
  readonly loop = input<boolean>();
  readonly delay = input<number>();
  readonly presentation = input<"popover" | "sheet" | "auto">();
  readonly pendingAnnouncement = input<string>();
  readonly controller = input<any>();
  readonly debug = input<boolean>();
  readonly container = input<UiMenuContentProps["container"]>();
  readonly onOpenChange = output<boolean>();
  readonly onBeforeOpenChange = output<unknown>();
  readonly onOpenChangeComplete = output<boolean>();
  readonly onPayloadChange = output<unknown>();
  readonly onBeforePayloadChange = output<unknown>();
  readonly onAction = output<{ value: string }>();
  readonly onCheckedChange = output<{ checked: boolean }>();
  readonly onValueChange = output<{ value: string }>();
  readonly onDismissAttempt = output<unknown>();
}

type DropdownMenuPortalDefaults = {
  container?: UiMenuContentProps["container"];
};

const DROPDOWN_MENU_PORTAL = new InjectionToken<WritableSignal<DropdownMenuPortalDefaults>>(
  "dz-dropdown-menu-portal",
);

export interface DropdownMenuPortalProps {
  container?: UiMenuContentProps["container"];
}

@Component({
  selector: "dz-dropdown-menu-portal",
  styles: [HOST],
  template: "<ng-content />",
  providers: [
    { provide: DROPDOWN_MENU_PORTAL, useFactory: () => signal<DropdownMenuPortalDefaults>({}) },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DropdownMenuPortal {
  readonly container = input<UiMenuContentProps["container"]>();

  constructor() {
    const defaults = inject(DROPDOWN_MENU_PORTAL);
    effect(() => {
      defaults.set({ container: this.container() });
    });
  }
}

export interface DropdownMenuTriggerProps {
  disabled?: boolean;
  focusableWhenDisabled?: boolean;
  payload?: unknown;
  shortcut?: string;
  controller?: unknown;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-dropdown-menu-trigger",
  imports: [UiMenuTrigger],
  styles: [HOST],
  template: `
    <button
      uiMenuTrigger
      type="button"
      [attr.class]="rootClass()"
      [disabled]="disabled()"
      [focusableWhenDisabled]="focusableWhenDisabled()"
      [payload]="payload()"
      [shortcut]="shortcut()"
      [controller]="controller()"
    >
      <ng-content />
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DropdownMenuTrigger {
  readonly disabled = input(false);
  readonly focusableWhenDisabled = input(false);
  readonly payload = input<any>();
  readonly shortcut = input<string>();
  readonly controller = input<any>();
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-dropdown-menu__trigger", this.className()),
  );
}

export interface DropdownMenuContentProps {
  side?: UiMenuContentProps["side"];
  align?: UiMenuContentProps["align"];
  sideOffset?: number;
  alignOffset?: number;
  collisionPadding?: number;
  arrowPadding?: number;
  anchor?: UiMenuContentProps["anchor"];
  finalFocus?: UiMenuContentProps["finalFocus"];
  keepMounted?: boolean;
  container?: UiMenuContentProps["container"];
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-dropdown-menu-content",
  imports: [UiMenuContent],
  styles: [HOST],
  template: `<div *uiMenuContent="star()" [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DropdownMenuContent {
  readonly side = input<UiMenuContentProps["side"]>();
  readonly align = input<UiMenuContentProps["align"]>();
  readonly sideOffset = input<number>(4);
  readonly alignOffset = input<number>();
  readonly collisionPadding = input<number>();
  readonly arrowPadding = input<number>();
  readonly anchor = input<UiMenuContentProps["anchor"]>();
  readonly finalFocus = input<UiMenuContentProps["finalFocus"]>();
  readonly keepMounted = input<boolean>();
  readonly container = input<UiMenuContentProps["container"]>();
  readonly className = input("");
  readonly unstyled = input(false);

  private readonly portal = inject(DROPDOWN_MENU_PORTAL, { optional: true });

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-dropdown-menu__content", this.className()),
  );

  protected readonly star = computed<Partial<UiMenuContentProps>>(() => ({
    side: this.side(),
    align: this.align(),
    sideOffset: this.sideOffset(),
    alignOffset: this.alignOffset(),
    collisionPadding: this.collisionPadding(),
    arrowPadding: this.arrowPadding(),
    anchor: this.anchor(),
    finalFocus: this.finalFocus(),
    keepMounted: this.keepMounted(),
    container: this.container() ?? this.portal?.()?.container,
  }));
}

export interface DropdownMenuGroupProps {
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-dropdown-menu-group",
  imports: [UiMenuGroup],
  styles: [HOST],
  template: `<div uiMenuGroup [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DropdownMenuGroup {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-dropdown-menu__group", this.className()),
  );
}

export interface DropdownMenuLabelProps {
  inset?: boolean;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-dropdown-menu-label",
  styles: [HOST],
  template: `<div [attr.class]="rootClass()" [attr.data-inset]="inset() ? 'true' : null">
    <ng-content />
  </div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DropdownMenuLabel {
  readonly inset = input(false);
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-dropdown-menu__label", this.className()),
  );
}

export interface DropdownMenuItemProps {
  value?: string;
  label?: string;
  disabled?: boolean;
  variant?: DropdownMenuVariant;
  inset?: boolean;
  shortcut?: string;
  closeOnSelect?: boolean;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-dropdown-menu-item",
  imports: [UiMenuItem],
  styles: [HOST],
  template: `
    <div
      uiMenuItem
      [attr.class]="rootClass()"
      [value]="value()"
      [label]="label()"
      [disabled]="disabled()"
      [destructive]="variant() === 'destructive'"
      [shortcut]="shortcut()"
      [closeOnSelect]="closeOnSelect()"
      [attr.data-variant]="unstyled() ? null : variant()"
      [attr.data-inset]="inset() ? 'true' : null"
      (select)="onSelect.emit($event)"
    >
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DropdownMenuItem {
  readonly value = input<string>();
  readonly label = input<string>();
  readonly disabled = input(false);
  readonly variant = input<DropdownMenuVariant>("default");
  readonly inset = input(false);
  readonly shortcut = input<string>();
  readonly closeOnSelect = input<boolean>();
  readonly className = input("");
  readonly unstyled = input(false);
  readonly onSelect = output<unknown>();

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-dropdown-menu__item", this.className()),
  );
}

export interface DropdownMenuCheckboxItemProps {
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
  selector: "dz-dropdown-menu-checkbox-item",
  host: {
    "[class]": "rootClass()",
    "[attr.data-inset]": "inset() ? 'true' : null",
  },
  hostDirectives: [
    {
      directive: UiMenuCheckboxItem,
      inputs: ["value", "label", "disabled", "checked", "defaultChecked", "closeOnSelect"],
      outputs: ["checkedChange: onCheckedChange", "beforeCheckedChange: onBeforeCheckedChange"],
    },
  ],
  imports: [UiMenuItemIndicator],
  template: `
    <span *uiMenuItemIndicator class="ui-dropdown-menu__indicator"></span>
    <ng-content />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DropdownMenuCheckboxItem {
  readonly value = input.required<string>();
  readonly label = input<string>();
  readonly disabled = input(false);
  readonly checked = input<boolean>();
  readonly defaultChecked = input<boolean>();
  readonly closeOnSelect = input<boolean>();
  readonly inset = input(false);
  readonly className = input("");
  readonly unstyled = input(false);
  readonly onCheckedChange = output<{ checked: boolean }>();
  readonly onBeforeCheckedChange = output<unknown>();

  protected readonly rootClass = computed(() =>
    this.unstyled()
      ? this.className()
      : cn("ui-dropdown-menu__item ui-dropdown-menu__checkbox-item", this.className()),
  );
}

export interface DropdownMenuRadioGroupProps {
  name?: string;
  value?: string | null;
  defaultValue?: string | null;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-dropdown-menu-radio-group",
  host: { "[class]": "rootClass()" },
  hostDirectives: [
    {
      directive: UiMenuRadioGroup,
      inputs: ["name", "value", "defaultValue"],
      outputs: ["valueChange: onValueChange", "beforeValueChange: onBeforeValueChange"],
    },
  ],
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DropdownMenuRadioGroup {
  readonly name = input<string>();
  readonly value = input<string | null>();
  readonly defaultValue = input<string | null>();
  readonly className = input("");
  readonly unstyled = input(false);
  readonly onValueChange = output<{ value: string }>();
  readonly onBeforeValueChange = output<unknown>();

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-dropdown-menu__radio-group", this.className()),
  );
}

export interface DropdownMenuRadioItemProps {
  value: string;
  label?: string;
  disabled?: boolean;
  closeOnSelect?: boolean;
  inset?: boolean;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-dropdown-menu-radio-item",
  host: {
    "[class]": "rootClass()",
    "[attr.data-inset]": "inset() ? 'true' : null",
  },
  hostDirectives: [
    {
      directive: UiMenuRadioItem,
      inputs: ["value", "label", "disabled", "closeOnSelect"],
    },
  ],
  imports: [UiMenuItemIndicator],
  template: `
    <span *uiMenuItemIndicator class="ui-dropdown-menu__indicator"></span>
    <ng-content />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DropdownMenuRadioItem {
  readonly value = input.required<string>();
  readonly label = input<string>();
  readonly disabled = input(false);
  readonly closeOnSelect = input<boolean>(true);
  readonly inset = input(false);
  readonly className = input("");
  readonly unstyled = input(false);

  protected readonly rootClass = computed(() =>
    this.unstyled()
      ? this.className()
      : cn("ui-dropdown-menu__item ui-dropdown-menu__radio-item", this.className()),
  );
}

export interface DropdownMenuSeparatorProps {
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-dropdown-menu-separator",
  imports: [UiMenuSeparator],
  styles: [HOST],
  template: `<div uiMenuSeparator [attr.class]="rootClass()"></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DropdownMenuSeparator {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-dropdown-menu__separator", this.className()),
  );
}

export interface DropdownMenuShortcutProps {
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-dropdown-menu-shortcut",
  imports: [UiMenuShortcut],
  styles: [HOST],
  template: `<span uiMenuShortcut [attr.class]="rootClass()"><ng-content /></span>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DropdownMenuShortcut {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-dropdown-menu__shortcut", this.className()),
  );
}

export interface DropdownMenuSubProps {
  open?: boolean;
  defaultOpen?: boolean;
  delay?: number;
  loop?: boolean;
  controller?: unknown;
  debug?: boolean;
}

@Component({
  selector: "dz-dropdown-menu-sub",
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
  styles: [HOST],
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DropdownMenuSub {
  readonly open = input<boolean>();
  readonly defaultOpen = input<boolean>();
  readonly delay = input<number>();
  readonly loop = input<boolean>();
  readonly controller = input<any>();
  readonly debug = input<boolean>();
  readonly onOpenChange = output<boolean>();
  readonly onBeforeOpenChange = output<unknown>();
  readonly onOpenChangeComplete = output<boolean>();
}

export interface DropdownMenuSubTriggerProps {
  disabled?: boolean;
  inset?: boolean;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-dropdown-menu-sub-trigger",
  host: {
    "[class]": "rootClass()",
    "[attr.data-inset]": "inset() ? 'true' : null",
  },
  hostDirectives: [{ directive: UiMenuSubTrigger, inputs: ["disabled"] }],
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DropdownMenuSubTrigger {
  readonly disabled = input(false);
  readonly inset = input(false);
  readonly className = input("");
  readonly unstyled = input(false);

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-dropdown-menu__sub-trigger", this.className()),
  );
}

export interface DropdownMenuSubContentProps {
  side?: UiMenuContentProps["side"];
  align?: UiMenuContentProps["align"];
  sideOffset?: number;
  alignOffset?: number;
  collisionPadding?: number;
  arrowPadding?: number;
  anchor?: UiMenuContentProps["anchor"];
  finalFocus?: UiMenuContentProps["finalFocus"];
  keepMounted?: boolean;
  container?: UiMenuContentProps["container"];
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-dropdown-menu-sub-content",
  imports: [UiMenuSubContent],
  styles: [HOST],
  template: `<div *uiMenuSubContent="star()" [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DropdownMenuSubContent {
  readonly side = input<UiMenuContentProps["side"]>();
  readonly align = input<UiMenuContentProps["align"]>();
  readonly sideOffset = input<number>();
  readonly alignOffset = input<number>();
  readonly collisionPadding = input<number>();
  readonly arrowPadding = input<number>();
  readonly anchor = input<UiMenuContentProps["anchor"]>();
  readonly finalFocus = input<UiMenuContentProps["finalFocus"]>();
  readonly keepMounted = input<boolean>();
  readonly container = input<UiMenuContentProps["container"]>();
  readonly className = input("");
  readonly unstyled = input(false);

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-dropdown-menu__sub-content", this.className()),
  );

  protected readonly star = computed<Partial<UiMenuContentProps>>(() => ({
    side: this.side(),
    align: this.align(),
    sideOffset: this.sideOffset(),
    alignOffset: this.alignOffset(),
    collisionPadding: this.collisionPadding(),
    arrowPadding: this.arrowPadding(),
    anchor: this.anchor(),
    finalFocus: this.finalFocus(),
    keepMounted: this.keepMounted(),
    container: this.container(),
  }));
}
