import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import {
  Combobox as UiCombobox,
  ComboboxChip as UiComboboxChip,
  ComboboxChipRemove as UiComboboxChipRemove,
  ComboboxChips as UiComboboxChips,
  ComboboxContent as UiComboboxContent,
  ComboboxEmpty as UiComboboxEmpty,
  ComboboxGroup as UiComboboxGroup,
  ComboboxGroupLabel as UiComboboxGroupLabel,
  ComboboxInput as UiComboboxInput,
  ComboboxItem as UiComboboxItem,
  ComboboxItemIndicator as UiComboboxItemIndicator,
  ComboboxList as UiComboboxList,
  ComboboxSeparator as UiComboboxSeparator,
  ComboboxTrigger as UiComboboxTrigger,
  ComboboxValue as UiComboboxValue,
} from "@ui-sdk/angular/combobox";
import type {
  ComboboxOptions,
  ComboboxValueProps as UiComboboxValueProps,
} from "@ui-sdk/angular/combobox";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/combobox/combobox.css";

export interface ComboboxProps {
  debug?: boolean;
  /** The selected value. Bind it with `[(value)]` to control the combobox. */
  value?: string;
  /** The value selected at first, when uncontrolled. */
  defaultValue?: string;
  /** Controlled text in the search field. */
  inputValue?: string;
  /** The input's text at first, when uncontrolled. */
  defaultQuery?: ComboboxOptions<any, boolean>["defaultQuery"];
  /** Whether the list is open. Bind it with `[(open)]` to control it. */
  open?: boolean;
  /** Whether the list starts open, when uncontrolled. */
  defaultOpen?: boolean;
  /** Whether several items can be selected. */
  multiple?: boolean;
  /** With `multiple`, how many items can be selected. */
  maxSelected?: number;
  pendingAnnouncement?: ComboboxOptions<any, boolean>["pendingAnnouncement"];
  /** The items as data, rendered by a `uiComboboxItems` inside. */
  items?: ComboboxOptions<any, boolean>["items"];
  emptyItems?: ComboboxOptions<any, boolean>["emptyItems"];
  filter?: ComboboxOptions<any, boolean>["filter"];
  itemToValue?: ComboboxOptions<any, boolean>["itemToValue"];
  itemToLabel?: ComboboxOptions<any, boolean>["itemToLabel"];
  isItemEqualToValue?: ComboboxOptions<any, boolean>["isItemEqualToValue"];
  autoHighlight?: ComboboxOptions<any, boolean>["autoHighlight"];
  keepQuery?: boolean;
  allowCustomValue?: boolean;
  status?: ComboboxOptions<any, boolean>["status"];
  announcement?: ComboboxOptions<any, boolean>["announcement"];
  loop?: boolean;
  modal?: ComboboxOptions<any, boolean>["modal"];
  presentation?: ComboboxOptions<any, boolean>["presentation"];
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  name?: ComboboxOptions<any, boolean>["name"];
  form?: ComboboxOptions<any, boolean>["form"];
  controller?: ComboboxOptions<any, boolean>["controller"];
  dismissible?: boolean;
  container?: ComboboxOptions<any, boolean>["container"];
  onValueChange?: (value: string) => void;
  onBeforeValueChange?: (change: unknown) => void;
  /** Runs when the search field's text changes. */
  onInputValueChange?: (value: string) => void;
  onBeforeInputValueChange?: (change: unknown) => void;
  onOpenChange?: (open: boolean) => void;
  onBeforeOpenChange?: (change: unknown) => void;
  onOpenChangeComplete?: (open: boolean) => void;
  onHighlight?: (highlight: unknown) => void;
  onLoadMore?: () => void;
  onDismissAttempt?: (details: unknown) => void;
}

/**
 * shadcn-shaped combobox on the ui-sdk combobox behavior: filtered listbox,
 * keyboard selection, and chips for `multiple`.
 */
@Component({
  selector: "dz-combobox",
  hostDirectives: [
    {
      directive: UiCombobox,
      inputs: [
        "debug",
        "value",
        "defaultValue",
        "query: inputValue",
        "defaultQuery",
        "open",
        "defaultOpen",
        "multiple",
        "maxSelected",
        "pendingAnnouncement",
        "items",
        "emptyItems",
        "filter",
        "itemToValue",
        "itemToLabel",
        "isItemEqualToValue",
        "autoHighlight",
        "keepQuery",
        "allowCustomValue",
        "status",
        "announcement",
        "loop",
        "modal",
        "presentation",
        "disabled",
        "readOnly",
        "required",
        "name",
        "form",
        "controller",
        "dismissible",
        "container",
      ],
      outputs: [
        "valueChange: onValueChange",
        "beforeValueChange: onBeforeValueChange",
        "queryChange: onInputValueChange",
        "beforeQueryChange: onBeforeInputValueChange",
        "openChange: onOpenChange",
        "beforeOpenChange: onBeforeOpenChange",
        "openChangeComplete: onOpenChangeComplete",
        "highlight: onHighlight",
        "loadMore: onLoadMore",
        "dismissAttempt: onDismissAttempt",
      ],
    },
  ],
  styles: [":where(:host) { display: contents; }"],
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Combobox {
  readonly debug = input<boolean>();
  readonly value = input<string>();
  readonly defaultValue = input<string>();
  readonly inputValue = input<string>();
  readonly defaultQuery = input<ComboboxOptions<any, boolean>["defaultQuery"]>();
  readonly open = input<boolean>();
  readonly defaultOpen = input<boolean>();
  readonly multiple = input<boolean>();
  readonly maxSelected = input<number>();
  readonly pendingAnnouncement = input<ComboboxOptions<any, boolean>["pendingAnnouncement"]>();
  readonly items = input<ComboboxOptions<any, boolean>["items"]>();
  readonly emptyItems = input<ComboboxOptions<any, boolean>["emptyItems"]>();
  readonly filter = input<ComboboxOptions<any, boolean>["filter"]>();
  readonly itemToValue = input<ComboboxOptions<any, boolean>["itemToValue"]>();
  readonly itemToLabel = input<ComboboxOptions<any, boolean>["itemToLabel"]>();
  readonly isItemEqualToValue = input<ComboboxOptions<any, boolean>["isItemEqualToValue"]>();
  readonly autoHighlight = input<ComboboxOptions<any, boolean>["autoHighlight"]>();
  readonly keepQuery = input<boolean>();
  readonly allowCustomValue = input<boolean>();
  readonly status = input<ComboboxOptions<any, boolean>["status"]>();
  readonly announcement = input<ComboboxOptions<any, boolean>["announcement"]>();
  readonly loop = input<boolean>();
  readonly modal = input<ComboboxOptions<any, boolean>["modal"]>();
  readonly presentation = input<ComboboxOptions<any, boolean>["presentation"]>();
  readonly disabled = input<boolean>();
  readonly readOnly = input<boolean>();
  readonly required = input<boolean>();
  readonly name = input<ComboboxOptions<any, boolean>["name"]>();
  readonly form = input<ComboboxOptions<any, boolean>["form"]>();
  readonly controller = input<ComboboxOptions<any, boolean>["controller"]>();
  readonly dismissible = input<boolean>();
  readonly container = input<ComboboxOptions<any, boolean>["container"]>();
  readonly onValueChange = output<string>();
  readonly onBeforeValueChange = output<unknown>();
  readonly onInputValueChange = output<string>();
  readonly onBeforeInputValueChange = output<unknown>();
  readonly onOpenChange = output<boolean>();
  readonly onBeforeOpenChange = output<unknown>();
  readonly onOpenChangeComplete = output<boolean>();
  readonly onHighlight = output<unknown>();
  readonly onLoadMore = output<void>();
  readonly onDismissAttempt = output<unknown>();
}

export interface ComboboxInputProps {
  unstyled?: boolean;
  className?: string;
  ariaLabel?: string;
  placeholder?: string;
  title?: string;
}

@Component({
  selector: "dz-combobox-input",
  imports: [UiComboboxInput],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <input
      uiComboboxInput
      [attr.class]="rootClass()"
      [attr.aria-label]="ariaLabel() ?? null"
      [attr.placeholder]="placeholder() ?? null"
      [attr.title]="title() ?? null"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComboboxInput {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly ariaLabel = input<string>(undefined, { alias: "aria-label" });
  readonly placeholder = input<string>();
  readonly title = input<string>();

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-combobox__input", this.className()),
  );
}

export interface ComboboxTriggerProps {
  unstyled?: boolean;
  className?: string;
  ariaLabel?: string;
}

@Component({
  selector: "dz-combobox-trigger",
  imports: [UiComboboxTrigger],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <button
      uiComboboxTrigger
      type="button"
      [attr.class]="rootClass()"
      [attr.aria-label]="ariaLabel() ?? null"
    >
      <ng-content />
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComboboxTrigger {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly ariaLabel = input<string>(undefined, { alias: "aria-label" });

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-combobox__trigger", this.className()),
  );
}

export interface ComboboxContentProps {
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  sideOffset?: number;
  alignOffset?: number;
  collisionPadding?: number;
  arrowPadding?: number;
  anchor?: unknown;
  keepMounted?: boolean;
  container?: ComboboxOptions<any, boolean>["container"];
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-combobox-content",
  imports: [UiComboboxContent],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      *uiComboboxContent="{
        side: side(),
        align: align(),
        sideOffset: sideOffset(),
        alignOffset: alignOffset(),
        collisionPadding: collisionPadding(),
        arrowPadding: arrowPadding(),
        anchor: anchor(),
        keepMounted: keepMounted(),
        container: container(),
      }"
      [attr.class]="rootClass()"
    >
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComboboxContent {
  readonly side = input<"top" | "right" | "bottom" | "left">();
  readonly align = input<"start" | "center" | "end">();
  readonly sideOffset = input<number>();
  readonly alignOffset = input<number>();
  readonly collisionPadding = input<number>();
  readonly arrowPadding = input<number>();
  readonly anchor = input<any>();
  readonly keepMounted = input<boolean>();
  readonly container = input<ComboboxOptions<any, boolean>["container"]>();
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-combobox__content", this.className()),
  );
}

export interface ComboboxListProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-combobox-list",
  imports: [UiComboboxList],
  styles: [":where(:host) { display: contents; }"],
  template: `<div uiComboboxList [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComboboxList {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-combobox__list", this.className()),
  );
}

export interface ComboboxItemProps {
  value: unknown;
  label?: string;
  keywords?: readonly string[];
  disabled?: boolean;
  index?: number;
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-combobox-item",
  imports: [UiComboboxItem, UiComboboxItemIndicator],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      uiComboboxItem
      [attr.class]="rootClass()"
      [value]="value()"
      [label]="label()"
      [keywords]="keywords()"
      [disabled]="disabled()"
      [index]="index()"
    >
      <ng-content />
      <span
        uiComboboxItemIndicator
        [attr.class]="unstyled() ? null : 'ui-combobox__indicator'"
        aria-hidden="true"
      >
        <svg class="ui-combobox__check" viewBox="0 0 24 24" fill="none" aria-hidden="true">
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
export class ComboboxItem {
  readonly value = input.required<unknown>();
  readonly label = input<string>();
  readonly keywords = input<readonly string[]>();
  readonly disabled = input<boolean>();
  readonly index = input<number>();
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-combobox__item", this.className()),
  );
}

export interface ComboboxGroupProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-combobox-group",
  imports: [UiComboboxGroup],
  styles: [":where(:host) { display: contents; }"],
  template: `<div uiComboboxGroup [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComboboxGroup {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-combobox__group", this.className()),
  );
}

/** The heading of a group inside the list. */
export interface ComboboxLabelProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-combobox-label",
  imports: [UiComboboxGroupLabel],
  styles: [":where(:host) { display: contents; }"],
  template: `<div uiComboboxGroupLabel [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComboboxLabel {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-combobox__label", this.className()),
  );
}

export interface ComboboxEmptyProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-combobox-empty",
  imports: [UiComboboxEmpty],
  styles: [":where(:host) { display: contents; }"],
  template: `<div uiComboboxEmpty [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComboboxEmpty {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-combobox__empty", this.className()),
  );
}

export interface ComboboxSeparatorProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-combobox-separator",
  imports: [UiComboboxSeparator],
  styles: [":where(:host) { display: contents; }"],
  template: `<div uiComboboxSeparator [attr.class]="rootClass()"></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComboboxSeparator {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-combobox__separator", this.className()),
  );
}

export interface ComboboxChipsProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-combobox-chips",
  imports: [UiComboboxChips],
  styles: [":where(:host) { display: contents; }"],
  template: `<div uiComboboxChips [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComboboxChips {
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-combobox__chips", this.className()),
  );
}

export interface ComboboxChipProps {
  value: unknown;
  /** Shows a button that removes this value. */
  showRemove?: boolean;
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-combobox-chip",
  imports: [UiComboboxChip, UiComboboxChipRemove],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div uiComboboxChip [value]="value()" [attr.class]="rootClass()">
      <ng-content />
      @if (showRemove()) {
        <button
          uiComboboxChipRemove
          type="button"
          [attr.class]="unstyled() ? null : 'ui-combobox__chip-remove'"
          aria-label="Remove"
        >
          <span aria-hidden="true">×</span>
        </button>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComboboxChip {
  readonly value = input.required<unknown>();
  readonly showRemove = input(true);
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-combobox__chip", this.className()),
  );
}

/** The search field inside `ComboboxChips`, for multiple values. */
export interface ComboboxChipsInputProps {
  unstyled?: boolean;
  className?: string;
  ariaLabel?: string;
  placeholder?: string;
}

@Component({
  selector: "dz-combobox-chips-input",
  imports: [UiComboboxInput],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <input
      uiComboboxInput
      [attr.class]="rootClass()"
      [attr.aria-label]="ariaLabel() ?? null"
      [attr.placeholder]="placeholder() ?? null"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComboboxChipsInput {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly ariaLabel = input<string>(undefined, { alias: "aria-label" });
  readonly placeholder = input<string>();

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-combobox__chips-input", this.className()),
  );
}

export interface ComboboxValueProps {
  maxLabels?: number;
  getMoreLabel?: UiComboboxValueProps["getMoreLabel"];
  unstyled?: boolean;
  className?: string;
}

/**
 * The selected value. Wraps the ui-sdk renderless value so a class can sit on
 * the span, and renders the labels when no children are given.
 */
@Component({
  selector: "dz-combobox-value",
  imports: [UiComboboxValue],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <span [attr.class]="rootClass()">
      <span uiComboboxValue [maxLabels]="maxLabels()" [getMoreLabel]="getMoreLabel()">
        <ng-content />
      </span>
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComboboxValue {
  readonly maxLabels = input<number>();
  readonly getMoreLabel = input<UiComboboxValueProps["getMoreLabel"]>();
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-combobox__value", this.className()),
  );
}
