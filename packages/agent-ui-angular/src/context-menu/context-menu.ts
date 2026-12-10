import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import {
  Menu as UiMenu,
  MenuCheckboxItem as UiMenuCheckboxItem,
  MenuContent as UiMenuContent,
  MenuContextTrigger as UiMenuContextTrigger,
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
} from "@ui-sdk/angular/menu";
import type { MenuContentProps as UiMenuContentProps } from "@ui-sdk/angular/menu";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/context-menu/context-menu.css";

const HOST = ":where(:host) { display: contents; }";

export type ContextMenuVariant = "default" | "destructive";

export interface ContextMenuProps {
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
  selector: "dz-context-menu",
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
export class ContextMenu {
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

export interface ContextMenuTriggerProps {
  disabled?: boolean;
  payload?: unknown;
  controller?: unknown;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-context-menu-trigger",
  imports: [UiMenuContextTrigger],
  styles: [HOST],
  template: `
    <div
      uiMenuContextTrigger
      [attr.class]="rootClass()"
      [attr.data-disabled]="disabled() ? '' : null"
      [payload]="payload()"
      [controller]="controller()"
    >
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContextMenuTrigger {
  readonly disabled = input(false);
  readonly payload = input<any>();
  readonly controller = input<any>();
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-context-menu__trigger", this.className()),
  );
}

export interface ContextMenuContentProps {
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
  selector: "dz-context-menu-content",
  imports: [UiMenuContent],
  styles: [HOST],
  template: `<div *uiMenuContent="star()" [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContextMenuContent {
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
    this.unstyled() ? this.className() : cn("ui-context-menu__content", this.className()),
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

export interface ContextMenuGroupProps {
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-context-menu-group",
  imports: [UiMenuGroup],
  styles: [HOST],
  template: `<div uiMenuGroup [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContextMenuGroup {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-context-menu__group", this.className()),
  );
}

export interface ContextMenuLabelProps {
  inset?: boolean;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-context-menu-label",
  styles: [HOST],
  template: `<div [attr.class]="rootClass()" [attr.data-inset]="inset() ? 'true' : null">
    <ng-content />
  </div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContextMenuLabel {
  readonly inset = input(false);
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-context-menu__label", this.className()),
  );
}

export interface ContextMenuItemProps {
  value?: string;
  label?: string;
  disabled?: boolean;
  variant?: ContextMenuVariant;
  inset?: boolean;
  shortcut?: string;
  closeOnSelect?: boolean;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-context-menu-item",
  host: {
    "[class]": "rootClass()",
    "[attr.data-variant]": "unstyled() ? null : variant()",
    "[attr.data-inset]": "inset() ? 'true' : null",
  },
  hostDirectives: [
    {
      directive: UiMenuItem,
      inputs: ["value", "label", "disabled", "destructive", "shortcut", "closeOnSelect"],
      outputs: ["select: onSelect"],
    },
  ],
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContextMenuItem {
  readonly value = input<string>();
  readonly label = input<string>();
  readonly disabled = input(false);
  readonly variant = input<ContextMenuVariant>("default");
  readonly inset = input(false);
  readonly shortcut = input<string>();
  readonly closeOnSelect = input<boolean>();
  readonly className = input("");
  readonly unstyled = input(false);
  readonly onSelect = output<unknown>();

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-context-menu__item", this.className()),
  );
}

export interface ContextMenuCheckboxItemProps {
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
  selector: "dz-context-menu-checkbox-item",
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
    <span *uiMenuItemIndicator class="ui-context-menu__indicator"></span>
    <ng-content />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContextMenuCheckboxItem {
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
      : cn("ui-context-menu__item ui-context-menu__checkbox-item", this.className()),
  );
}

export interface ContextMenuRadioGroupProps {
  name?: string;
  value?: string | null;
  defaultValue?: string | null;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-context-menu-radio-group",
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
export class ContextMenuRadioGroup {
  readonly name = input<string>();
  readonly value = input<string | null>();
  readonly defaultValue = input<string | null>();
  readonly className = input("");
  readonly unstyled = input(false);
  readonly onValueChange = output<{ value: string }>();
  readonly onBeforeValueChange = output<unknown>();

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-context-menu__radio-group", this.className()),
  );
}

export interface ContextMenuRadioItemProps {
  value: string;
  label?: string;
  disabled?: boolean;
  closeOnSelect?: boolean;
  inset?: boolean;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-context-menu-radio-item",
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
    <span *uiMenuItemIndicator class="ui-context-menu__indicator"></span>
    <ng-content />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContextMenuRadioItem {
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
      : cn("ui-context-menu__item ui-context-menu__radio-item", this.className()),
  );
}

export interface ContextMenuSeparatorProps {
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-context-menu-separator",
  imports: [UiMenuSeparator],
  styles: [HOST],
  template: `<div uiMenuSeparator [attr.class]="rootClass()"></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContextMenuSeparator {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-context-menu__separator", this.className()),
  );
}

export interface ContextMenuShortcutProps {
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-context-menu-shortcut",
  imports: [UiMenuShortcut],
  styles: [HOST],
  template: `<span uiMenuShortcut [attr.class]="rootClass()"><ng-content /></span>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContextMenuShortcut {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-context-menu__shortcut", this.className()),
  );
}

export interface ContextMenuSubProps {
  open?: boolean;
  defaultOpen?: boolean;
  delay?: number;
  loop?: boolean;
  controller?: unknown;
  debug?: boolean;
}

@Component({
  selector: "dz-context-menu-sub",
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
export class ContextMenuSub {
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

export interface ContextMenuSubTriggerProps {
  disabled?: boolean;
  inset?: boolean;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-context-menu-sub-trigger",
  host: {
    "[class]": "rootClass()",
    "[attr.data-inset]": "inset() ? 'true' : null",
  },
  hostDirectives: [{ directive: UiMenuSubTrigger, inputs: ["disabled"] }],
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContextMenuSubTrigger {
  readonly disabled = input(false);
  readonly inset = input(false);
  readonly className = input("");
  readonly unstyled = input(false);

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-context-menu__sub-trigger", this.className()),
  );
}

export interface ContextMenuSubContentProps {
  side?: UiMenuContentProps["side"];
  align?: UiMenuContentProps["align"];
  sideOffset?: number;
  alignOffset?: number;
  collisionPadding?: number;
  arrowPadding?: number;
  anchor?: UiMenuContentProps["anchor"];
  finalFocus?: UiMenuContentProps["finalFocus"];
  keepMounted?: boolean;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-context-menu-sub-content",
  imports: [UiMenuSubContent],
  styles: [HOST],
  template: `<div *uiMenuSubContent="star()" [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContextMenuSubContent {
  readonly side = input<UiMenuContentProps["side"]>();
  readonly align = input<UiMenuContentProps["align"]>();
  readonly sideOffset = input<number>();
  readonly alignOffset = input<number>();
  readonly collisionPadding = input<number>();
  readonly arrowPadding = input<number>();
  readonly anchor = input<UiMenuContentProps["anchor"]>();
  readonly finalFocus = input<UiMenuContentProps["finalFocus"]>();
  readonly keepMounted = input<boolean>();
  readonly className = input("");
  readonly unstyled = input(false);

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-context-menu__sub-content", this.className()),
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
  }));
}
