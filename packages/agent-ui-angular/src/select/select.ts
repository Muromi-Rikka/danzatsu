import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import {
  Select as UiSelect,
  SelectContent as UiSelectContent,
  SelectGroup as UiSelectGroup,
  SelectGroupLabel as UiSelectGroupLabel,
  SelectItem as UiSelectItem,
  SelectItemIndicator as UiSelectItemIndicator,
  SelectSeparator as UiSelectSeparator,
  SelectTrigger as UiSelectTrigger,
  SelectValue as UiSelectValue,
} from "@ui-sdk/angular/select";
import type {
  ListData,
  SelectContentProps as UiSelectContentProps,
  SelectItemProps as UiSelectItemProps,
} from "@ui-sdk/angular/select";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/select/select.css";

export type SelectTriggerSize = "default" | "sm";

export interface SelectProps {
  /** Single selection only; the multi-select form is out of scope. */
  multiple?: false;
  /** The selected value when controlled; `null` selects nothing. */
  value?: string | null;
  /** The value selected at first when uncontrolled. */
  defaultValue?: string | null;
  /** Runs when a person, a form reset or a controller changes the value. */
  onValueChange?: (value: string | null) => void;
  /** The options the popup lists, with their labels. */
  items?: ListData;
  /** Whether the popup is open when controlled. */
  open?: boolean;
  /** Whether the popup is open at first. */
  defaultOpen?: boolean;
  /** Runs when the popup opens or closes. */
  onOpenChange?: (open: boolean) => void;
  /** Prevents interaction. */
  disabled?: boolean;
  /** Requires a value before the form submits. */
  required?: boolean;
  /** The submitted field name. */
  name?: string;
  /** Renders the popup into this element. */
  container?: Element | DocumentFragment | null;
}

/**
 * shadcn-shaped select on the ui-sdk select behavior: roving highlight in the
 * list, typeahead, and `aria-activedescendant` come from `@ui-sdk/angular`.
 */
@Component({
  selector: "dz-select",
  hostDirectives: [
    {
      directive: UiSelect,
      inputs: [
        "value",
        "defaultValue",
        "open",
        "defaultOpen",
        "multiple",
        "items",
        "disabled",
        "required",
        "name",
        "container",
      ],
      outputs: [
        "valueChange: onValueChange",
        "openChange: onOpenChange",
        "beforeValueChange: onBeforeValueChange",
      ],
    },
  ],
  styles: [":where(:host) { display: contents; }"],
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Select {
  readonly multiple = input<boolean>();
  readonly value = input<string | null>();
  readonly defaultValue = input<string | null>();
  readonly onValueChange = output<string | null>();
  readonly onBeforeValueChange = output<unknown>();
  readonly items = input<ListData>();
  readonly open = input<boolean>();
  readonly defaultOpen = input<boolean>();
  readonly onOpenChange = output<boolean>();
  readonly disabled = input<boolean>();
  readonly required = input<boolean>();
  readonly name = input<string>();
  readonly container = input<Element | DocumentFragment | null>();
}

export interface SelectTriggerProps {
  /** Control height; rendered as `data-size`. */
  size?: SelectTriggerSize;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
  disabled?: boolean;
}

@Component({
  selector: "dz-select-trigger",
  imports: [UiSelectTrigger],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <button
      uiSelectTrigger
      type="button"
      [attr.class]="rootClass()"
      [attr.data-size]="unstyled() ? null : size()"
      [disabled]="disabled()"
      [attr.aria-label]="ariaLabel() ?? null"
    >
      <ng-content />
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SelectTrigger {
  readonly size = input<SelectTriggerSize>("default");
  readonly unstyled = input(false);
  readonly className = input("");
  readonly disabled = input(false);
  readonly ariaLabel = input<string>(undefined, { alias: "aria-label" });

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-select__trigger", this.className()),
  );
}

export interface SelectValueProps {
  placeholder?: string;
  maxLabels?: number;
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-select-value",
  imports: [UiSelectValue],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <span
      uiSelectValue
      [attr.class]="rootClass()"
      [placeholder]="placeholder()"
      [maxLabels]="maxLabels()"
      ><ng-content
    /></span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SelectValue {
  readonly placeholder = input<string>();
  readonly maxLabels = input<number>();
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-select__value", this.className()),
  );
}

export interface SelectContentProps {
  side?: UiSelectContentProps["side"];
  align?: UiSelectContentProps["align"];
  sideOffset?: number;
  alignOffset?: number;
  collisionPadding?: number;
  arrowPadding?: number;
  alignItemWithTrigger?: boolean;
  keepMounted?: boolean;
  container?: Element | DocumentFragment | null;
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-select-content",
  imports: [UiSelectContent],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      uiSelectContent
      [attr.class]="rootClass()"
      [side]="side()"
      [align]="align()"
      [sideOffset]="sideOffset()"
      [alignOffset]="alignOffset()"
      [collisionPadding]="collisionPadding()"
      [arrowPadding]="arrowPadding()"
      [alignItemWithTrigger]="alignItemWithTrigger()"
      [keepMounted]="keepMounted()"
      [container]="container()"
    >
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SelectContent {
  readonly side = input<UiSelectContentProps["side"]>();
  readonly align = input<UiSelectContentProps["align"]>();
  readonly sideOffset = input<number>();
  readonly alignOffset = input<number>();
  readonly collisionPadding = input<number>();
  readonly arrowPadding = input<number>();
  readonly alignItemWithTrigger = input<boolean>();
  readonly keepMounted = input<boolean>();
  readonly container = input<Element | DocumentFragment | null>();
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-select__content", this.className()),
  );
}

export interface SelectGroupProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-select-group",
  imports: [UiSelectGroup],
  styles: [":where(:host) { display: contents; }"],
  template: `<div uiSelectGroup [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SelectGroup {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-select__group", this.className()),
  );
}

/** The heading of a group inside the list. */
export interface SelectLabelProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-select-label",
  imports: [UiSelectGroupLabel],
  styles: [":where(:host) { display: contents; }"],
  template: `<div uiSelectGroupLabel [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SelectLabel {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-select__label", this.className()),
  );
}

export interface SelectItemProps {
  value?: string;
  label?: UiSelectItemProps["label"];
  disabled?: boolean;
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-select-item",
  imports: [UiSelectItem, UiSelectItemIndicator],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      uiSelectItem
      [attr.class]="rootClass()"
      [value]="value()"
      [label]="label()"
      [disabled]="disabled()"
    >
      <ng-content />
      <span
        uiSelectItemIndicator
        [attr.class]="unstyled() ? null : 'ui-select__indicator'"
        aria-hidden="true"
      >
        <svg class="ui-select__check" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M5 13l4 4L19 7"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SelectItem {
  readonly value = input.required<string>();
  readonly label = input<UiSelectItemProps["label"]>();
  readonly disabled = input<boolean>();
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-select__item", this.className()),
  );
}

export interface SelectSeparatorProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-select-separator",
  imports: [UiSelectSeparator],
  styles: [":where(:host) { display: contents; }"],
  template: `<div uiSelectSeparator [attr.class]="rootClass()"></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SelectSeparator {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-select__separator", this.className()),
  );
}
