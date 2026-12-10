import { ChangeDetectionStrategy, Component, computed, inject, input, output } from "@angular/core";
import { Toggle as UiToggle, ToggleGroup as UiToggleGroup } from "@ui-sdk/angular/toggle";
import type {
  ToggleGroupOptions,
  ToggleGroupOrientation,
  ToggleOptions,
} from "@ui-sdk/angular/toggle";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/toggle-group/toggle-group.css";

export type ToggleGroupType = "single" | "multiple";
export type ToggleGroupVariant = "default" | "outline";
export type ToggleGroupSize = "default" | "sm" | "lg";

export interface ToggleGroupProps {
  /**
   * Whether several items can be pressed; otherwise one at a time. The
   * Angular counterpart of React's `type: "single" | "multiple"`.
   */
  multiple?: boolean;
  /** The pressed value(s), one entry per pressed item. */
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (value: string | string[]) => void;
  onBeforeValueChange?: (change: unknown) => void;
  /** Visual treatment applied to every item through the group attribute. */
  variant?: ToggleGroupVariant;
  /** Control height applied to every item through the group attribute. */
  size?: ToggleGroupSize;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  deselectable?: boolean;
  disabled?: boolean;
  orientation?: ToggleGroupOrientation;
  loop?: boolean;
  controller?: ToggleGroupOptions["controller"];
  debug?: boolean;
}

export interface ToggleGroupItemProps {
  /** Overrides the group's visual treatment for this item. */
  variant?: ToggleGroupVariant;
  /** Overrides the group's control height for this item. */
  size?: ToggleGroupSize;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  pressed?: boolean;
  defaultPressed?: boolean;
  value?: string;
  disabled?: boolean;
  focusableWhenDisabled?: boolean;
  controller?: ToggleOptions["controller"];
  debug?: boolean;
  onPressedChange?: (pressed: boolean) => void;
  onBeforePressedChange?: (change: unknown) => void;
}

/**
 * shadcn-shaped toggle group: the ui-sdk group owns the single tab stop and
 * the arrow keys; `type` maps to its `multiple` option.
 */
@Component({
  selector: "dz-toggle-group",
  hostDirectives: [
    {
      directive: UiToggleGroup,
      inputs: [
        "multiple",
        "value",
        "defaultValue",
        "deselectable",
        "disabled",
        "orientation",
        "loop",
        "controller",
        "debug",
      ],
      outputs: ["beforeValueChange: onBeforeValueChange"],
    },
  ],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      [attr.class]="rootClass()"
      [attr.data-variant]="variantAttr()"
      [attr.data-size]="sizeAttr()"
      [attr.data-disabled]="disabled() ? 'true' : null"
    >
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToggleGroup {
  private readonly ui = inject(UiToggleGroup);

  readonly multiple = input(false);
  readonly value = input<string[]>();
  readonly defaultValue = input<string[]>();
  readonly variant = input<ToggleGroupVariant>("default");
  readonly size = input<ToggleGroupSize>("default");
  readonly unstyled = input(false);
  readonly className = input("");
  readonly deselectable = input<boolean>();
  readonly disabled = input<boolean>();
  readonly orientation = input<ToggleGroupOrientation>();
  readonly loop = input<boolean>();
  readonly controller = input<ToggleGroupOptions["controller"]>();
  readonly debug = input<boolean>();
  readonly onValueChange = output<string | string[]>();
  readonly onBeforeValueChange = output<unknown>();

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-toggle-group", this.className()),
  );
  protected readonly variantAttr = computed(() => (this.unstyled() ? null : this.variant()));
  protected readonly sizeAttr = computed(() => (this.unstyled() ? null : this.size()));

  constructor() {
    this.ui.valueChange.subscribe((next) =>
      this.onValueChange.emit(this.multiple() ? next : (next[0] ?? "")),
    );
  }
}

@Component({
  selector: "dz-toggle-group-item",
  hostDirectives: [
    {
      directive: UiToggle,
      inputs: [
        "pressed",
        "defaultPressed",
        "value",
        "disabled",
        "focusableWhenDisabled",
        "controller",
        "debug",
      ],
      outputs: ["pressedChange: onPressedChange", "beforePressedChange: onBeforePressedChange"],
    },
  ],
  host: {
    "[class]": "rootClass()",
    "[attr.data-variant]": "variantAttr()",
    "[attr.data-size]": "sizeAttr()",
  },
  styles: [":where(:host) { display: inline-flex; text-align: center; }"],
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToggleGroupItem {
  readonly variant = input<ToggleGroupVariant>();
  readonly size = input<ToggleGroupSize>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly pressed = input<boolean>();
  readonly defaultPressed = input<boolean>();
  readonly value = input<string>();
  readonly disabled = input<boolean>();
  readonly focusableWhenDisabled = input<boolean>();
  readonly controller = input<ToggleOptions["controller"]>();
  readonly debug = input<boolean>();
  readonly onPressedChange = output<boolean>();
  readonly onBeforePressedChange = output<unknown>();

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-toggle-group__item", this.className()),
  );
  protected readonly variantAttr = computed(() => (this.unstyled() ? null : this.variant()));
  protected readonly sizeAttr = computed(() => (this.unstyled() ? null : this.size()));
}
